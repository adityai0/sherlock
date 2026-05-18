import { describe, it, expect } from "vitest";
import { analyzeBlock, analyzeFile } from "../../src/lib/analysis/analyzer";
import type { BlockAnalysis, TransactionAnalysis } from "../../src/lib/types";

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

// Helper to create a minimal mock block
function createMockBlock(overrides: Partial<BlockAnalysis> = {}): BlockAnalysis {
    return {
        ok: true,
        mode: "block",
        block_header: {
            version: 1,
            prev_block_hash: "0".repeat(64),
            merkle_root: "0".repeat(64),
            merkle_root_valid: true,
            timestamp: 12345678,
            bits: "ffff001d",
            nonce: 0,
            block_hash: "1".repeat(64),
        },
        tx_count: 1,
        coinbase: {
            bip34_height: 100,
            coinbase_script_hex: "00",
            total_output_sats: 5000000000,
        },
        transactions: [createMockTx()],
        block_stats: {
            total_fees_sats: 1000,
            total_weight: 400,
            avg_fee_rate_sat_vb: 10,
            script_type_summary: { p2pkh: 1 },
        },
        ...overrides,
    };
}

describe("Analyzer Engine", () => {
    describe("analyzeBlock", () => {
        it("computes correct summary from a block", () => {
            const block = createMockBlock({
                tx_count: 2,
                transactions: [
                    createMockTx({
                        txid: "a".repeat(64),
                        total_input_sats: 100000,
                        total_output_sats: 90000,
                        fee_sats: 10000,
                        vbytes: 100,
                        fee_rate_sat_vb: 100,
                    }),
                    createMockTx({
                        txid: "b".repeat(64),
                        total_input_sats: 100000,
                        total_output_sats: 80000,
                        fee_sats: 20000,
                        vbytes: 100,
                        fee_rate_sat_vb: 200,
                    }),
                ],
            });

            const result = analyzeBlock(block);

            expect(result.tx_count).toBe(2);
            expect(result.block_hash).toBe(block.block_header.block_hash);
            expect(result.block_height).toBe(100);
            expect(result.transactions.length).toBe(2);
            expect(result.analysis_summary.total_transactions_analyzed).toBe(2);
        });

        it("classifies transactions based on heuristics", () => {
            // Simple payment heuristic: 1-to-1 or 1-to-2 with change
            const tx = createMockTx({
                vin: [{ prevout: { value_sats: 100000, script_pubkey_hex: "00" } } as any],
                vout: [
                    { value_sats: 50000, script_type: "p2wpkh" } as any,
                    { value_sats: 49000, script_type: "p2wpkh" } as any,
                ],
            });
            const block = createMockBlock({ transactions: [tx] });

            const result = analyzeBlock(block);
            expect(result.transactions[0].classification).toBeDefined();
        });
    });

    describe("analyzeFile", () => {
        it("aggregates data correctly across multiple blocks", () => {
            const block1 = createMockBlock({
                block_header: { block_hash: "1", bip34_height: 100 } as any,
                tx_count: 1,
                transactions: [createMockTx({ fee_rate_sat_vb: 10 })],
            });
            const block2 = createMockBlock({
                block_header: { block_hash: "2", bip34_height: 101 } as any,
                tx_count: 1,
                transactions: [createMockTx({ fee_rate_sat_vb: 20 })],
            });

            const fileResult = analyzeFile([block1, block2], "test.json");

            expect(fileResult.ok).toBe(true);
            expect(fileResult.block_count).toBe(2);
            expect(fileResult.analysis_summary.total_transactions_analyzed).toBe(2);
            expect(fileResult.analysis_summary.fee_rate_stats.min_sat_vb).toBe(10);
            expect(fileResult.analysis_summary.fee_rate_stats.max_sat_vb).toBe(20);
        });
    });
});
