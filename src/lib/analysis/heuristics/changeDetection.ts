import type { TransactionAnalysis, HeuristicResult, ScriptType } from "../../types";

/**
 * Change Detection Heuristic.
 *
 * Identifies the likely change output using multiple methods:
 * 1. Script type match — change output matches the dominant input script type.
 * 2. Round number analysis — payment amounts tend to be round; non-round is likely change.
 */
export function detectChange(tx: TransactionAnalysis): HeuristicResult {
    const isCoinbase =
        tx.vin.length === 1 && tx.vin[0].txid === "0000000000000000000000000000000000000000000000000000000000000000";

    if (isCoinbase || tx.vout.length < 2) {
        return { detected: false };
    }

    const spendableOutputs = tx.vout.filter((o) => o.script_type !== "op_return");
    if (spendableOutputs.length < 2) {
        return { detected: false };
    }

    // Determine dominant input script type
    const inputTypes = tx.vin.map((i) => i.script_type).filter((t): t is ScriptType => t !== "unknown");

    if (inputTypes.length === 0) {
        return { detected: false };
    }

    const typeCounts = new Map<string, number>();
    for (const t of inputTypes) {
        typeCounts.set(t, (typeCounts.get(t) || 0) + 1);
    }
    const dominantType = [...typeCounts.entries()].sort((a, b) => b[1] - a[1])[0][0];

    // Method 1: Script type match
    const matchingOutputs = spendableOutputs.filter((o) => o.script_type === dominantType);
    const nonMatchingOutputs = spendableOutputs.filter((o) => o.script_type !== dominantType);

    if (matchingOutputs.length === 1 && nonMatchingOutputs.length >= 1) {
        return {
            detected: true,
            likely_change_index: matchingOutputs[0].n,
            method: "script_type_match",
            confidence: "high",
        };
    }

    // Method 2: Round number — if exactly one output is non-round, it's likely change
    const roundDivisors = [
        100_000_000, // 1 BTC
        10_000_000, // 0.1 BTC
        1_000_000, // 0.01 BTC
        100_000, // 0.001 BTC
        10_000, // 0.0001 BTC
    ];

    function isRound(sats: number): boolean {
        return roundDivisors.some((d) => sats % d === 0 && sats > 0);
    }

    const roundOutputs = spendableOutputs.filter((o) => isRound(o.value_sats));
    const nonRoundOutputs = spendableOutputs.filter((o) => !isRound(o.value_sats));

    if (roundOutputs.length >= 1 && nonRoundOutputs.length === 1) {
        return {
            detected: true,
            likely_change_index: nonRoundOutputs[0].n,
            method: "round_number",
            confidence: "medium",
        };
    }

    // Method 3: Smallest output among same-type outputs is likely change
    if (matchingOutputs.length >= 1) {
        const smallest = matchingOutputs.reduce((min, o) => (o.value_sats < min.value_sats ? o : min));
        return {
            detected: true,
            likely_change_index: smallest.n,
            method: "smallest_same_type",
            confidence: "low",
        };
    }

    return { detected: false };
}
