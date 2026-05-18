/**
 * Represents a Bitcoin transaction ID or Block Hash as a hex string.
 * Typically 64 characters long.
 */
export type HexString = string;

/**
 * Represents the network type.
 * Currently only 'mainnet' is supported for Week 1.
 */
export type Network = "mainnet" | "testnet" | "regtest";

/**
 * Represents the type of script used in an output or input.
 */
export type ScriptType =
    | "p2pkh"
    | "p2sh"
    | "p2wpkh"
    | "p2wsh"
    | "p2tr"
    | "op_return"
    | "p2sh-p2wpkh"
    | "p2sh-p2wsh"
    | "p2tr_keypath"
    | "p2tr_scriptpath"
    | "unknown";

/**
 * Represents the type of locktime used in a transaction.
 */
export type LocktimeType = "none" | "block_height" | "unix_timestamp";

/**
 * Represents the relative timelock configuration for an input.
 */
export interface RelativeTimelock {
    /** Whether the relative timelock is enabled */
    enabled: boolean;
    /** The type of relative timelock, if enabled */
    type?: "blocks" | "time";
    /** The value of the relative timelock, if enabled */
    value?: number;
}

/**
 * Represents the savings from using SegWit.
 */
export interface SegwitSavings {
    /** The size of the witness data in bytes */
    witness_bytes: number;
    /** The size of the non-witness data in bytes */
    non_witness_bytes: number;
    /** The total size of the transaction in bytes */
    total_bytes: number;
    /** The actual weight of the transaction */
    weight_actual: number;
    /** The hypothetical weight if the transaction were legacy */
    weight_if_legacy: number;
    /** The percentage of savings by using SegWit */
    savings_pct: number;
}

/**
 * Represents a previous output (UTXO) being spent.
 */
export interface Prevout {
    /** The value of the output in satoshis */
    value_sats: number;
    /** The hex-encoded scriptPubKey */
    script_pubkey_hex: string;
    /** The raw scriptPubKey bytes (internal optimization) */
    script_pubkey?: Uint8Array;
}

/**
 * Represents a transaction input (vin).
 */
export interface TransactionInput {
    /** The transaction ID of the previous output */
    txid: HexString;
    /** The index of the previous output */
    vout: number;
    /** The sequence number of the input */
    sequence: number;
    /** The hex-encoded scriptSig */
    script_sig_hex: string;
    /** The assembly representation of the scriptSig */
    script_asm: string;
    /** The witness data (array of hex strings) */
    witness: string[];
    /** The type of script used */
    script_type: ScriptType;
    /** The address associated with the input, if applicable */
    address: string | null;
    /** The previous output being spent */
    prevout: Prevout;
    /** The relative timelock configuration */
    relative_timelock: RelativeTimelock;
    /** The assembly representation of the witness script (for p2wsh/nested) */
    witness_script_asm?: string;
    /** The witness ID (hash of witness data) */
    wtxid?: HexString | null;
}

/**
 * Represents a transaction output (vout).
 */
export interface TransactionOutput {
    /** The index of the output */
    n: number;
    /** The value of the output in satoshis */
    value_sats: number;
    /** The hex-encoded scriptPubKey */
    script_pubkey_hex: string;
    /** The raw scriptPubKey bytes (internal optimization) */
    script_pubkey: Uint8Array;
    /** The assembly representation of the scriptPubKey */
    script_asm: string;
    /** The type of script used */
    script_type: ScriptType;
    /** The address associated with the output, if applicable */
    address: string | null;
    /** The hex-encoded OP_RETURN data, if applicable */
    op_return_data_hex?: string;
    /** The UTF-8 decoded OP_RETURN data, if applicable */
    op_return_data_utf8?: string | null;
    /** The detected protocol of the OP_RETURN data, if applicable */
    op_return_protocol?: "omni" | "opentimestamps" | "unknown";
}

/**
 * Represents a warning generated during transaction analysis.
 */
export interface TransactionWarning {
    /** The warning code */
    code: "HIGH_FEE" | "DUST_OUTPUT" | "UNKNOWN_OUTPUT_SCRIPT" | "RBF_SIGNALING" | string;
    /** The warning message */
    message?: string;
}

/**
 * Represents the complete analysis of a Bitcoin transaction.
 */
export interface TransactionAnalysis {
    /** Whether the analysis was successful */
    ok: boolean;
    /** The network the transaction belongs to */
    network: Network;
    /** Whether the transaction is SegWit */
    segwit: boolean;
    /** The transaction ID */
    txid: HexString;
    /** The witness transaction ID (null for non-SegWit) */
    wtxid: HexString | null;
    /** The transaction version */
    version: number;
    /** The locktime value */
    locktime: number;
    /** The size of the transaction in bytes */
    size_bytes: number;
    /** The weight of the transaction */
    weight: number;
    /** The virtual size of the transaction in vbytes */
    vbytes: number;
    /** The total input value in satoshis */
    total_input_sats: number;
    /** The total output value in satoshis */
    total_output_sats: number;
    /** The fee paid in satoshis */
    fee_sats: number;
    /** The fee rate in satoshis per vbyte */
    fee_rate_sat_vb: number;
    /** Whether the transaction signals RBF */
    rbf_signaling: boolean;
    /** The type of locktime used */
    locktime_type: LocktimeType;
    /** The locktime value */
    locktime_value: number;
    /** The SegWit savings analysis (null for non-SegWit) */
    segwit_savings: SegwitSavings | null;
    /** The list of inputs */
    vin: TransactionInput[];
    /** The list of outputs */
    vout: TransactionOutput[];
    /** The list of warnings */
    warnings: TransactionWarning[];
}

