import fs from "node:fs";
import path from "node:path";
import { parseBlock, xorDecode } from "../lib";
import type { BlockAnalysis, TransactionAnalysis } from "../lib";

const OUT_DIR = "out";

// Correct Network Magics
const MAINNET_MAGIC = 0xd9b4bef9;
const TESTNET_MAGIC = 0x0709110b;
const REGTEST_MAGIC = 0xdab5bffa;
const SIGNET_MAGIC = 0x40cf030a;

/**
 * Ensures the output directory exists.
 */
function ensureOutDirSync(): void {
    if (!fs.existsSync(OUT_DIR)) {
        fs.mkdirSync(OUT_DIR, { recursive: true });
    }
}

/**
 * Rapidly extracts the transaction count from a block payload.
 * A block is: Header(80 bytes) + VarInt(tx_count).
 */
function getTxCount(blockPayload: Uint8Array): number {
    if (blockPayload.length < 81) return 0;
    // VarInt starts at byte 80
    const b0 = blockPayload[80];
    if (b0 < 253) return b0;
    if (b0 === 253) return blockPayload[81] | (blockPayload[82] << 8);
    // Support larger VarInts if necessary, but 2-byte is usually enough for block tx_count.
    // For safety, we keep it simple as parsing errors would be caught by parseBlock anyway.
    return b0;
}

/**
 * Searches for any valid network magic bytes within a file starting from offset.
 * Scans in 4MB chunks until found or EOF.
 */
function findMagicBuffered(fd: number, startOffset: number): { pos: number; magic: number } | null {
    const BUFFER_SIZE = 4 * 1024 * 1024;
    const buf = Buffer.allocUnsafe(BUFFER_SIZE);

    const magics = [
        { val: MAINNET_MAGIC, bytes: Buffer.from([0xf9, 0xbe, 0xb4, 0xd9]) },
        { val: TESTNET_MAGIC, bytes: Buffer.from([0x0b, 0x11, 0x09, 0x07]) },
        { val: REGTEST_MAGIC, bytes: Buffer.from([0xfa, 0xbf, 0xb5, 0xda]) },
        { val: SIGNET_MAGIC, bytes: Buffer.from([0x0a, 0x03, 0xcf, 0x40]) },
    ];

    let currentOffset = startOffset;
    while (true) {
        let bytesRead = 0;
        try {
            bytesRead = fs.readSync(fd, buf, 0, BUFFER_SIZE, currentOffset);
        } catch {
            return null;
        }
        if (bytesRead < 4) return null;

        let earliestIdx = -1;
        let foundMagicValue = 0;

        for (const m of magics) {
            const idx = buf.subarray(0, bytesRead).indexOf(m.bytes);
            if (idx !== -1 && (earliestIdx === -1 || idx < earliestIdx)) {
                earliestIdx = idx;
                foundMagicValue = m.val;
            }
        }

        if (earliestIdx !== -1) {
            return { pos: currentOffset + earliestIdx, magic: foundMagicValue };
        }

        // Advance by BUFFER_SIZE - 3 to handle magics split across chunks
        currentOffset += bytesRead - 3;
        if (bytesRead < BUFFER_SIZE) return null;
    }
}

/**
 * Searches for a 4-byte magic word in a file within a limited window.
 * Returns the position if found, or -1 if not found.
 */
function findMagicInWindow(fd: number, startOffset: number, magic: number, windowSize: number): number {
    const readBuf = Buffer.allocUnsafe(windowSize);
    let bytesRead = 0;
    try {
        bytesRead = fs.readSync(fd, readBuf, 0, windowSize, startOffset);
    } catch {
        return -1;
    }

    if (bytesRead < 4) return -1;

    // Fast search using Buffer.indexOf
    const magicBuf = Buffer.allocUnsafe(4);
    magicBuf.writeUInt32LE(magic);

    const index = readBuf.subarray(0, bytesRead).indexOf(magicBuf);
    return index === -1 ? -1 : startOffset + index;
}

/**
 * Processes block files synchronously using a linear sequential reader with resync.
 * Guarantees a single sequential read by following the [magic][size][payload] format.
 */
