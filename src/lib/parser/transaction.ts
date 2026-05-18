import { BytesReader } from "./reader";
import { parseScript } from "../script/parser";
import { classifyScript, extractOpReturnData, detectInputSpendType } from "../script/classifier";
import { deriveAddress } from "../utils/address";
import { hash256 } from "../utils/crypto";
import { TransactionAnalysis, TransactionInput, TransactionOutput, Prevout, Network } from "../types";
import { bytesToHex, hexToBytes } from "../utils/bytes";


/**
 * Options for parsing transactions to improve performance for non-display blocks.
 */
export interface ParseOptions {
    /** Whether to include hex representations of scripts and markers */
    includeHex?: boolean;
    /** The network to use for address derivation */
    network?: Network;
}

/**
 * Parses a raw Bitcoin transaction.
 * Calculates identifiers (txid/wtxid) and size metrics (weight/vbytes).
 */
export function parseTransaction(
    input: Uint8Array | BytesReader,
    options: ParseOptions = { includeHex: false, network: "mainnet" },
): TransactionAnalysis & { txidLE: Uint8Array } {
    const reader = input instanceof BytesReader ? input : new BytesReader(input);
    const startOffset = reader.getOffset();
    const network = options.network || "mainnet";

    // 1. Version
    const version = reader.readUInt32LE();

    // 2. SegWit Marker/Flag detection
    const markerPos = reader.getOffset();
    let isSegwit = false;
    const marker = reader.readUInt8();
    if (marker === 0x00) {
        const flag = reader.readUInt8();
        if (flag === 0x01) {
            isSegwit = true;
        } else {
            reader.seek(markerPos);
        }
    } else {
        reader.seek(markerPos);
    }

    const payloadStart = reader.getOffset();

    // 3. Inputs
    const inputCount = reader.readVarInt();
    const inputs: TransactionInput[] = [];

    for (let i = 0; i < inputCount; i++) {
        const txidBytes = reader.readBytes(32);
        const vout = reader.readUInt32LE();
        const scriptSigLen = reader.readVarInt();
        const scriptSigBytes = reader.readBytes(scriptSigLen);
        const sequence = reader.readUInt32LE();
        
        // BIP68 Compliance: Relative Timelock Interpretation
        const isBIP68 = (version >= 2) && ((sequence & (1 << 31)) === 0);
        const relative_timelock = {
            enabled: isBIP68,
            type: isBIP68 ? ((sequence & (1 << 22)) ? "time" : "blocks") : undefined as any,
            value: isBIP68 ? (sequence & 0xffff) : undefined as any
        };

        inputs.push({
            txid: bytesToHex(txidBytes.slice().reverse()), // Always needed for linking
            vout,
            sequence,
            script_sig_hex: options.includeHex ? bytesToHex(scriptSigBytes) : "",
            script_asm: "",
            witness: [],
            script_type: "unknown",
            address: null,
            prevout: { value_sats: 0, script_pubkey_hex: "" },
            relative_timelock
        });
    }

    // 4. Outputs
    const outputCount = reader.readVarInt();
    const outputs: TransactionOutput[] = [];

    for (let i = 0; i < outputCount; i++) {
        const valueSats = Number(reader.readUInt64LE());
        const scriptPubkeyLen = reader.readVarInt();
        const scriptPubkeyBytes = reader.readBytes(scriptPubkeyLen);

        // Essential for stats and heuristics (still fast)
        const scriptType = classifyScript(scriptPubkeyBytes);

        outputs.push({
            n: i,
            value_sats: Number(valueSats),
            script_pubkey_hex: options.includeHex ? bytesToHex(scriptPubkeyBytes) : "",
            script_pubkey: scriptPubkeyBytes, // Always included for linking
            script_asm: "",
            script_type: classifyScript(scriptPubkeyBytes),
            address: null, // DEFERRED
        });
    }

    const payloadEnd = reader.getOffset();

    // 5. Witness
    if (isSegwit) {
        for (const input of inputs) {
            const witnessCount = reader.readVarInt();
            for (let i = 0; i < witnessCount; i++) {
                const itemLen = reader.readVarInt();
                const itemBytes = reader.readBytes(itemLen);
                if (options.includeHex) {
                    input.witness.push(bytesToHex(itemBytes));
                }
            }
        }
    }

    // 6. Locktime
    const locktimeOffset = reader.getOffset();
    const locktime = reader.readUInt32LE();
    const endOffset = reader.getOffset();

    // PERFORMANCE: Zero-Serialization TXID
    const rawBuffer = Buffer.from(reader.getBuffer());
    let txidLE: Uint8Array;
    let wtxid: string | null = null;

    if (!isSegwit) {
        txidLE = hash256(rawBuffer.subarray(startOffset, endOffset));
    } else {
        // SegWit TXID = hash256(version[4] + inputs+outputs + locktime[4])
        const v4 = rawBuffer.subarray(startOffset, startOffset + 4);
        const l4 = rawBuffer.subarray(locktimeOffset, locktimeOffset + 4);

        txidLE = hash256(Buffer.concat([v4, rawBuffer.subarray(payloadStart, payloadEnd), l4]));

        if (options.includeHex) {
            wtxid = bytesToHex(hash256(rawBuffer.subarray(startOffset, endOffset)).reverse());
        }
    }

    const txid = bytesToHex(txidLE.slice().reverse());

    // Fast Weight Math
    const totalSize = endOffset - startOffset;
    let weight: number;
    let baseSize: number;

    if (!isSegwit) {
        baseSize = totalSize;
        weight = totalSize * 4;
    } else {
        baseSize = 4 + (payloadEnd - payloadStart) + 4;
        weight = baseSize * 3 + totalSize;
    }

    const result: TransactionAnalysis & { txidLE: Uint8Array } = {
        ok: true,
        network,
        segwit: isSegwit,
        txid,
        txidLE, // Internal use
        wtxid,
        version,
        locktime,
        size_bytes: totalSize,
        weight,
        vbytes: Math.ceil(weight / 4),
        total_input_sats: 0,
        total_output_sats: outputs.reduce((sum, out) => sum + out.value_sats, 0),
        fee_sats: 0,
        fee_rate_sat_vb: 0,
        rbf_signaling: inputs.some((i) => i.sequence < 0xffffffff - 1),
        locktime_type: locktime === 0 ? "none" : locktime < 500000000 ? "block_height" : "unix_timestamp",
        locktime_value: locktime,
        segwit_savings: null,
        vin: inputs,
        vout: outputs,
        warnings: [],
    };

    if (isSegwit) {
        const weightIfLegacy = baseSize * 4;
        const savingsPct = ((weightIfLegacy - weight) / weightIfLegacy) * 100;
        result.segwit_savings = {
            witness_bytes: totalSize - baseSize,
            non_witness_bytes: baseSize,
            total_bytes: totalSize,
            weight_actual: weight,
            weight_if_legacy: weightIfLegacy,
            savings_pct: Number(savingsPct.toFixed(2)),
        };
    }

    return result;
}

