import { BytesReader } from "./reader";
import { parseTransaction } from "./transaction";
import { decompressAmount, decompressScript } from "./undo";
import type { BlockAnalysis, TransactionAnalysis, Prevout, Network } from "../types";
import { bytesToHex, hexToBytes } from "../utils/bytes";
import { classifyScript } from "../script/classifier";
import { deriveAddress } from "../utils/address";
import { hash256 } from "../utils/crypto";

/**
 * Decodes XOR obfuscated data (used in Bitcoin Core .dat files).
 */
export function xorDecode(buffer: Uint8Array, key: Uint8Array): Uint8Array {
    if (key.length === 0 || key.every((b) => b === 0)) return buffer;
    const decoded = new Uint8Array(buffer.length);
    for (let i = 0; i < buffer.length; i++) {
        decoded[i] = buffer[i] ^ key[i % key.length];
    }
    return decoded;
}

/**
 * Computes the Bitcoin Merkle Root from a list of transaction IDs (internal byte order).
 */
export function computeMerkleRoot(hashes: Uint8Array[]): Uint8Array {
    if (hashes.length === 0) return new Uint8Array(32);
    let level = hashes;
    const combined = new Uint8Array(64);
    while (level.length > 1) {
        const nextLevel: Uint8Array[] = [];
        for (let i = 0; i < level.length; i += 2) {
            const left = level[i];
            const right = i + 1 < level.length ? level[i + 1] : left;
            combined.set(left, 0);
            combined.set(right, 32);
            nextLevel.push(hash256(combined));
        }
        level = nextLevel;
    }
    return level[0];
}

/**
 * Parses a single block from raw bytes.
 * Optimized for performance: builds an in-memory map of prevouts from undo data.
 */
/**
 * Options for parsing blocks.
 */
export interface ParseOptions {
    /** Whether to include hex strings for scripts and blocks */
    includeHex?: boolean;
    /** Whether to parse full transaction details */
    includeTransactions?: boolean;
    /** The network to use for address derivation */
    network?: Network;
    /** Optional callback for each transaction parsed */
    onTransaction?: (tx: TransactionAnalysis) => void;
}

/**
 * Parses a single block from raw bytes.
 */
