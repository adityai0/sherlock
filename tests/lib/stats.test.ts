import { describe, it, expect } from "vitest";
import {
    computeFeeRateStats,
    computeScriptTypeDistribution,
    countFlaggedTransactions,
    extractFeeRates,
} from "../../src/lib/analysis/stats";
import type { TransactionAnalysis, AnalyzedTransaction } from "../../src/lib/types";

describe("Statistics Logic", () => {
    describe("computeFeeRateStats", () => {
        it("handles empty rates array", () => {
            const stats = computeFeeRateStats([]);
            expect(stats.min_sat_vb).toBe(0);
            expect(stats.median_sat_vb).toBe(0);
        });

        it("computes min, max, mean, and median correctly", () => {
            const rates = [10, 20, 30, 40, 50];
            const stats = computeFeeRateStats(rates);
            expect(stats.min_sat_vb).toBe(10);
            expect(stats.max_sat_vb).toBe(50);
            expect(stats.mean_sat_vb).toBe(30);
            expect(stats.median_sat_vb).toBe(30);
        });

        it("computes median for even-length arrays", () => {
            const rates = [10, 20, 30, 40];
            const stats = computeFeeRateStats(rates);
            expect(stats.median_sat_vb).toBe(25);
        });
    });

    describe("computeScriptTypeDistribution", () => {
        it("groups script types from transaction outputs", () => {
            const txs: any[] = [
                { vout: [{ script_type: "p2pkh" }, { script_type: "p2wpkh" }] },
                { vout: [{ script_type: "p2pkh" }] },
            ];
            const dist = computeScriptTypeDistribution(txs);
            expect(dist.p2pkh).toBe(2);
            expect(dist.p2wpkh).toBe(1);
        });
    });

    describe("countFlaggedTransactions", () => {
        it("counts transactions with at least one detected heuristic", () => {
            const analyzed: any[] = [
                { heuristics: { h1: { detected: true }, h2: { detected: false } } },
                { heuristics: { h1: { detected: false } } },
            ];
            expect(countFlaggedTransactions(analyzed)).toBe(1);
        });
    });

    describe("extractFeeRates", () => {
        it("ignores coinbase transactions", () => {
            const txs: any[] = [
                {
                    vin: [{ txid: "0".repeat(64) }],
                    fee_rate_sat_vb: 10,
                },
                {
                    vin: [{ txid: "1".repeat(64) }],
                    fee_rate_sat_vb: 20,
                },
            ];
            const rates = extractFeeRates(txs);
            expect(rates).toEqual([20]);
        });
    });
});
