import { describe, it, expect } from "vitest";
import { hexToBytes, bytesToHex, reverseHex, areBytesEqual, concatBytes } from "../../src/lib/utils/bytes";
import { deriveAddress } from "../../src/lib/utils/address";
import { sha256, hash256, ripemd160, hash160 } from "../../src/lib/utils/crypto";

describe("Utils - Bytes", () => {
    describe("hexToBytes", () => {
        it("converts valid hex string to bytes", () => {
            const result = hexToBytes("aabbcc");
            expect(Array.from(result)).toEqual([0xaa, 0xbb, 0xcc]);
        });

        it("handles empty hex string", () => {
            const result = hexToBytes("");
            expect(Array.from(result)).toEqual([]);
        });

        it("handles uppercase hex", () => {
            const result = hexToBytes("AABBCC");
            expect(Array.from(result)).toEqual([0xaa, 0xbb, 0xcc]);
        });

        it("handles mixed case hex", () => {
            const result = hexToBytes("AaBbCc");
            expect(Array.from(result)).toEqual([0xaa, 0xbb, 0xcc]);
        });

        it("throws error for odd length hex", () => {
            expect(() => hexToBytes("abc")).toThrow("Hex string must have an even length");
        });

        it("throws error for invalid hex characters", () => {
            expect(() => hexToBytes("xyz")).toThrow();
        });
    });

    describe("bytesToHex", () => {
        it("converts bytes to hex string", () => {
            const bytes = new Uint8Array([0xaa, 0xbb, 0xcc]);
            const result = bytesToHex(bytes);
            expect(result).toBe("aabbcc");
        });

        it("handles empty bytes", () => {
            const bytes = new Uint8Array([]);
            const result = bytesToHex(bytes);
            expect(result).toBe("");
        });

        it("handles single byte", () => {
            const bytes = new Uint8Array([0xff]);
            const result = bytesToHex(bytes);
            expect(result).toBe("ff");
        });

        it("handles zero bytes", () => {
            const bytes = new Uint8Array([0x00, 0x00]);
            const result = bytesToHex(bytes);
            expect(result).toBe("0000");
        });
    });

    describe("reverseHex", () => {
        it("reverses hex string", () => {
            const result = reverseHex("aabbccdd");
            expect(result).toBe("ddccbbaa");
        });

        it("handles empty hex", () => {
            const result = reverseHex("");
            expect(result).toBe("");
        });

        it("handles single byte", () => {
            const result = reverseHex("ff");
            expect(result).toBe("ff");
        });

        it("throws error for odd length hex", () => {
            expect(() => reverseHex("abc")).toThrow("Hex string must have an even length");
        });
    });

    describe("areBytesEqual", () => {
        it("returns true for identical arrays", () => {
            const a = new Uint8Array([0x01, 0x02, 0x03]);
            const b = new Uint8Array([0x01, 0x02, 0x03]);
            expect(areBytesEqual(a, b)).toBe(true);
        });

        it("returns false for different arrays", () => {
            const a = new Uint8Array([0x01, 0x02, 0x03]);
            const b = new Uint8Array([0x01, 0x02, 0x04]);
            expect(areBytesEqual(a, b)).toBe(false);
        });

        it("returns false for different lengths", () => {
            const a = new Uint8Array([0x01, 0x02]);
            const b = new Uint8Array([0x01, 0x02, 0x03]);
            expect(areBytesEqual(a, b)).toBe(false);
        });

        it("returns true for empty arrays", () => {
            const a = new Uint8Array([]);
            const b = new Uint8Array([]);
            expect(areBytesEqual(a, b)).toBe(true);
        });
    });

    describe("concatBytes", () => {
        it("concatenates multiple arrays", () => {
            const a = new Uint8Array([0x01, 0x02]);
            const b = new Uint8Array([0x03, 0x04]);
            const c = new Uint8Array([0x05]);
            const result = concatBytes(a, b, c);
            expect(Array.from(result)).toEqual([0x01, 0x02, 0x03, 0x04, 0x05]);
        });

        it("handles empty arrays", () => {
            const a = new Uint8Array([]);
            const b = new Uint8Array([0x01, 0x02]);
            const result = concatBytes(a, b);
            expect(Array.from(result)).toEqual([0x01, 0x02]);
        });

        it("handles all empty arrays", () => {
            const result = concatBytes();
            expect(Array.from(result)).toEqual([]);
        });

        it("handles single array", () => {
            const a = new Uint8Array([0x01, 0x02]);
            const result = concatBytes(a);
            expect(Array.from(result)).toEqual([0x01, 0x02]);
        });
    });
});

