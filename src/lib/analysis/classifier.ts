import type { TransactionAnalysis, HeuristicResult, TransactionClassification } from "../types";

/**
 * Classifies a transaction based on its structure and heuristic results.
 */
export function classifyTransaction(
    tx: TransactionAnalysis,
    heuristics: Record<string, HeuristicResult>,
): TransactionClassification {
    const isCoinbase =
        tx.vin.length === 1 && tx.vin[0].txid === "0000000000000000000000000000000000000000000000000000000000000000";

    if (isCoinbase) {
        return "unknown";
    }

    if (heuristics.coinjoin?.detected) {
        return "coinjoin";
    }

    if (heuristics.consolidation?.detected) {
        return "consolidation";
    }

    const spendableOutputs = tx.vout.filter((o) => o.script_type !== "op_return");

    // Self-transfer: all outputs match the dominant input script type
    const inputTypes = tx.vin.map((i) => i.script_type).filter((t) => t !== "unknown");
    if (inputTypes.length > 0 && spendableOutputs.length > 0) {
        const dominantType = inputTypes[0];
        const allMatch = spendableOutputs.every((o) => o.script_type === dominantType);
        if (allMatch && spendableOutputs.length <= 2 && tx.vin.length >= 1) {
            const allInputsSameType = inputTypes.every((t) => t === dominantType);
            if (allInputsSameType && !heuristics.round_number_payment?.detected) {
                return "self_transfer";
            }
        }
    }

    // Batch payment: 1–3 inputs, many outputs (≥ 3 spendable)
    if (tx.vin.length <= 3 && spendableOutputs.length >= 3) {
        return "batch_payment";
    }

    // Simple payment: 1–2 inputs, 2 outputs
    if (tx.vin.length <= 2 && spendableOutputs.length === 2) {
        return "simple_payment";
    }

    // Single output (no change)
    if (tx.vin.length <= 2 && spendableOutputs.length === 1) {
        return "simple_payment";
    }

    return "unknown";
}
