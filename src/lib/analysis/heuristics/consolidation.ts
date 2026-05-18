import type { TransactionAnalysis, HeuristicResult } from "../../types";

/**
 * Consolidation Detection Heuristic.
 *
 * Detects consolidation transactions: many inputs combined into 1–2 outputs,
 * typically of the same script type. These reduce UTXO set size and are
 * common wallet maintenance operations.
 */
export function detectConsolidation(tx: TransactionAnalysis): HeuristicResult {
    const isCoinbase =
        tx.vin.length === 1 && tx.vin[0].txid === "0000000000000000000000000000000000000000000000000000000000000000";

    if (isCoinbase) {
        return { detected: false };
    }

    const spendableOutputs = tx.vout.filter((o) => o.script_type !== "op_return");

    if (tx.vin.length >= 5 && spendableOutputs.length <= 2) {
        // Check if all outputs match a single script type for higher confidence
        const outputTypes = new Set(spendableOutputs.map((o) => o.script_type));
        const sameType = outputTypes.size === 1;

        return {
            detected: true,
            confidence: sameType ? "high" : "medium",
        };
    }

    return { detected: false };
}