/**
 * Represents the header of a Bitcoin block.
 */
export interface BlockHeader {
    /** The block version */
    version: number;
    /** The hash of the previous block */
    prev_block_hash: HexString;
    /** The merkle root hash */
    merkle_root: HexString;
    /** Whether the merkle root is valid */
    merkle_root_valid: boolean;
    /** The block timestamp */
    timestamp: number;
    /** The difficulty target (bits) */
    bits: string;
    /** The nonce */
    nonce: number;
    /** The block hash */
    block_hash: HexString;
}

/**
 * Represents the coinbase transaction details.
 */
export interface CoinbaseDetails {
    /** The BIP34 block height */
    bip34_height: number;
    /** The hex-encoded coinbase script */
    coinbase_script_hex: string;
    /** The total block reward (subsidy + fees) in satoshis */
    total_output_sats: number;
}

/**
 * Represents the summary statistics for a block.
 */
export interface BlockStats {
    /** The total fees in satoshis */
    total_fees_sats: number;
    /** The total weight of the block */
    total_weight: number;
    /** The average fee rate in satoshis per vbyte */
    avg_fee_rate_sat_vb: number;
    /** A summary of script types used in the block */
    script_type_summary: Record<string, number>;
}

/**
 * Represents the complete analysis of a Bitcoin block.
 */
export interface BlockAnalysis {
    /** Whether the analysis was successful */
    ok: boolean;
    /** The mode of operation */
    mode: "block";
    /** The block header analysis */
    block_header: BlockHeader;
    /** The number of transactions in the block */
    tx_count: number;
    /** The coinbase transaction details */
    coinbase: CoinbaseDetails;
    /** The list of transactions in the block */
    transactions: TransactionAnalysis[];
    /** The block statistics */
    block_stats: BlockStats;
}

/**
 * Represents a structured error response.
 */
export interface AnalysisError {
    /** Whether the operation was successful (always false for errors) */
    ok: false;
    /** The error details */
    error: {
        /** The error code */
        code: string;
        /** The error message */
        message: string;
    };
}

/** Confidence level for a heuristic detection. */
export type Confidence = "low" | "medium" | "high";

/** Transaction classification categories. */
export type TransactionClassification =
    | "simple_payment"
    | "consolidation"
    | "coinjoin"
    | "self_transfer"
    | "batch_payment"
    | "unknown";

/**
 * Result of a single heuristic applied to a transaction.
 */
export interface HeuristicResult {
    /** Whether the heuristic was detected */
    detected: boolean;
    /** The confidence level of the detection */
    confidence?: Confidence;
    /** The specific method or variant of the heuristic used */
    method?: string;
    /** The index of the output likely being the change, if applicable */
    likely_change_index?: number;
}


/**
 * Per-transaction chain analysis result including heuristic detections.
 */
export interface AnalyzedTransaction {
    /** The transaction ID */
    txid: string;
    /** Results of various heuristics indexed by name */
    heuristics: Record<string, HeuristicResult>;
    /** The final classification of the transaction */
    classification: TransactionClassification;
}


/**
 * Fee rate statistics for a set of transactions.
 */
export interface FeeRateStats {
    /** Minimum fee rate in sat/vB */
    min_sat_vb: number;
    /** Maximum fee rate in sat/vB */
    max_sat_vb: number;
    /** Median fee rate in sat/vB */
    median_sat_vb: number;
    /** Arithmetic mean fee rate in sat/vB */
    mean_sat_vb: number;
}

/**
 * Summary statistics for a block or file-level analysis.
 */
export interface AnalysisSummary {
    /** Total number of transactions processed */
    total_transactions_analyzed: number;
    /** List of heuristics applied during analysis */
    heuristics_applied: string[];
    /** Number of transactions flagged by at least one heuristic */
    flagged_transactions: number;
    /** Distribution of script types encountered */
    script_type_distribution: Record<string, number>;
    /** Aggregated fee rate statistics */
    fee_rate_stats: FeeRateStats;
}

/**
 * Per-block chain analysis result.
 */
export interface BlockAnalysisResult {
    /** The hash of the block */
    block_hash: string;
    /** The height of the block */
    block_height: number;
    /** The number of transactions in the block */
    tx_count: number;
    /** Summary statistics for this specific block */
    analysis_summary: AnalysisSummary;
    /** Detailed analysis for each transaction in the block */
    transactions: AnalyzedTransaction[];
}


/**
 * File-level chain analysis result wrapping multiple blocks.
 */
export interface FileAnalysisResult {
    /** Whether the analysis was successful */
    ok: true;
    /** The mode of analysis */
    mode: "chain_analysis";
    /** The path or name of the file analyzed */
    file: string;
    /** The number of blocks processed in the file */
    block_count: number;
    /** Aggregated summary statistics for the entire file */
    analysis_summary: AnalysisSummary;
    /** List of per-block analysis results */
    blocks: BlockAnalysisResult[];
}