export async function processBlockFile(
    blkPath: string,
    revPath: string,
    xorPath: string,
    onBlock: (analysis: BlockAnalysis) => void,
    onTransaction?: (tx: TransactionAnalysis) => void,
): Promise<{ blkStem: string }> {
    ensureOutDirSync();

    const xorKey = fs.readFileSync(xorPath);
    const blkFd = fs.openSync(blkPath, "r");
    const revFd = fs.openSync(revPath, "r");

    let blkPos = 0;
    let revPos = 0;
    let blockCount = 0;

    const headerBuf = Buffer.allocUnsafe(8);
    const RESYNC_WINDOW_SIZE = 2 * 1024 * 1024; // 2MB window for resync

    try {
        while (true) {
            // 1. Read blk.dat header (8 bytes)
            let bytesRead = 0;
            try {
                bytesRead = fs.readSync(blkFd, headerBuf, 0, 8, blkPos);
            } catch {
                break;
            }
            if (bytesRead < 8) break;

            let blkMagic = headerBuf.readUInt32LE(0);
            let blkSize = headerBuf.readUInt32LE(4);

            // Validate magic via buffered search if invalid (ELIMINATES SYSCALL STORM)
            if (
                blkMagic === 0 ||
                (blkMagic !== MAINNET_MAGIC &&
                    blkMagic !== TESTNET_MAGIC &&
                    blkMagic !== REGTEST_MAGIC &&
                    blkMagic !== SIGNET_MAGIC)
            ) {
                // Start search from next byte to avoid re-finding same invalid header
                const found = findMagicBuffered(blkFd, blkPos + 1);
                if (!found) break; // End of actual data

                blkPos = found.pos;
                // Read the actual header at the newly found position
                const headerRead = fs.readSync(blkFd, headerBuf, 0, 8, blkPos);
                if (headerRead < 8) break;
                blkMagic = headerBuf.readUInt32LE(0);
                blkSize = headerBuf.readUInt32LE(4);
            }

            // 2. Read Block Payload
            const blockBytes = new Uint8Array(blkSize);
            fs.readSync(blkFd, blockBytes, 0, blkSize, blkPos + 8);
            const decodedBlock = xorDecode(blockBytes, xorKey);

            // 3. Read and Align rev.dat
            let decodedUndo: Uint8Array | undefined;
            // FAST VarInt extract to avoid double parsing the whole block
            const expectedUndoTxCount = getTxCount(decodedBlock) - 1;

            let currentRevOffset = revPos;
            let retryCount = 0;

            while (retryCount < 2) {
                try {
                    const revRead = fs.readSync(revFd, headerBuf, 0, 8, currentRevOffset);
                    if (revRead === 8) {
                        const revMagic = headerBuf.readUInt32LE(0);
                        const revSize = headerBuf.readUInt32LE(4);

                        if (revMagic === blkMagic) {
                            const undoBytes = new Uint8Array(revSize);
                            fs.readSync(revFd, undoBytes, 0, revSize, currentRevOffset + 8);
                            const tmpUndo = xorDecode(undoBytes, xorKey);

                            // Validate Record Count (VarInt peek)
                            let undoTxCount = 0;
                            const b0 = tmpUndo[0];
                            if (b0 < 253) undoTxCount = b0;
                            else if (b0 === 253) undoTxCount = tmpUndo[1] | (tmpUndo[2] << 8);

                            if (undoTxCount >= expectedUndoTxCount) {
                                // Partial match allowed for safety
                                decodedUndo = tmpUndo;
                                revPos = currentRevOffset + 8 + revSize;
                                break;
                            }
                        }
                    }
                } catch {
                    // Ignore transient rev.dat read errors
                }

                // Mismatch or failure: attempt fast resync in 2MB window
                const nextMagicPos = findMagicInWindow(revFd, currentRevOffset + 1, blkMagic, RESYNC_WINDOW_SIZE);
                if (nextMagicPos !== -1) {
                    currentRevOffset = nextMagicPos;
                    retryCount++;
                } else {
                    break;
                }
            }

            // 4. Parse and Analyze (PARSED ONLY ONCE)
            try {
                const isFirstBlockOfAnalysis = blockCount === 0;
                const analysis = parseBlock(decodedBlock, decodedUndo, {
                    includeHex: isFirstBlockOfAnalysis,
                    includeTransactions: isFirstBlockOfAnalysis,
                    onTransaction,
                    network: "mainnet",
                });
                if (analysis.ok) {
                    onBlock(analysis);
                    blockCount++;
                }
            } catch (e) {
                // If the first block fails, it's a critical error
                if (blockCount === 0) throw e;

                // Otherwise, try parsing without undo data (graceful fallback)
                try {
                    const fallback = parseBlock(decodedBlock, undefined, {
                        includeHex: false,
                        includeTransactions: false,
                        onTransaction,
                    });
                    if (fallback.ok) {
                        onBlock(fallback);
                        blockCount++;
                    }
                } catch {
                    // Silently skip corrupted middle blocks to maintain O(N) flow
                }
            }

            // 5. Advance pointers
            blkPos += 8 + blkSize;
        }
    } finally {
        fs.closeSync(blkFd);
        fs.closeSync(revFd);
    }

    const blkStem = path.basename(blkPath).replace(/\.dat$/, "");
    return { blkStem };
}