export function parseBlock(
    blockBytes: Uint8Array,
    undoBytes?: Uint8Array,
    options: ParseOptions = { includeHex: false, includeTransactions: true, network: "mainnet" },
): BlockAnalysis {
    const includeTxs = options.includeTransactions !== false;
    const reader = new BytesReader(blockBytes);

    // 1. Header (80 bytes)
    const headerBytes = reader.readBytes(80);
    const headerReader = new BytesReader(headerBytes);

    const version = headerReader.readUInt32LE();
    const prevBlockHashBytes = headerReader.readBytes(32);
    const merkleRootBytes = headerReader.readBytes(32); // Little-endian
    const timestamp = headerReader.readUInt32LE();
    const bitsBytes = headerReader.readBytes(4);
    const nonce = headerReader.readUInt32LE();

    const blockHash = bytesToHex(hash256(headerBytes).reverse());
    const prevBlockHash = bytesToHex(prevBlockHashBytes.slice().reverse());
    const merkleRoot = bytesToHex(merkleRootBytes.slice().reverse());
    const bits = bytesToHex(bitsBytes.slice().reverse());

    // 2. Transactions Loop (One Pass)
    const txCount = reader.readVarInt();
    const resultTransactions: TransactionAnalysis[] = [];
    const txidLEs: Uint8Array[] = [];
    const prevoutMap = new Map<string, Map<number, Prevout>>();

    let bip34Height = -1;
    let coinbaseTx: TransactionAnalysis | null = null;
    const blockStats = {
        total_fees_sats: 0,
        total_weight: 0,
        avg_fee_rate_sat_vb: 0,
        script_type_summary: {} as Record<string, number>,
    };

    let totalNonCoinbaseVBytes = 0;

    // Undo Reader State
    let undoReader: BytesReader | null = null;
    let expectedUndoTxCount = 0;
    if (undoBytes) {
        try {
            undoReader = new BytesReader(undoBytes);
            expectedUndoTxCount = undoReader.readVarInt();
        } catch {
            undoReader = null;
        }
    }

    for (let i = 0; i < txCount; i++) {
        // Always include hex for coinbase to extract height
        const txOptions = i === 0 ? { ...options, includeHex: true } : options;
        const tx = parseTransaction(reader, txOptions);
        txidLEs.push(tx.txidLE);

        // Map Outputs
        const txOutputs = new Map<number, Prevout>();
        prevoutMap.set(tx.txid, txOutputs);
        for (let j = 0; j < tx.vout.length; j++) {
            const out = tx.vout[j];
            txOutputs.set(j, {
                value_sats: out.value_sats,
                script_pubkey_hex: out.script_pubkey_hex,
                script_pubkey: out.script_pubkey,
            });
            const type = out.script_type || "unknown";
            blockStats.script_type_summary[type] = (blockStats.script_type_summary[type] || 0) + 1;
        }

        if (i === 0) {
            coinbaseTx = tx;
            // Coinbase Analysis (BIP34)
            if (tx.vin.length > 0) {
                try {
                    const scriptSig = hexToBytes(tx.vin[0].script_sig_hex);
                    if (scriptSig.length >= 1) {
                        const heightLen = scriptSig[0];
                        if (heightLen >= 1 && heightLen <= 4 && scriptSig.length > heightLen) {
                            let h = 0;
                            for (let k = 0; k < heightLen; k++) {
                                h |= scriptSig[k + 1] << (k * 8);
                            }
                            bip34Height = h;
                        }
                    }
                } catch {
                    // BIP34 height extraction is best-effort
                }
            }
        } else {
            // Enrich from Undo
            if (undoReader && expectedUndoTxCount === txCount - 1) {
                try {
                    const inputRecordsCount = undoReader.readVarInt();
                    for (let j = 0; j < inputRecordsCount; j++) {
                        const nCode = undoReader.readCVarInt();
                        const nHeight = nCode >> 1;
                        if (nHeight > 0) undoReader.readCVarInt();
                        const compressedVal = undoReader.readCVarInt();
                        const valueSats = decompressAmount(compressedVal);
                        const scriptPubKey = decompressScript(undoReader);

                        const input = tx.vin[j];
                        let tOuts = prevoutMap.get(input.txid);
                        if (!tOuts) {
                            tOuts = new Map<number, Prevout>();
                            prevoutMap.set(input.txid, tOuts);
                        }
                        tOuts.set(input.vout, {
                            value_sats: valueSats,
                            script_pubkey_hex: options.includeHex ? bytesToHex(scriptPubKey) : "",
                            script_pubkey: scriptPubKey,
                        });
                    }
                } catch {
                    undoReader = null; // Desync
                }
            }

            // Consolidate Input Data
            let totalInput = 0;
            for (const input of tx.vin) {
                const tOuts = prevoutMap.get(input.txid);
                const prevout = tOuts ? tOuts.get(input.vout) : undefined;
                if (prevout) {
                    input.prevout = prevout;
                    const spk = prevout.script_pubkey!;
                    input.script_type = classifyScript(spk);
                    if (options.includeHex) {
                        input.address = deriveAddress(spk, options.network || "mainnet");
                    }
                    totalInput += prevout.value_sats;
                }
            }

            tx.total_input_sats = totalInput;
            tx.fee_sats = Math.max(0, totalInput - tx.total_output_sats);
            if (tx.vbytes > 0) {
                tx.fee_rate_sat_vb = Number((tx.fee_sats / tx.vbytes).toFixed(2));
            }

            blockStats.total_fees_sats += tx.fee_sats;
            totalNonCoinbaseVBytes += tx.vbytes;

            // Streaming Callback
            if (options.onTransaction) {
                options.onTransaction(tx);
            }
        }

        if (includeTxs) {
            resultTransactions.push(tx);
        }
        blockStats.total_weight += tx.weight;
    }

    // 3. Finalize
    const computedMerkleBytes = computeMerkleRoot(txidLEs);
    if (bytesToHex(computedMerkleBytes) !== bytesToHex(merkleRootBytes)) {
        throw new Error(
            `Merkle root mismatch. Block ${blockHash} expected ${merkleRoot}, got ${bytesToHex(computedMerkleBytes.slice().reverse())}`,
        );
    }

    if (totalNonCoinbaseVBytes > 0) {
        blockStats.avg_fee_rate_sat_vb = Number((blockStats.total_fees_sats / totalNonCoinbaseVBytes).toFixed(2));
    }

    return {
        ok: true,
        mode: "block",
        block_header: {
            version,
            prev_block_hash: prevBlockHash,
            merkle_root: merkleRoot,
            merkle_root_valid: true,
            timestamp,
            bits,
            nonce,
            block_hash: blockHash,
        },
        tx_count: txCount,
        coinbase: {
            bip34_height: bip34Height,
            coinbase_script_hex: coinbaseTx?.vin[0].script_sig_hex || "",
            total_output_sats: coinbaseTx?.total_output_sats || 0,
        },
        transactions: resultTransactions,
        block_stats: blockStats,
    };
}
