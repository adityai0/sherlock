import type { TransactionAnalysis, AnalyzedTransaction, FeeRateStats, AnalysisSummary } from "../types";

/**
 * Helper for streaming fee rate statistics using Reservoir Sampling
 * for median estimation and simple accumulators for others.
 */
export class FeeRateAggregator {
    public min = Infinity;
    public max = -Infinity;
    public sum = 0;
    public count = 0;

    // Reservoir Sampling (size 1000 for high accuracy median)
    private reservoir = new Float64Array(1000);
    private samplesSeen = 0;

    /**
     * Adds a new fee rate to the aggregation.
     */
    add(rate: number): void {
        if (rate <= 0) return;

        this.min = Math.min(this.min, rate);
        this.max = Math.max(this.max, rate);
        this.sum += rate;
        this.count++;

        // Reservoir Sampling
        if (this.samplesSeen < this.reservoir.length) {
            this.reservoir[this.samplesSeen] = rate;
        } else {
            const j = Math.floor(Math.random() * (this.samplesSeen + 1));
            if (j < this.reservoir.length) {
                this.reservoir[j] = rate;
            }
        }
        this.samplesSeen++;
    }

    /**
     * Merges another aggregator into this one.
     */
    merge(other: FeeRateAggregator): void {
        this.min = Math.min(this.min, other.min);
        this.max = Math.max(this.max, other.max);
        this.sum += other.sum;
        this.count += other.count;

        // For merging reservoirs, we just take a random mix
        for (let i = 0; i < Math.min(other.samplesSeen, other.reservoir.length); i++) {
            if (this.samplesSeen < this.reservoir.length) {
                this.reservoir[this.samplesSeen++] = other.reservoir[i];
            } else {
                const j = Math.floor(Math.random() * (this.samplesSeen + 1));
                if (j < this.reservoir.length) {
                    this.reservoir[j] = other.reservoir[i];
                }
                this.samplesSeen++;
            }
        }
    }

    /**
     * Returns the final FeeRateStats.
     */
    getStats(): FeeRateStats {
        if (this.count === 0) {
            return { min_sat_vb: 0, max_sat_vb: 0, median_sat_vb: 0, mean_sat_vb: 0 };
        }

        const meanValue = Number((this.sum / this.count).toFixed(1));

        // Compute median from reservoir
        const validSamples = Math.min(this.samplesSeen, this.reservoir.length);
        const sorted = this.reservoir.slice(0, validSamples).sort();
        const mid = Math.floor(validSamples / 2);
        const medianValue =
            validSamples % 2 === 0 ? Number(((sorted[mid - 1] + sorted[mid]) / 2).toFixed(1)) : sorted[mid];

        return {
            min_sat_vb: this.min === Infinity ? 0 : this.min,
            max_sat_vb: this.max === -Infinity ? 0 : this.max,
            median_sat_vb: medianValue,
            mean_sat_vb: meanValue,
        };
    }
}

/**
 * Computes fee rate statistics from an array of fee rates.
 */
export function computeFeeRateStats(rates: number[]): FeeRateStats {
    const agg = new FeeRateAggregator();
    for (const r of rates) agg.add(r);
    return agg.getStats();
}

/**
 * Computes script type distribution from parsed transactions.
 */
export function computeScriptTypeDistribution(transactions: TransactionAnalysis[]): Record<string, number> {
    const dist: Record<string, number> = {};
    for (const tx of transactions) {
        for (const out of tx.vout) {
            const type = out.script_type || "unknown";
            dist[type] = (dist[type] || 0) + 1;
        }
    }
    return dist;
}

/**
 * Counts transactions that have at least one heuristic with detected === true.
 */
export function countFlaggedTransactions(analyzed: AnalyzedTransaction[]): number {
    return analyzed.filter((tx) => Object.values(tx.heuristics).some((h) => h.detected)).length;
}

/**
 * Extracts non-coinbase fee rates from parsed transactions.
 */
export function extractFeeRates(transactions: TransactionAnalysis[]): number[] {
    const rates: number[] = [];
    for (let i = 0; i < transactions.length; i++) {
        const tx = transactions[i];
        const isCoinbase =
            tx.vin.length === 1 &&
            tx.vin[0].txid === "0000000000000000000000000000000000000000000000000000000000000000";
        if (!isCoinbase && tx.fee_rate_sat_vb > 0) {
            rates.push(tx.fee_rate_sat_vb);
        }
    }
    return rates;
}

/**
 * Builds a complete AnalysisSummary from analyzed transactions and parsed transactions.
 */
export function buildAnalysisSummary(
    parsedTxs: TransactionAnalysis[],
    analyzedTxs: AnalyzedTransaction[],
    heuristicsApplied: string[],
): AnalysisSummary {
    return {
        total_transactions_analyzed: parsedTxs.length,
        heuristics_applied: heuristicsApplied,
        flagged_transactions: countFlaggedTransactions(analyzedTxs),
        script_type_distribution: computeScriptTypeDistribution(parsedTxs),
        fee_rate_stats: computeFeeRateStats(extractFeeRates(parsedTxs)),
    };
}
