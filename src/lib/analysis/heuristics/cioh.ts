import type { TransactionAnalysis, HeuristicResult } from "../../types";

/**
 * Common Input Ownership Heuristic (CIOH).
 *
 * All inputs to a transaction likely belong to the same entity.
 * Flags transactions with more than one input.
 */
export function detectCIOH(tx: TransactionAnalysis): HeuristicResult {
    const isCoinbase =
        tx.vin.length === 1 && tx.vin[0].txid === "0000000000000000000000000000000000000000000000000000000000000000";

    if (isCoinbase) {
        return { detected: false };
    }

    return { detected: tx.vin.length > 1 };
}