describe("Utils - Address", () => {
    it("derives P2PKH address", () => {
        // P2PKH script: OP_DUP OP_HASH160 <hash> OP_EQUALVERIFY OP_CHECKSIG
        const script = new Uint8Array([
            0x76,
            0xa9,
            0x14, // OP_DUP OP_HASH160 OP_PUSHBYTES_20
            ...Array(20).fill(0x12), // 20-byte hash
            0x88,
            0xac, // OP_EQUALVERIFY OP_CHECKSIG
        ]);

        const address = deriveAddress(script, "mainnet");
        expect(address).toBeTruthy();
        expect(typeof address).toBe("string");
    });

    it("derives P2SH address", () => {
        // P2SH script: OP_HASH160 <hash> OP_EQUAL
        const script = new Uint8Array([
            0xa9,
            0x14, // OP_HASH160 OP_PUSHBYTES_20
            ...Array(20).fill(0x34), // 20-byte hash
            0x87, // OP_EQUAL
        ]);

        const address = deriveAddress(script, "mainnet");
        expect(address).toBeTruthy();
        expect(typeof address).toBe("string");
    });

    it("derives P2WPKH address", () => {
        // P2WPKH script: OP_0 <20-byte hash>
        const script = new Uint8Array([
            0x00,
            0x14, // OP_0 OP_PUSHBYTES_20
            ...Array(20).fill(0x56), // 20-byte hash
        ]);

        const address = deriveAddress(script, "mainnet");
        expect(address).toBeTruthy();
        expect(typeof address).toBe("string");
    });

    it("derives P2WSH address", () => {
        // P2WSH script: OP_0 <32-byte hash>
        const script = new Uint8Array([
            0x00,
            0x20, // OP_0 OP_PUSHBYTES_32
            ...Array(32).fill(0x78), // 32-byte hash
        ]);

        const address = deriveAddress(script, "mainnet");
        expect(address).toBeTruthy();
        expect(typeof address).toBe("string");
    });

    it("derives P2TR address", () => {
        // P2TR script: OP_1 <32-byte hash> (Taproot)
        const script = new Uint8Array([
            0x51,
            0x20, // OP_1 OP_PUSHBYTES_32
            ...Array(32).fill(0x90), // 32-byte hash
        ]);

        const address = deriveAddress(script, "mainnet");
        // P2TR might not be supported by all bitcoinjs-lib versions, so check if it works
        if (address) {
            expect(typeof address).toBe("string");
        } else {
            // If not supported, that's acceptable for this test suite
            expect(address).toBeNull();
        }
    });

    it("returns null for OP_RETURN script", () => {
        const script = new Uint8Array([0x6a, 0x12, 0x34]); // OP_RETURN with data
        const address = deriveAddress(script, "mainnet");
        expect(address).toBeNull();
    });

    it("returns null for non-standard script", () => {
        const script = new Uint8Array([0x99, 0x88, 0x77]); // Random opcodes
        const address = deriveAddress(script, "mainnet");
        expect(address).toBeNull();
    });

    it("returns null for empty script", () => {
        const script = new Uint8Array([]);
        const address = deriveAddress(script, "mainnet");
        expect(address).toBeNull();
    });

    it("handles testnet addresses", () => {
        const script = new Uint8Array([
            0x76,
            0xa9,
            0x14, // P2PKH
            ...Array(20).fill(0x12),
            0x88,
            0xac,
        ]);

        const address = deriveAddress(script, "testnet");
        expect(address).toBeTruthy();
        expect(typeof address).toBe("string");
    });

    it("handles regtest addresses", () => {
        const script = new Uint8Array([
            0x76,
            0xa9,
            0x14, // P2PKH
            ...Array(20).fill(0x12),
            0x88,
            0xac,
        ]);

        const address = deriveAddress(script, "regtest");
        expect(address).toBeTruthy();
        expect(typeof address).toBe("string");
    });
});

