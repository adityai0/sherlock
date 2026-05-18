import type {
    BlockAnalysis,
    BlockAnalysisResult,
    FileAnalysisResult,
    AnalyzedTransaction,
    HeuristicResult,
} from "../types";
import { FeeRateAggregator, extractFeeRates, computeFeeRateStats } from "./stats";

import { detectCIOH } from "./heuristics/cioh";
import { detectChange } from "./heuristics/changeDetection";
import { detectCoinjoin } from "./heuristics/coinjoin";
import { detectConsolidation } from "./heuristics/consolidation";
import { detectRoundNumber } from "./heuristics/roundNumber";
import { classifyTransaction } from "./classifier";

const HEURISTIC_IDS = ["cioh", "change_detection", "coinjoin", "consolidation", "round_number_payment"] as const;

/**
 * Options for block analysis.
 */
export interface AnalysisOptions {
    /** Whether to include full transaction objects in the result. Default: true. */
    includeTransactions?: boolean;
}

/**
 * Analyzes a single parsed block, applying all heuristics and classifying transactions.
 */
export function analyzeBlock(block: BlockAnalysis, options: AnalysisOptions = {}): BlockAnalysisResult {
    const includeTransactions = options.includeTransactions !== false;
    const analyzedTxs: AnalyzedTransaction[] = [];

    // Summary data for statistics (always updated)
    let flagged_transactions = 0;
    const scriptDist: Record<string, number> = {};
    const feeAgg = new FeeRateAggregator();

    for (const tx of block.transactions) {
        const heuristics: Record<string, HeuristicResult> = {
            cioh: detectCIOH(tx),
            change_detection: detectChange(tx),
            coinjoin: detectCoinjoin(tx),
            consolidation: detectConsolidation(tx),
            round_number_payment: detectRoundNumber(tx),
        };

        const classification = classifyTransaction(tx, heuristics);

        // 1. Conditionally collect full objects
        if (includeTransactions) {
            analyzedTxs.push({
                txid: tx.txid,
                heuristics,
                classification,
            });
        }

        // 2. Always update aggregate summary statistics (Streaming Mode)
        if (Object.values(heuristics).some((h) => h.detected)) {
            flagged_transactions++;
        }

        for (const out of tx.vout) {
            const type = out.script_type || "unknown";
            scriptDist[type] = (scriptDist[type] || 0) + 1;
        }

        // 3. Streaming Fee Stats
        const isCoinbase =
            tx.vin.length === 1 &&
            tx.vin[0].txid === "0000000000000000000000000000000000000000000000000000000000000000";
        if (!isCoinbase) {
            feeAgg.add(tx.fee_rate_sat_vb);
        }
    }

    return {
        block_hash: block.block_header.block_hash,
        block_height: block.coinbase.bip34_height,
        tx_count: block.tx_count,
        analysis_summary: {
            total_transactions_analyzed: block.tx_count,
            heuristics_applied: [...HEURISTIC_IDS],
            flagged_transactions,
            script_type_distribution: scriptDist,
            fee_rate_stats: feeAgg.getStats(),
        },
        transactions: analyzedTxs,
    };
}

/**
 * Analyzes multiple parsed blocks and builds a file-level analysis result.
 */
export function analyzeFile(blocks: BlockAnalysis[], filename: string): FileAnalysisResult {
    const blockResults = blocks.map((b) => analyzeBlock(b));

    // Aggregate file-level stats
    const allFeeRates = blocks.flatMap((b) => extractFeeRates(b.transactions));
    const allScriptDist: Record<string, number> = {};
    for (const br of blockResults) {
        for (const [type, count] of Object.entries(br.analysis_summary.script_type_distribution)) {
            allScriptDist[type] = (allScriptDist[type] || 0) + count;
        }
    }

    /**
     * File-level transaction statistics must be calculated using `tx_count`
     * rather than the `transactions` array because the CLI truncates
     * transaction data for blocks after the first block to reduce JSON size.
     *
     * Using tx_count ensures statistics remain correct even when transaction
     * arrays are intentionally omitted.
     */
    return {
        ok: true,
        mode: "chain_analysis",
        file: filename,
        block_count: blockResults.length,
        analysis_summary: {
            total_transactions_analyzed: blocks.reduce((sum, block) => sum + block.tx_count, 0),
            heuristics_applied: [...HEURISTIC_IDS],
            flagged_transactions: blockResults.reduce(
                (sum, block) => sum + block.analysis_summary.flagged_transactions,
                0,
            ),
            script_type_distribution: allScriptDist,
            fee_rate_stats: computeFeeRateStats(allFeeRates),
        },
        blocks: blockResults,
    };
}
