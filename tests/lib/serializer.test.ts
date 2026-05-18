import { describe, it, expect } from "vitest";
import { BytesWriter } from "../../src/lib/parser/writer";
import { serializeLegacy, serializeSegWit } from "../../src/lib/parser/serializer";
import { hexToBytes } from "../../src/lib/utils/bytes";
import type { TransactionAnalysis } from "../../src/lib/types";

describe("Transaction Serializer Integration", () => {
    it("serializes legacy transaction with real BytesWriter", () => {
        const mockTx: TransactionAnalysis = {
            ok: true,
            network: "mainnet",
            segwit: false,
            txid: "abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890",
            wtxid: null,
            version: 1,
            locktime: 0,
            size_bytes: 100,
            weight: 400,
            vbytes: 100,
            total_input_sats: 100000,
            total_output_sats: 99000,
            fee_sats: 1000,
            fee_rate_sat_vb: 10,
            rbf_signaling: false,
            locktime_type: "none",
            locktime_value: 0,
            segwit_savings: null,
            vin: [
                {
                    txid: "abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890",
                    vout: 0,
                    script_sig_hex: "16",
                    script_asm: "OP_DUP OP_HASH160",
                    sequence: 0xffffffff,
                    script_type: "p2pkh",
                    witness: [],
                    address: "test",
                    relative_timelock: null as any,
                    prevout: { value_sats: 50000, script_pubkey_hex: "76a914" } as any,
                },
            ],
            vout: [
                {
                    n: 0,
                    value_sats: 99000,
                    script_pubkey_hex: "76a914",
                    script_pubkey: new Uint8Array([0x76, 0xa9, 0x14]),
                    script_asm: "OP_DUP OP_HASH160",
                    script_type: "p2pkh",
                    address: "test",
                },
            ],
            warnings: [],
        };

        const result = serializeLegacy(mockTx);

        expect(result).toBeInstanceOf(Uint8Array);
        expect(result.length).toBeGreaterThan(0);
    });

    it("serializes segwit transaction with real BytesWriter", () => {
        const mockTx: TransactionAnalysis = {
            ok: true,
            network: "mainnet",
            segwit: true,
            txid: "abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890",
            wtxid: "1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef",
            version: 2,
            locktime: 100,
            size_bytes: 150,
            weight: 600,
            vbytes: 150,
            total_input_sats: 200000,
            total_output_sats: 198000,
            fee_sats: 2000,
            fee_rate_sat_vb: 13,
            rbf_signaling: true,
            locktime_type: "block" as any,
            locktime_value: 100,
            segwit_savings: 25 as any,
            vin: [
                {
                    txid: "abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890",
                    vout: 1,
                    script_sig_hex: "16",
                    script_asm: "OP_0 OP_HASH160",
                    sequence: 0xfffffffe,
                    script_type: "p2wpkh",
                    witness: ["30"],
                    address: "test",
                    relative_timelock: null as any,
                    prevout: { value_sats: 100000, script_pubkey_hex: "76a914" } as any,
                },
            ],
            vout: [
                {
                    n: 0,
                    value_sats: 198000,
                    script_pubkey_hex: "76a914",
                    script_pubkey: new Uint8Array([0x00, 0x14]),
                    script_asm: "OP_0 OP_HASH160",
                    script_type: "p2wpkh",
                    address: "test",
                },
            ],
            warnings: [],
        };

        const result = serializeSegWit(mockTx);

        expect(result).toBeInstanceOf(Uint8Array);
        expect(result.length).toBeGreaterThan(0);
    });

    it("handles empty transaction", () => {
        const emptyTx: TransactionAnalysis = {
            ok: true,
            network: "mainnet",
            segwit: false,
            txid: "abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890",
            wtxid: null,
            version: 1,
            locktime: 0,
            size_bytes: 10,
            weight: 40,
            vbytes: 10,
            total_input_sats: 0,
            total_output_sats: 0,
            fee_sats: 0,
            fee_rate_sat_vb: 0,
            rbf_signaling: false,
            locktime_type: "none",
            locktime_value: 0,
            segwit_savings: null,
            vin: [],
            vout: [],
            warnings: [],
        };

        const legacyResult = serializeLegacy(emptyTx);
        const segwitResult = serializeSegWit(emptyTx);

        expect(legacyResult).toBeInstanceOf(Uint8Array);
        expect(segwitResult).toBeInstanceOf(Uint8Array);
        expect(segwitResult.length).toBeGreaterThanOrEqual(legacyResult.length); // Segwit should be same or larger size
    });
});