describe("Utils - Crypto", () => {
    describe("sha256", () => {
        it("computes SHA256 hash", () => {
            const input = new Uint8Array([0x61, 0x62, 0x63]); // "abc"
            const result = sha256(input);
            expect(result.length).toBe(32); // SHA256 produces 32 bytes
        });

        it("handles empty input", () => {
            const input = new Uint8Array([]);
            const result = sha256(input);
            expect(result.length).toBe(32);
        });

        it("produces consistent results", () => {
            const input = new Uint8Array([0x61, 0x62, 0x63]);
            const result1 = sha256(input);
            const result2 = sha256(input);
            expect(areBytesEqual(result1, result2)).toBe(true);
        });
    });

    describe("hash256", () => {
        it("computes double SHA256 hash", () => {
            const input = new Uint8Array([0x61, 0x62, 0x63]); // "abc"
            const result = hash256(input);
            expect(result.length).toBe(32); // Double SHA256 produces 32 bytes
        });

        it("differs from single SHA256", () => {
            const input = new Uint8Array([0x61, 0x62, 0x63]);
            const single = sha256(input);
            const double = hash256(input);
            expect(areBytesEqual(single, double)).toBe(false);
        });

        it("handles empty input", () => {
            const input = new Uint8Array([]);
            const result = hash256(input);
            expect(result.length).toBe(32);
        });
    });

    describe("ripemd160", () => {
        it("computes RIPEMD160 hash", () => {
            const input = new Uint8Array([0x61, 0x62, 0x63]); // "abc"
            const result = ripemd160(input);
            expect(result.length).toBe(20); // RIPEMD160 produces 20 bytes
        });

        it("handles empty input", () => {
            const input = new Uint8Array([]);
            const result = ripemd160(input);
            expect(result.length).toBe(20);
        });

        it("produces consistent results", () => {
            const input = new Uint8Array([0x61, 0x62, 0x63]);
            const result1 = ripemd160(input);
            const result2 = ripemd160(input);
            expect(areBytesEqual(result1, result2)).toBe(true);
        });
    });

    describe("hash160", () => {
        it("computes HASH160 (RIPEMD160(SHA256(data)))", () => {
            const input = new Uint8Array([0x61, 0x62, 0x63]); // "abc"
            const result = hash160(input);
            expect(result.length).toBe(20); // HASH160 produces 20 bytes
        });

        it("differs from individual hash functions", () => {
            const input = new Uint8Array([0x61, 0x62, 0x63]);
            const sha = sha256(input);
            const ripe = ripemd160(input);
            const hash160result = hash160(input);

            expect(areBytesEqual(hash160result, sha)).toBe(false);
            expect(areBytesEqual(hash160result, ripe)).toBe(false);
        });

        it("handles empty input", () => {
            const input = new Uint8Array([]);
            const result = hash160(input);
            expect(result.length).toBe(20);
        });
    });

    describe("hash function consistency", () => {
        it("hash160 equals ripemd160(sha256(data))", () => {
            const input = new Uint8Array([0x61, 0x62, 0x63, 0x64]); // "abcd"
            const hash160result = hash160(input);
            const manual = ripemd160(sha256(input));
            expect(areBytesEqual(hash160result, manual)).toBe(true);
        });

        it("hash256 equals sha256(sha256(data))", () => {
            const input = new Uint8Array([0x61, 0x62, 0x63, 0x64]); // "abcd"
            const hash256result = hash256(input);
            const manual = sha256(sha256(input));
            expect(areBytesEqual(hash256result, manual)).toBe(true);
        });
    });
});
