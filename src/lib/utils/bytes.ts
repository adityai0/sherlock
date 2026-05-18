/**
 * Converts a hex string to a Uint8Array.
 * Uses Node.js native Buffer for maximum performance.
 */
export function hexToBytes(hex: string): Uint8Array {
    if (hex.length % 2 !== 0) {
        throw new Error("Hex string must have an even length");
    }
    return Buffer.from(hex, "hex");
}

/**
 * Converts a Uint8Array to a hex string.
 * Uses Node.js native Buffer for maximum performance.
 */
export function bytesToHex(bytes: Uint8Array): string {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("hex");
}

/**
 * Reverses a hex string (useful for converting between big-endian and little-endian).
 * Only works on full byte boundaries (2 characters).
 */
export function reverseHex(hex: string): string {
    if (hex.length % 2 !== 0) {
        throw new Error("Hex string must have an even length");
    }
    const buf = Buffer.from(hex, "hex");
    buf.reverse();
    return buf.toString("hex");
}

/**
 * Compares two Uint8Arrays for equality.
 *
 * @param a - The first byte array.
 * @param b - The second byte array.
 * @returns True if the arrays are identical, false otherwise.
 */
export function areBytesEqual(a: Uint8Array, b: Uint8Array): boolean {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
        if (a[i] !== b[i]) return false;
    }
    return true;
}

/**
 * Concatenates multiple Uint8Arrays into one.
 *
 * @param arrays - The arrays to concatenate.
 * @returns The concatenated Uint8Array.
 */
export function concatBytes(...arrays: Uint8Array[]): Uint8Array {
    const totalLength = arrays.reduce((sum, arr) => sum + arr.length, 0);
    const result = new Uint8Array(totalLength);
    let offset = 0;
    for (const arr of arrays) {
        result.set(arr, offset);
        offset += arr.length;
    }
    return result;
}
