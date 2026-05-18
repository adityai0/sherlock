import { BytesReader } from "../parser/reader";
import { Opcode } from "./opcodes";
import { ScriptType } from "../types";

/**
 * Classifies a Bitcoin output script.
 *
 * @param script - The script as a Uint8Array.
 * @returns The detected ScriptType.
 */
export function classifyScript(script: Uint8Array): ScriptType {
    const len = script.length;
    const reader = new BytesReader(script);

    if (len === 0) return "unknown";

    const firstOp = script[0];

    // OP_RETURN
    if (firstOp === Opcode.OP_RETURN) {
        return "op_return";
    }

    // P2PKH: OP_DUP OP_HASH160 <20 bytes> OP_EQUALVERIFY OP_CHECKSIG
    // Length: 1 + 1 + 1 + 20 + 1 + 1 = 25 bytes
    if (
        len === 25 &&
        script[0] === Opcode.OP_DUP &&
        script[1] === Opcode.OP_HASH160 &&
        script[2] === 0x14 && // OP_PUSHBYTES_20
        script[23] === Opcode.OP_EQUALVERIFY &&
        script[24] === Opcode.OP_CHECKSIG
    ) {
        return "p2pkh";
    }

    // P2SH: OP_HASH160 <20 bytes> OP_EQUAL
    // Length: 1 + 1 + 20 + 1 = 23 bytes
    if (
        len === 23 &&
        script[0] === Opcode.OP_HASH160 &&
        script[1] === 0x14 && // OP_PUSHBYTES_20
        script[22] === Opcode.OP_EQUAL
    ) {
        return "p2sh";
    }

    // SegWit v0 P2WPKH: OP_0 <20 bytes>
    // Length: 1 + 1 + 20 = 22 bytes
    if (len === 22 && script[0] === Opcode.OP_0 && script[1] === 0x14) {
        // OP_PUSHBYTES_20
        return "p2wpkh";
    }

    // SegWit v0 P2WSH: OP_0 <32 bytes>
    // Length: 1 + 1 + 32 = 34 bytes
    if (len === 34 && script[0] === Opcode.OP_0 && script[1] === 0x20) {
        // OP_PUSHBYTES_32
        return "p2wsh";
    }

    // Taproot (SegWit v1) P2TR: OP_1 <32 bytes>
    // Length: 1 + 1 + 32 = 34 bytes
    if (len === 34 && script[0] === Opcode.OP_1 && script[1] === 0x20) {
        // OP_PUSHBYTES_32
        return "p2tr";
    }

    // TODO: Add support for future SegWit versions (OP_2..OP_16)

    return "unknown";
}

/**
 * Extracts data from OP_RETURN script.
 *
 * @param script - The script as a Uint8Array.
 * @returns The hex string of concatenated data pushes, or undefined if not OP_RETURN.
 */
export function extractOpReturnData(script: Uint8Array): string | undefined {
    if (script[0] !== Opcode.OP_RETURN) return undefined;

    // Skip OP_RETURN (1 byte)
    // iterate through pushes
    const reader = new BytesReader(script);
    reader.readUInt8(); // Skip OP_RETURN

    let dataHex = "";

    while (reader.hasMore()) {
        const op = reader.readUInt8();
        if (op >= 0x01 && op <= 0x4b) {
            dataHex += reader.readHex(op);
        } else if (op === Opcode.OP_PUSHDATA1) {
            const len = reader.readUInt8();
            dataHex += reader.readHex(len);
        } else if (op === Opcode.OP_PUSHDATA2) {
            const len = reader.readUInt16LE();
            dataHex += reader.readHex(len);
        } else if (op === Opcode.OP_PUSHDATA4) {
            const len = reader.readUInt32LE();
            dataHex += reader.readHex(len);
        } else {
            // Non-push opcode in OP_RETURN?
            // Spec says: "OP_RETURN payloads may use any valid push opcode... Multiple push operations... are concatenated."
            // If we encounter non-push, just stop or ignore?
            // Usually OP_RETURN is followed by pushes. If there's an OP_NOP, it's weird.
            // We'll just stop.
            break;
        }
    }

    return dataHex;
}
/**
 * Detects the spend type of an input based on prevout script, scriptSig, and witness.
 *
 * @param prevoutScript - The scriptPubKey of the output being spent.
 * @param scriptSig - The scriptSig of the input.
 * @param witness - The witness stack of the input.
 * @returns The detected ScriptType.
 */
export function detectInputSpendType(
    prevoutScript: Uint8Array,
    scriptSig: Uint8Array,
    witness: Uint8Array[],
): ScriptType {
    const prevType = classifyScript(prevoutScript);

    // 1. P2PKH
    if (prevType === "p2pkh") {
        if (scriptSig.length > 0 && witness.length === 0) return "p2pkh";
    }

    // 2. SegWit v0 (P2WPKH / P2WSH)
    if (prevType === "p2wpkh" && witness.length === 2) return "p2wpkh";
    if (prevType === "p2wsh" && witness.length >= 2) return "p2wsh";

    // 3. P2SH
    if (prevType === "p2sh" && scriptSig.length > 0) {
        if (witness.length > 0) {
            // Nested SegWit -> the scriptSig contains exactly the redeemScript pushing the witness program
            // The last push in scriptSig is the redeemScript
            let redeemScript: Uint8Array | undefined;
            const reader = new BytesReader(scriptSig);
            try {
                while (reader.hasMore()) {
                    const op = reader.readUInt8();
                    if (op >= 0x01 && op <= 0x4b) redeemScript = reader.readBytes(op);
                    else if (op === Opcode.OP_PUSHDATA1) redeemScript = reader.readBytes(reader.readUInt8());
                    else if (op === Opcode.OP_PUSHDATA2) redeemScript = reader.readBytes(reader.readUInt16LE());
                    else if (op === Opcode.OP_PUSHDATA4) redeemScript = reader.readBytes(reader.readUInt32LE());
                }
            } catch {
                // ignore
            }

            if (redeemScript) {
                const nestedType = classifyScript(redeemScript);
                if (nestedType === "p2wpkh") return "p2sh-p2wpkh";
                if (nestedType === "p2wsh") return "p2sh-p2wsh";
            }
        }

        // If it's a legacy P2SH without a witness, it is just 'unknown'
        return "unknown";
    }

    // 4. P2TR (Taproot)
    if (prevType === "p2tr" && scriptSig.length === 0) {
        if (witness.length === 1) {
            const len = witness[0].length;
            if (len === 64 || len === 65) return "p2tr_keypath";
        } else if (witness.length >= 2) {
            // Last item is control block
            const ctrl = witness[witness.length - 1];
            if (ctrl.length > 0 && (ctrl[0] === 0xc0 || ctrl[0] === 0xc1)) {
                return "p2tr_scriptpath";
            }
        }
    }

    return "unknown";
}
