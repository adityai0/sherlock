import type { TransactionAnalysis, HeuristicResult } from "../../types";

/**
 * CoinJoin Detection Heuristic.
 *
 * Identifies CoinJoin transactions by looking for:
 * - Many inputs (≥ 5) from apparently different owners
 * - Multiple equal-value outputs (≥ 3) designed to obscure the transaction graph
 */
export function detectCoinjoin(tx: TransactionAnalysis): HeuristicResult {
    const isCoinbase =
        tx.vin.length === 1 && tx.vin[0].txid === "0000000000000000000000000000000000000000000000000000000000000000";

    if (isCoinbase) {
        return { detected: false };
    }

    if (tx.vin.length < 5) {
        return { detected: false };
    }

    const spendableOutputs = tx.vout.filter((o) => o.script_type !== "op_return");

    // Count outputs with equal values
    const valueCounts = new Map<number, number>();
    for (const o of spendableOutputs) {
        valueCounts.set(o.value_sats, (valueCounts.get(o.value_sats) || 0) + 1);
    }

    const maxEqualCount = Math.max(0, ...valueCounts.values());

    if (maxEqualCount >= 3) {
        return {
            detected: true,
            confidence: maxEqualCount >= 5 ? "high" : "medium",
        };
    }

    return { detected: false };
}
