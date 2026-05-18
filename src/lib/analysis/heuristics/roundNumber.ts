import type { TransactionAnalysis, HeuristicResult } from "../../types";

const ROUND_DIVISORS = [
    100_000_000, // 1 BTC
    10_000_000, // 0.1 BTC
    1_000_000, // 0.01 BTC
    100_000, // 0.001 BTC
    10_000, // 0.0001 BTC
];

/**
 * Round Number Payment Heuristic.
 *
 * Identifies outputs with values that are round BTC amounts.
 * Round-number outputs are more likely to be payments;
 * non-round outputs are more likely to be change.
 */
export function detectRoundNumber(tx: TransactionAnalysis): HeuristicResult {
    const isCoinbase =
        tx.vin.length === 1 && tx.vin[0].txid === "0000000000000000000000000000000000000000000000000000000000000000";

    if (isCoinbase) {
        return { detected: false };
    }

    const spendableOutputs = tx.vout.filter((o) => o.script_type !== "op_return");

    const hasRound = spendableOutputs.some(
        (o) => o.value_sats > 0 && ROUND_DIVISORS.some((d) => o.value_sats % d === 0),
    );

    return { detected: hasRound };
}
