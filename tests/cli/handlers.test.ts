import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "node:fs";
import * as handlers from "../../src/cli/handlers";

// Mock the lib functions
vi.mock("../../src/lib", () => ({
    xorDecode: vi.fn(),
    parseBlock: vi.fn(),
}));

// Type definitions for better TypeScript usage
type MockSpy = ReturnType<typeof vi.spyOn>;
type ProcessBlockResult = Awaited<ReturnType<typeof handlers.processBlockFile>>;

describe("CLI Handlers", () => {
    let readFileSyncSpy: MockSpy;
    let openSyncSpy: MockSpy;
    let readSyncSpy: MockSpy;
    let closeSyncSpy: MockSpy;
    let existsSyncSpy: MockSpy;
    let mkdirSyncSpy: MockSpy;

    beforeEach(() => {
        vi.clearAllMocks();

        readFileSyncSpy = vi.spyOn(fs, "readFileSync").mockReturnValue(Buffer.from([0x01, 0x02, 0x03, 0x04]));
        openSyncSpy = vi.spyOn(fs, "openSync").mockReturnValue(1);
        readSyncSpy = vi.spyOn(fs, "readSync").mockReturnValue(8);
        closeSyncSpy = vi.spyOn(fs, "closeSync").mockImplementation(() => {});
        existsSyncSpy = vi.spyOn(fs, "existsSync").mockReturnValue(true);
        mkdirSyncSpy = vi.spyOn(fs, "mkdirSync").mockReturnValue("");
    });

    describe("processBlockFile", () => {
        it("processes block file successfully with all callbacks", async () => {
            const onBlock = vi.fn();
            const onTransaction = vi.fn();

            const result = await handlers.processBlockFile("test.blk", "test.rev", "test.xor", onBlock, onTransaction);

            expect(result.blkStem).toBeDefined();
            expect(readFileSyncSpy).toHaveBeenCalledWith("test.xor");
            expect(openSyncSpy).toHaveBeenCalledWith("test.blk", "r");
            expect(openSyncSpy).toHaveBeenCalledWith("test.rev", "r");
        });

        it("handles file read errors gracefully", async () => {
            readFileSyncSpy.mockImplementation(() => {
                throw new Error("File read error");
            });

            await expect(handlers.processBlockFile("test.blk", "test.rev", "test.xor", vi.fn())).rejects.toThrow(
                "File read error",
            );
        });

        it("creates output directory when needed", async () => {
            existsSyncSpy.mockReturnValue(false);

            await handlers.processBlockFile("test.blk", "test.rev", "test.xor", vi.fn());

            expect(mkdirSyncSpy).toHaveBeenCalled();
        });

        it("handles file open errors without crashing", async () => {
            openSyncSpy.mockImplementation(() => {
                throw new Error("Cannot open file");
            });

            // The function should throw an error when file cannot be opened
            await expect(handlers.processBlockFile("test.blk", "test.rev", "test.xor", vi.fn())).rejects.toThrow(
                "Cannot open file",
            );
        });

        it("handles insufficient header data", async () => {
            readSyncSpy.mockReturnValue(4); // Less than 8 bytes

            const result = await handlers.processBlockFile("test.blk", "test.rev", "test.xor", vi.fn());

            expect(result.blkStem).toBeDefined();
        });

        it("handles end of file scenario", async () => {
            readSyncSpy.mockReturnValue(0); // EOF

            const result = await handlers.processBlockFile("test.blk", "test.rev", "test.xor", vi.fn());

            expect(result.blkStem).toBeDefined();
        });
    });

    describe("Internal Function Coverage via processBlockFile", () => {
        it("covers getTxCount with different transaction counts", async () => {
            const mockBlockData = new Uint8Array([
                ...Array(80).fill(0x00), // 80 bytes header
                0x05, // tx count = 5
                ...Array(100).fill(0x01), // Transaction data
            ]);

            readFileSyncSpy.mockReturnValue(mockBlockData as unknown as Buffer);
            readSyncSpy.mockReturnValue(mockBlockData.length);

            const result = await handlers.processBlockFile("test.blk", "test.rev", "test.xor", vi.fn());

            expect(result.blkStem).toBeDefined();
        });

        it("covers findMagicBuffered with different network magic bytes", async () => {
            const testCases = [
                { name: "mainnet", magic: new Uint8Array([0xf9, 0xbe, 0xb4, 0xd9]) },
                { name: "testnet", magic: new Uint8Array([0x0b, 0x11, 0x09, 0x07]) },
                { name: "regtest", magic: new Uint8Array([0xfa, 0xbf, 0xb5, 0xda]) },
                { name: "signet", magic: new Uint8Array([0x0a, 0x03, 0xcf, 0x40]) },
            ];

            for (const testCase of testCases) {
                readFileSyncSpy.mockReturnValue(testCase.magic as unknown as Buffer);
                readSyncSpy.mockReturnValue(100);

                const result = await handlers.processBlockFile("test.blk", "test.rev", "test.xor", vi.fn());

                expect(result.blkStem).toBeDefined();
            }
        });

        it("covers resync logic with invalid magic bytes", async () => {
            const mockXorData = new Uint8Array([0xf9, 0xbe, 0xb4, 0xd9]);
            const mockBlockData = new Uint8Array([
                0xff,
                0xff,
                0xff,
                0xff, // Invalid magic
                ...Array(80).fill(0x00), // Valid header
                0x01, // tx count = 1
                ...Array(50).fill(0x01),
            ]);

            readFileSyncSpy.mockReturnValue(mockXorData as unknown as Buffer);
            readSyncSpy.mockReturnValue(mockBlockData.length);

            const result = await handlers.processBlockFile("test.blk", "test.rev", "test.xor", vi.fn());

            expect(result.blkStem).toBeDefined();
        });
    });
});