/**
 * Enriches a parsed transaction with prevout data to calculate fees and classify inputs.
 *
 * @param tx - The parsed transaction.
 * @param prevouts - The list of prevouts.
 * @returns The enriched transaction.
 */
export function enrichTransaction(tx: TransactionAnalysis, prevouts: Prevout[]): TransactionAnalysis {
    let totalInputSats = 0;

    const prevoutMap = new Map<string, Prevout>();
    for (const p of prevouts as any[]) {
        const id = p.txid || p.id;
        if (id !== undefined && p.vout !== undefined) {
            prevoutMap.set(`${id}:${p.vout}`, p);
        }
    }

    for (const input of tx.vin) {
        const match = prevoutMap.get(`${input.txid}:${input.vout}`);
        if (match) {
            input.prevout = {
                value_sats: match.value_sats !== undefined ? match.value_sats : (match as any).value,
                script_pubkey_hex: match.script_pubkey_hex || (match as any).scriptPubKey,
            };
            totalInputSats += input.prevout.value_sats;

            input.script_type = detectInputSpendType(
                hexToBytes(input.prevout.script_pubkey_hex),
                hexToBytes(input.script_sig_hex),
                input.witness.map((hex) => hexToBytes(hex)),
            );

            input.address = deriveAddress(hexToBytes(input.prevout.script_pubkey_hex), tx.network);

            if ((input.script_type === "p2wsh" || input.script_type === "p2sh-p2wsh") && input.witness.length > 0) {
                const witnessScriptHex = input.witness[input.witness.length - 1];
                input.witness_script_asm = parseScript(hexToBytes(witnessScriptHex));
            }
        }
    }

    tx.total_input_sats = totalInputSats;
    tx.fee_sats = totalInputSats - tx.total_output_sats;
    if (tx.vbytes > 0) {
        tx.fee_rate_sat_vb = Number((tx.fee_sats / tx.vbytes).toFixed(2));
    }

    if (tx.fee_sats > 1000000 || tx.fee_rate_sat_vb > 200) {
        if (!tx.warnings.some((w) => w.code === "HIGH_FEE")) {
            tx.warnings.push({ code: "HIGH_FEE", message: "Transaction fee or fee rate is unusually high." });
        }
    }

    return tx;
}
