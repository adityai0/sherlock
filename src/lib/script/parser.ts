import { BytesReader } from "../parser/reader";
import { bytesToHex } from "../utils/bytes";
import { Opcode, OPCODE_NAMES } from "./opcodes";

/**
 * Parses a Bitcoin script buffer and returns its assembly representation.
 *
 * @param scriptBuffer - The script as a Uint8Array.
 * @returns The assembly string (e.g., "OP_DUP OP_HASH160 ...").
 */
export function parseScript(scriptBuffer: Uint8Array): string {
    if (scriptBuffer.length === 0) return "";

    const reader = new BytesReader(scriptBuffer);
    const parts: string[] = [];

    try {
        while (reader.hasMore()) {
            const opcode = reader.readUInt8();

            if (opcode >= 0x01 && opcode <= 0x4b) {
                // Direct push (1-75 bytes)
                // The opcode itself is the length
                const length = opcode;
                const data = reader.readBytes(length);
                parts.push(`OP_PUSHBYTES_${length} ${bytesToHex(data)}`);
            } else if (opcode === Opcode.OP_PUSHDATA1) {
                // 1-byte length
                const length = reader.readUInt8();
                const data = reader.readBytes(length);
                parts.push(`OP_PUSHDATA1 ${bytesToHex(data)}`);
            } else if (opcode === Opcode.OP_PUSHDATA2) {
                // 2-byte length
                const length = reader.readUInt16LE();
                const data = reader.readBytes(length);
                parts.push(`OP_PUSHDATA2 ${bytesToHex(data)}`);
            } else if (opcode === Opcode.OP_PUSHDATA4) {
                // 4-byte length
                const length = reader.readUInt32LE();
                const data = reader.readBytes(length);
                parts.push(`OP_PUSHDATA4 ${bytesToHex(data)}`);
            } else {
                // Normal opcode
                const name = OPCODE_NAMES[opcode] || `OP_UNKNOWN_${opcode.toString(16).toUpperCase().padStart(2, "0")}`;
                parts.push(name);
            }
        }
    } catch {
        parts.push("[INVALID_SCRIPT_TRUNCATED]");
    }

    return parts.join(" ");
}
