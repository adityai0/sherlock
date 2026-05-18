import { describe, it, expect } from "vitest";
import { detectCIOH } from "../../src/lib/analysis/heuristics/cioh";
import { detectChange } from "../../src/lib/analysis/heuristics/changeDetection";
import { detectCoinjoin } from "../../src/lib/analysis/heuristics/coinjoin";
import { detectConsolidation } from "../../src/lib/analysis/heuristics/consolidation";
import type { TransactionAnalysis } from "../../src/lib/types";

// Helper to create a minimal mock transaction
function createMockTx(overrides: Partial<TransactionAnalysis> = {}): TransactionAnalysis {
    return {
        ok: true,
        network: "mainnet",
        segwit: false,
        txid: "0".repeat(64),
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
        vin: [],
        vout: [],
        warnings: [],
        ...overrides,
    };
}

describe("Heuristics Detection", () => {
    describe("detectCIOH (Common Input Ownership)", () => {
        it("detects CIOH when more than one input is present", () => {
            const tx = createMockTx({
                vin: [{ txid: "a", vout: 0 } as any, { txid: "b", vout: 0 } as any],
            });
            expect(detectCIOH(tx).detected).toBe(true);
        });

        it("does not detect CIOH for single input", () => {
            const tx = createMockTx({
                vin: [{ txid: "a", vout: 0 } as any],
            });
            expect(detectCIOH(tx).detected).toBe(false);
        });

        it("ignores coinbase transactions", () => {
            const tx = createMockTx({
                vin: [{ txid: "0".repeat(64), vout: 0xffffffff } as any],
            });
            expect(detectCIOH(tx).detected).toBe(false);
        });
    });

    describe("detectChange", () => {
        it("detects change using script_type_match", () => {
            const tx = createMockTx({
                vin: [{ script_type: "p2wpkh" } as any],
                vout: [
                    { n: 0, value_sats: 100000, script_type: "p2pkh" } as any, // payment
                    { n: 1, value_sats: 50000, script_type: "p2wpkh" } as any, // change
                ],
            });
            const result = detectChange(tx);
            expect(result.detected).toBe(true);
            expect(result.method).toBe("script_type_match");
            expect(result.likely_change_index).toBe(1);
        });

        it("detects change using round_number", () => {
            const tx = createMockTx({
                vin: [{ script_type: "p2wpkh" } as any],
                vout: [
                    { n: 0, value_sats: 1000000, script_type: "p2wpkh" } as any, // round payment
                    { n: 1, value_sats: 54321, script_type: "p2wpkh" } as any, // non-round change
                ],
            });
            const result = detectChange(tx);
            expect(result.detected).toBe(true);
            expect(result.method).toBe("round_number");
            expect(result.likely_change_index).toBe(1);
        });

        it("detects change using smallest_same_type as fallback", () => {
            const tx = createMockTx({
                vin: [{ script_type: "p2wpkh" } as any],
                vout: [
                    { n: 0, value_sats: 100000, script_type: "p2wpkh" } as any,
                    { n: 1, value_sats: 10000, script_type: "p2wpkh" } as any,
                ],
            });
            const result = detectChange(tx);
            expect(result.detected).toBe(true);
            expect(result.method).toBe("smallest_same_type");
            expect(result.likely_change_index).toBe(1);
        });
    });

    describe("detectCoinjoin", () => {
        it("detects coinjoin with many inputs and equal-value outputs", () => {
            const tx = createMockTx({
                vin: Array(5).fill({ txid: "a", vout: 0 } as any),
                vout: [
                    { value_sats: 10000, script_type: "p2wpkh" } as any,
                    { value_sats: 10000, script_type: "p2wpkh" } as any,
                    { value_sats: 10000, script_type: "p2wpkh" } as any,
                ],
            });
            expect(detectCoinjoin(tx).detected).toBe(true);
        });

        it("does not detect coinjoin with few inputs", () => {
            const tx = createMockTx({
                vin: Array(4).fill({ txid: "a", vout: 0 } as any),
                vout: Array(3).fill({ value_sats: 10000, script_type: "p2wpkh" } as any),
            });
            expect(detectCoinjoin(tx).detected).toBe(false);
        });
    });

    describe("detectConsolidation", () => {
        it("detects consolidation with many inputs and few outputs", () => {
            const tx = createMockTx({
                vin: Array(5).fill({ txid: "a", vout: 0 } as any),
                vout: [{ value_sats: 500000, script_type: "p2wpkh" } as any],
            });
            expect(detectConsolidation(tx).detected).toBe(true);
        });

        it("does not detect consolidation with many outputs", () => {
            const tx = createMockTx({
                vin: Array(5).fill({ txid: "a", vout: 0 } as any),
                vout: Array(3).fill({ value_sats: 100000, script_type: "p2wpkh" } as any),
            });
            expect(detectConsolidation(tx).detected).toBe(false);
        });
    });
});
