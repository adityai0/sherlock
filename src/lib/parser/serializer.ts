import { BytesWriter } from "./writer";
import { TransactionAnalysis } from "../types";
import { hexToBytes } from "../utils/bytes";

/**
 * Serializes a transaction in Legacy format (no witness data).
 * Used for TXID calculation and non-witness size calculation.
 *
 * @param tx - The transaction analysis object.
 * @returns The serialized transaction as a Uint8Array.
 */
export function serializeLegacy(tx: TransactionAnalysis): Uint8Array {
    const writer = new BytesWriter();

    writer.writeUInt32LE(tx.version);
    writer.writeVarInt(tx.vin.length);

    for (const input of tx.vin) {
        writer.writeBytes(hexToBytes(input.txid).reverse()); // Internal endianness is reversed
        writer.writeUInt32LE(input.vout);

        const scriptSig = hexToBytes(input.script_sig_hex);
        writer.writeVarInt(scriptSig.length);
        writer.writeBytes(scriptSig);

        writer.writeUInt32LE(input.sequence);
    }

    writer.writeVarInt(tx.vout.length);

    for (const output of tx.vout) {
        writer.writeUInt64LE(BigInt(output.value_sats));
        const scriptPubkey = hexToBytes(output.script_pubkey_hex);
        writer.writeVarInt(scriptPubkey.length);
        writer.writeBytes(scriptPubkey);
    }

    writer.writeUInt32LE(tx.locktime);

    return writer.toBuffer();
}

/**
 * Serializes a transaction in SegWit format (includes witness data).
 * Used for WTXID calculation and full size/weight calculation.
 *
 * @param tx - The transaction analysis object.
 * @returns The serialized transaction as a Uint8Array.
 */
export function serializeSegWit(tx: TransactionAnalysis): Uint8Array {
    const writer = new BytesWriter();

    writer.writeUInt32LE(tx.version);

    if (tx.segwit) {
        writer.writeUInt8(0x00); // Marker
        writer.writeUInt8(0x01); // Flag
    }

    writer.writeVarInt(tx.vin.length);

    for (const input of tx.vin) {
        writer.writeBytes(hexToBytes(input.txid).reverse());
        writer.writeUInt32LE(input.vout);

        const scriptSig = hexToBytes(input.script_sig_hex);
        writer.writeVarInt(scriptSig.length);
        writer.writeBytes(scriptSig);

        writer.writeUInt32LE(input.sequence);
    }

    writer.writeVarInt(tx.vout.length);

    for (const output of tx.vout) {
        writer.writeUInt64LE(BigInt(output.value_sats));
        const scriptPubkey = hexToBytes(output.script_pubkey_hex);
        writer.writeVarInt(scriptPubkey.length);
        writer.writeBytes(scriptPubkey);
    }

    if (tx.segwit) {
        for (const input of tx.vin) {
            writer.writeVarInt(input.witness.length);
            for (const itemHex of input.witness) {
                const item = hexToBytes(itemHex);
                writer.writeVarInt(item.length);
                writer.writeBytes(item);
            }
        }
    }

    writer.writeUInt32LE(tx.locktime);

    return writer.toBuffer();
}
