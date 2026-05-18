import { BytesReader } from "./reader";
import { BytesWriter } from "./writer";
import { Opcode } from "../script/opcodes";
import { bytesToHex, hexToBytes } from "../utils/bytes";

/**
 * Decompresses a transaction amount from Bitcoin Core's custom format.
 *
 * This implementation follows the logic used in Bitcoin Core's `DecompressAmount`.
 *
 * @param x - The compressed amount integer.
 * @returns The decompressed amount in satoshis.
 */
export function decompressAmount(x: number): number {
    if (x === 0) return 0;
    x--;
    let e = x % 10;
    x = Math.floor(x / 10);
    let n = 0;

    if (e < 9) {
        let d = (x % 9) + 1;
        x = Math.floor(x / 9);
        n = x * 10 + d;
    } else {
        n = x + 1;
    }

    while (e > 0) {
        n *= 10;
        e--;
    }
    return n;
}

const SECP256K1_P = BigInt("0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEFFFFFC2F");

/**
 * Modular exponentiation: (base ^ exp) % mod.
 *
 * @param base - The base value.
 * @param exp - The exponent.
 * @param mod - The modulus.
 * @returns Calculation result.
 */
function modPow(base: bigint, exp: bigint, mod: bigint): bigint {
    let result = 1n;
    base = base % mod;
    while (exp > 0n) {
        if (exp % 2n === 1n) result = (result * base) % mod;
        base = (base * base) % mod;
        exp /= 2n;
    }
    return result;
}

/**
 * Recovers the Y coordinate from X for secp256k1 curve.
 * y^2 = x^3 + 7.
 *
 * @param x - The X coordinate.
 * @param isOdd - Whether the Y coordinate is odd.
 * @returns The recovered Y coordinate.
 */
function recoverY(x: bigint, isOdd: boolean): bigint {
    // y^2 = x^3 + 7
    const x3 = (x * x * x) % SECP256K1_P;
    const alpha = (x3 + 7n) % SECP256K1_P;

    // y = alpha ^ ((p+1)/4) mod p
    const exponent = (SECP256K1_P + 1n) / 4n;
    let beta = modPow(alpha, exponent, SECP256K1_P);

    if ((beta % 2n === 0n) !== !isOdd) {
        // parity mismatch
        beta = SECP256K1_P - beta;
    }
    return beta;
}

/**
 * Decompresses a script from Bitcoin Core's Undo format.
 *
 * @param reader - The reader positioned at the start of the compressed script (size varint).
 * @returns The decompressed script as a Uint8Array.
 */
export function decompressScript(reader: BytesReader): Uint8Array {
    const size = reader.readCVarInt();

    if (size < 6) {
        switch (size) {
            case 0x00: {
                // P2PKH
                const hash = reader.readBytes(20);
                const script = new Uint8Array(25);
                script[0] = Opcode.OP_DUP;
                script[1] = Opcode.OP_HASH160;
                script[2] = 0x14; // Push 20
                script.set(hash, 3);
                script[23] = Opcode.OP_EQUALVERIFY;
                script[24] = Opcode.OP_CHECKSIG;
                return script;
            }
            case 0x01: {
                // P2SH
                const hash = reader.readBytes(20);
                const script = new Uint8Array(23);
                script[0] = Opcode.OP_HASH160;
                script[1] = 0x14; // Push 20
                script.set(hash, 2);
                script[22] = Opcode.OP_EQUAL;
                return script;
            }
            case 0x02:
            case 0x03: {
                // Compressed P2PK
                const xBytes = reader.readBytes(32);
                // 33 bytes: <0x21> <0x02/0x03> <32-byte X>
                const script = new Uint8Array(35);
                script[0] = 33; // Push 33
                script[1] = size; // 0x02 or 0x03
                script.set(xBytes, 2);
                script[34] = Opcode.OP_CHECKSIG;
                return script;
            }
            case 0x04:
            case 0x05: {
                // Uncompressed P2PK (Recalculate Y)
                const xBytes = reader.readBytes(32);
                const x = BigInt(`0x${bytesToHex(xBytes)}`);

                // 0x04 -> requires even Y (false isOdd), 0x05 -> requires odd Y (true isOdd)
                // Wait, Is 0x04 even?
                // Core: case 0x04: pubkey[0] = 0x04; ... decompressed_y(0) -> 0 means even?
                // Compressor uses (nSize & 1) -> 0x04 & 1 = 0 (even), 0x05 & 1 = 1 (odd).
                const isOdd = size % 2 !== 0;
                const y = recoverY(x, isOdd);

                let yHex = y.toString(16);
                if (yHex.length % 2 !== 0) yHex = "0" + yHex;
                yHex = yHex.padStart(64, "0");
                const yBytes = hexToBytes(yHex);

                // 65 bytes: <0x41> <0x04> <X> <Y>
                const script = new Uint8Array(67);
                script[0] = 65; // Push 65
                script[1] = 0x04;
                script.set(xBytes, 2);
                script.set(yBytes, 34);
                script[66] = Opcode.OP_CHECKSIG;
                return script;
            }
        }
    }

    // Size >= 6: Raw script
    const length = size - 6;
    if (length > 1024 * 1024) {
        throw new Error(`Decompressed script too large: ${length} bytes`);
    }
    return reader.readBytes(length);
}
