import { describe, it, expect } from "vitest";
import { parseScript } from "../../src/lib/script/parser";
import { classifyScript, extractOpReturnData, detectInputSpendType } from "../../src/lib/script/classifier";
import { Opcode } from "../../src/lib/script/opcodes";

describe("Script Classifier", () => {
    describe("classifyScript", () => {
        it("classifies empty script as unknown", () => {
            const result = classifyScript(new Uint8Array([]));
            expect(result).toBe("unknown");
        });

        it("classifies OP_RETURN script", () => {
            const script = new Uint8Array([Opcode.OP_RETURN]);
            const result = classifyScript(script);
            expect(result).toBe("op_return");
        });

        it("classifies P2PKH script", () => {
            const script = new Uint8Array([
                Opcode.OP_DUP, // 0x76
                Opcode.OP_HASH160, // 0xa9
                0x14, // OP_PUSHBYTES_20
                ...Array(20).fill(0x12), // 20-byte hash
                Opcode.OP_EQUALVERIFY, // 0x88
                Opcode.OP_CHECKSIG, // 0xac
            ]);
            const result = classifyScript(script);
            expect(result).toBe("p2pkh");
        });

        it("classifies P2SH script", () => {
            const script = new Uint8Array([
                Opcode.OP_HASH160, // 0xa9
                0x14, // OP_PUSHBYTES_20
                ...Array(20).fill(0x34), // 20-byte hash
                Opcode.OP_EQUAL, // 0x87
            ]);
            const result = classifyScript(script);
            expect(result).toBe("p2sh");
        });

        it("classifies P2WPKH script", () => {
            const script = new Uint8Array([
                Opcode.OP_0, // 0x00
                0x14, // OP_PUSHBYTES_20
                ...Array(20).fill(0x56), // 20-byte witness program
            ]);
            const result = classifyScript(script);
            expect(result).toBe("p2wpkh");
        });

        it("classifies P2WSH script", () => {
            const script = new Uint8Array([
                Opcode.OP_0, // 0x00
                0x20, // OP_PUSHBYTES_32
                ...Array(32).fill(0x78), // 32-byte witness program
            ]);
            const result = classifyScript(script);
            expect(result).toBe("p2wsh");
        });

        it("classifies P2TR (Taproot) script", () => {
            const script = new Uint8Array([
                Opcode.OP_1, // 0x51
                0x20, // OP_PUSHBYTES_32
                ...Array(32).fill(0x90), // 32-byte taproot output
            ]);
            const result = classifyScript(script);
            expect(result).toBe("p2tr");
        });

        it("classifies non-standard scripts as unknown", () => {
            const script = new Uint8Array([0x99, 0x88, 0x77]); // Random opcodes
            const result = classifyScript(script);
            expect(result).toBe("unknown");
        });

        it("handles malformed P2PKH script", () => {
            const script = new Uint8Array([
                Opcode.OP_DUP,
                Opcode.OP_HASH160,
                0x14,
                ...Array(19).fill(0x12), // Only 19 bytes instead of 20
                Opcode.OP_EQUALVERIFY,
                Opcode.OP_CHECKSIG,
            ]);
            const result = classifyScript(script);
            expect(result).toBe("unknown");
        });

        it("handles malformed P2SH script", () => {
            const script = new Uint8Array([
                Opcode.OP_HASH160,
                0x14,
                ...Array(19).fill(0x34), // Only 19 bytes instead of 20
                Opcode.OP_EQUAL,
            ]);
            const result = classifyScript(script);
            expect(result).toBe("unknown");
        });
    });

    describe("extractOpReturnData", () => {
        it("returns undefined for non-OP_RETURN scripts", () => {
            const script = new Uint8Array([Opcode.OP_DUP, Opcode.OP_CHECKSIG]);
            const result = extractOpReturnData(script);
            expect(result).toBeUndefined();
        });

        it("extracts data from simple OP_RETURN with single-byte push", () => {
            const script = new Uint8Array([
                Opcode.OP_RETURN,
                0x03, // Push 3 bytes
                0x12,
                0x34,
                0x56,
            ]);
            const result = extractOpReturnData(script);
            expect(result).toBe("123456");
        });

        it("extracts data from OP_RETURN with multiple pushes", () => {
            const script = new Uint8Array([
                Opcode.OP_RETURN,
                0x02, // Push 2 bytes
                0x11,
                0x22,
                0x01, // Push 1 byte
                0x33,
            ]);
            const result = extractOpReturnData(script);
            expect(result).toBe("112233");
        });

        it("handles OP_RETURN with OP_PUSHDATA1", () => {
            const data = new Array(255).fill(0x42).map((_, i) => i % 256);
            const script = new Uint8Array([
                Opcode.OP_RETURN,
                Opcode.OP_PUSHDATA1,
                0xff, // Length = 255
                ...data,
            ]);
            const result = extractOpReturnData(script);
            expect(result).toBe(data.map((b) => b.toString(16).padStart(2, "0")).join(""));
        });

        it("handles OP_RETURN with OP_PUSHDATA2", () => {
            const data = new Array(300).fill(0x43).map((_, i) => i % 256);
            const script = new Uint8Array([
                Opcode.OP_RETURN,
                Opcode.OP_PUSHDATA2,
                0x2c,
                0x01, // Length = 300 (little endian)
                ...data,
            ]);
            const result = extractOpReturnData(script);
            expect(result).toBe(data.map((b) => b.toString(16).padStart(2, "0")).join(""));
        });

        it("handles OP_RETURN with OP_PUSHDATA4", () => {
            const data = new Array(100).fill(0x44).map((_, i) => i % 256);
            const script = new Uint8Array([
                Opcode.OP_RETURN,
                Opcode.OP_PUSHDATA4,
                0x64,
                0x00,
                0x00,
                0x00, // Length = 100 (little endian)
                ...data,
            ]);
            const result = extractOpReturnData(script);
            expect(result).toBe(data.map((b) => b.toString(16).padStart(2, "0")).join(""));
        });

        it("stops at non-push opcode in OP_RETURN", () => {
            const script = new Uint8Array([
                Opcode.OP_RETURN,
                0x02, // Push 2 bytes
                0x11,
                0x22,
                Opcode.OP_NOP, // Non-push opcode - should stop here
                0x01, // This should not be included
                0x33,
            ]);
            const result = extractOpReturnData(script);
            expect(result).toBe("1122");
        });

        it("handles empty OP_RETURN", () => {
            const script = new Uint8Array([Opcode.OP_RETURN]);
            const result = extractOpReturnData(script);
            expect(result).toBe("");
        });
    });

    describe("detectInputSpendType", () => {
        const p2pkhScript = new Uint8Array([
            Opcode.OP_DUP,
            Opcode.OP_HASH160,
            0x14,
            ...Array(20).fill(0x12),
            Opcode.OP_EQUALVERIFY,
            Opcode.OP_CHECKSIG,
        ]);

        const p2wpkhScript = new Uint8Array([Opcode.OP_0, 0x14, ...Array(20).fill(0x56)]);

        const p2wshScript = new Uint8Array([Opcode.OP_0, 0x20, ...Array(32).fill(0x78)]);

        const p2shScript = new Uint8Array([Opcode.OP_HASH160, 0x14, ...Array(20).fill(0x34), Opcode.OP_EQUAL]);

        it("detects P2PKH spend type", () => {
            const scriptSig = new Uint8Array([0x47, 0x30, 0x44]); // Mock signature
            const witness: Uint8Array[] = [];

            const result = detectInputSpendType(p2pkhScript, scriptSig, witness);
            expect(result).toBe("p2pkh");
        });

        it("rejects P2PKH with witness", () => {
            const scriptSig = new Uint8Array([0x47, 0x30, 0x44]);
            const witness = [new Uint8Array([0x30])];

            const result = detectInputSpendType(p2pkhScript, scriptSig, witness);
            expect(result).toBe("unknown");
        });

        it("detects P2WPKH spend type", () => {
            const scriptSig = new Uint8Array([]);
            const witness = [new Uint8Array([0x30]), new Uint8Array([0x21])];

            const result = detectInputSpendType(p2wpkhScript, scriptSig, witness);
            expect(result).toBe("p2wpkh");
        });

        it("detects P2WSH spend type", () => {
            const scriptSig = new Uint8Array([]);
            const witness = [new Uint8Array([0x30]), new Uint8Array([0x21]), new Uint8Array([0x22])];

            const result = detectInputSpendType(p2wshScript, scriptSig, witness);
            expect(result).toBe("p2wsh");
        });

        it("detects nested P2SH-P2WPKH spend type", () => {
            // Create redeem script (P2WPKH)
            const redeemScript = new Uint8Array([Opcode.OP_0, 0x14, ...Array(20).fill(0x56)]);

            // Create scriptSig that pushes redeemScript with proper length prefix
            const scriptSig = new Uint8Array([
                redeemScript.length, // Push length
                ...redeemScript,
            ]);

            const witness = [new Uint8Array([0x30]), new Uint8Array([0x21])];

            const result = detectInputSpendType(p2shScript, scriptSig, witness);
            expect(result).toBe("p2sh-p2wpkh");
        });

        it("detects nested P2SH-P2WSH spend type", () => {
            // Create redeem script (P2WSH)
            const redeemScript = new Uint8Array([Opcode.OP_0, 0x20, ...Array(32).fill(0x78)]);

            // Create scriptSig that pushes redeemScript with proper length prefix
            const scriptSig = new Uint8Array([
                redeemScript.length, // Push length
                ...redeemScript,
            ]);

            const witness = [new Uint8Array([0x30]), new Uint8Array([0x21]), new Uint8Array([0x22])];

            const result = detectInputSpendType(p2shScript, scriptSig, witness);
            expect(result).toBe("p2sh-p2wsh");
        });

        it("detects legacy P2SH spend type", () => {
            const scriptSig = new Uint8Array([0x47, 0x30, 0x44]); // Mock signature + script
            const witness: Uint8Array[] = [];

            const result = detectInputSpendType(p2shScript, scriptSig, witness);
            expect(result).toBe("unknown"); // Legacy P2SH returns unknown
        });

        it("returns unknown for mismatched spend types", () => {
            const scriptSig = new Uint8Array([]);
            const witness = [new Uint8Array([0x30])]; // Only 1 witness item

            const result = detectInputSpendType(p2wpkhScript, scriptSig, witness);
            expect(result).toBe("unknown");
        });

        it("returns unknown for unknown prevout script", () => {
            const unknownScript = new Uint8Array([0x99, 0x88]);
            const scriptSig = new Uint8Array([0x47]);
            const witness: Uint8Array[] = [];

            const result = detectInputSpendType(unknownScript, scriptSig, witness);
            expect(result).toBe("unknown");
        });
    });
});

