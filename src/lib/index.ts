// Parser
export { BytesReader } from "./parser/reader";
export { BytesWriter } from "./parser/writer";
export { parseBlock, xorDecode, computeMerkleRoot } from "./parser/block";
export { parseTransaction, enrichTransaction } from "./parser/transaction";
export { decompressAmount, decompressScript } from "./parser/undo";
export { serializeLegacy, serializeSegWit } from "./parser/serializer";

// Script
export { classifyScript, extractOpReturnData, detectInputSpendType } from "./script/classifier";
export { Opcode, OPCODE_NAMES } from "./script/opcodes";
export { parseScript } from "./script/parser";

// Utils
export { bytesToHex, hexToBytes, reverseHex, areBytesEqual, concatBytes } from "./utils/bytes";
export { sha256, hash256, ripemd160, hash160 } from "./utils/crypto";
export { deriveAddress } from "./utils/address";

// Analysis — Heuristics
export { detectCIOH } from "./analysis/heuristics/cioh";
export { detectChange } from "./analysis/heuristics/changeDetection";
export { detectCoinjoin } from "./analysis/heuristics/coinjoin";
export { detectConsolidation } from "./analysis/heuristics/consolidation";
export { detectRoundNumber } from "./analysis/heuristics/roundNumber";

// Analysis — Engine
export { analyzeBlock, analyzeFile, type AnalysisOptions } from "./analysis/analyzer";
export { classifyTransaction } from "./analysis/classifier";

export {
    computeFeeRateStats,
    computeScriptTypeDistribution,
    countFlaggedTransactions,
    extractFeeRates,
    buildAnalysisSummary,
    FeeRateAggregator,
} from "./analysis/stats";

// Types
export type {
    HexString,
    Network,
    ScriptType,
    LocktimeType,
    RelativeTimelock,
    SegwitSavings,
    Prevout,
    TransactionInput,
    TransactionOutput,
    TransactionWarning,
    TransactionAnalysis,
    BlockHeader,
    CoinbaseDetails,
    BlockStats,
    BlockAnalysis,
    AnalysisError,
    Confidence,
    TransactionClassification,
    HeuristicResult,
    AnalyzedTransaction,
    FeeRateStats,
    AnalysisSummary,
    BlockAnalysisResult,
    FileAnalysisResult,
} from "./types";
