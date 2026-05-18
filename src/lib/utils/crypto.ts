import { createHash } from "node:crypto";

/**
 * Computes the SHA256 hash of a buffer.
 *
 * @param buffer - The input buffer.
 * @returns The SHA256 hash as a Uint8Array.
 */
export function sha256(buffer: Uint8Array): Uint8Array {
    const hash = createHash("sha256");
    hash.update(buffer);
    return new Uint8Array(hash.digest());
}

/**
 * Computes the double SHA256 hash (hash256) of a buffer.
 * Used for Bitcoin transaction IDs and block hashes.
 *
 * @param buffer - The input buffer.
 * @returns The double SHA256 hash as a Uint8Array.
 */
export function hash256(buffer: Uint8Array): Uint8Array {
    return sha256(sha256(buffer));
}

/**
 * Computes the RIPEMD160 hash of a buffer.
 * Used for Bitcoin addresses (HASH160 = RIPEMD160(SHA256(data))).
 *
 * @param buffer - The input buffer.
 * @returns The RIPEMD160 hash as a Uint8Array.
 */
export function ripemd160(buffer: Uint8Array): Uint8Array {
    const hash = createHash("ripemd160");
    hash.update(buffer);
    return new Uint8Array(hash.digest());
}

/**
 * Computes the HASH160 (RIPEMD160(SHA256(data))) of a buffer.
 * Used for P2PKH and P2SH addresses.
 *
 * @param buffer - The input buffer.
 * @returns The HASH160 hash as a Uint8Array.
 */
export function hash160(buffer: Uint8Array): Uint8Array {
    return ripemd160(sha256(buffer));
}