describe("Script Parser", () => {
    describe("parseScript", () => {
        it("parses empty script", () => {
            const result = parseScript(new Uint8Array([]));
            expect(result).toBe("");
        });

        it("parses single opcode script", () => {
            const script = new Uint8Array([Opcode.OP_DUP]);
            const result = parseScript(script);
            expect(result).toBe("OP_DUP");
        });

        it("parses multiple opcodes", () => {
            const script = new Uint8Array([Opcode.OP_DUP, Opcode.OP_HASH160, Opcode.OP_EQUAL]);
            const result = parseScript(script);
            expect(result).toBe("OP_DUP OP_HASH160 OP_EQUAL");
        });

        it("parses direct push (1-75 bytes)", () => {
            const script = new Uint8Array([
                0x03, // Push 3 bytes
                0xaa,
                0xbb,
                0xcc, // Data
            ]);
            const result = parseScript(script);
            expect(result).toBe("OP_PUSHBYTES_3 aabbcc");
        });

        it("parses OP_PUSHDATA1", () => {
            const script = new Uint8Array([
                Opcode.OP_PUSHDATA1,
                0x03, // Length 3
                0xaa,
                0xbb,
                0xcc, // Data
            ]);
            const result = parseScript(script);
            expect(result).toBe("OP_PUSHDATA1 aabbcc");
        });

        it("parses OP_PUSHDATA2", () => {
            const script = new Uint8Array([
                Opcode.OP_PUSHDATA2,
                0x03,
                0x00, // Length 3 (little-endian)
                0xaa,
                0xbb,
                0xcc, // Data
            ]);
            const result = parseScript(script);
            expect(result).toBe("OP_PUSHDATA2 aabbcc");
        });

        it("parses OP_PUSHDATA4", () => {
            const script = new Uint8Array([
                Opcode.OP_PUSHDATA4,
                0x03,
                0x00,
                0x00,
                0x00, // Length 3 (little-endian)
                0xaa,
                0xbb,
                0xcc, // Data
            ]);
            const result = parseScript(script);
            expect(result).toBe("OP_PUSHDATA4 aabbcc");
        });

        it("parses complex script with mixed opcodes and data", () => {
            const script = new Uint8Array([
                Opcode.OP_DUP,
                Opcode.OP_HASH160,
                0x14, // Push 20 bytes
                ...Array(20).fill(0xaa), // Hash data
                Opcode.OP_EQUALVERIFY,
                Opcode.OP_CHECKSIG,
            ]);
            const result = parseScript(script);
            expect(result).toContain("OP_DUP");
            expect(result).toContain("OP_HASH160");
            expect(result).toContain("OP_PUSHBYTES_20");
            expect(result).toContain("OP_EQUALVERIFY");
            expect(result).toContain("OP_CHECKSIG");
        });

        it("handles unknown opcodes", () => {
            const script = new Uint8Array([0xff, 0xfe]); // Unknown opcodes
            const result = parseScript(script);
            expect(result).toBe("OP_UNKNOWN_FF OP_UNKNOWN_FE");
        });

        it("handles truncated script gracefully", () => {
            const script = new Uint8Array([
                Opcode.OP_PUSHDATA1,
                0x05, // Length 5
                0xaa,
                0xbb, // Only 2 bytes of data (truncated)
            ]);
            const result = parseScript(script);
            expect(result).toContain("[INVALID_SCRIPT_TRUNCATED]");
        });

        it("handles zero-byte direct push", () => {
            const script = new Uint8Array([0x00]); // Push 0 bytes
            const result = parseScript(script);
            expect(result).toBe("OP_0"); // 0x00 is OP_0, not a push
        });

        it("handles maximum direct push (75 bytes)", () => {
            const script = new Uint8Array([
                0x4b, // Push 75 bytes
                ...Array(75).fill(0x12), // 75 bytes of data
            ]);
            const result = parseScript(script);
            expect(result).toContain("OP_PUSHBYTES_75");
            expect(result).not.toContain("[INVALID_SCRIPT_TRUNCATED]");
        });

        it("parses P2PKH script correctly", () => {
            const script = new Uint8Array([
                Opcode.OP_DUP,
                Opcode.OP_HASH160,
                0x14, // Push 20 bytes
                ...Array(20).fill(0xaa), // Hash
                Opcode.OP_EQUALVERIFY,
                Opcode.OP_CHECKSIG,
            ]);
            const result = parseScript(script);
            expect(result).toBe("OP_DUP OP_HASH160 OP_PUSHBYTES_20 " + "aa".repeat(20) + " OP_EQUALVERIFY OP_CHECKSIG");
        });

        it("parses P2SH script correctly", () => {
            const script = new Uint8Array([
                Opcode.OP_HASH160,
                0x14, // Push 20 bytes
                ...Array(20).fill(0xbb), // Hash
                Opcode.OP_EQUAL,
            ]);
            const result = parseScript(script);
            expect(result).toBe("OP_HASH160 OP_PUSHBYTES_20 " + "bb".repeat(20) + " OP_EQUAL");
        });

        it("parses OP_RETURN script", () => {
            const script = new Uint8Array([
                Opcode.OP_RETURN,
                0x08, // Push 8 bytes
                0x48,
                0x65,
                0x6c,
                0x6c,
                0x6f,
                0x20,
                0x57,
                0x6f, // "Hello Wo"
            ]);
            const result = parseScript(script);
            expect(result).toBe("OP_RETURN OP_PUSHBYTES_8 48656c6c6f20576f");
        });

        it("handles empty data pushes", () => {
            const script = new Uint8Array([
                Opcode.OP_PUSHDATA1,
                0x00, // Length 0
            ]);
            const result = parseScript(script);
            expect(result).toBe("OP_PUSHDATA1 "); // Note the space for empty data
        });
    });
});
