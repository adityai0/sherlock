import { hexToBytes } from "../utils/bytes";

/**
 * A class for writing data to a dynamic Uint8Array buffer.
 * Essential for constructing Bitcoin transactions and blocks.
 */
export class BytesWriter {
    private chunks: Uint8Array[] = [];
    private totalLength = 0;

    /**
     * Writes a single byte as a number.
     *
     * @param value - The byte value (0-255).
     */
    writeUInt8(value: number): void {
        this.chunks.push(new Uint8Array([value]));
        this.totalLength += 1;
    }

    /**
     * Writes a 16-bit unsigned integer (little-endian).
     *
     * @param value - The 16-bit integer value.
     */
    writeUInt16LE(value: number): void {
        const buffer = new Uint8Array(2);
        buffer[0] = value & 0xff;
        buffer[1] = (value >> 8) & 0xff;
        this.chunks.push(buffer);
        this.totalLength += 2;
    }

    /**
     * Writes a 32-bit unsigned integer (little-endian).
     *
     * @param value - The 32-bit integer value.
     */
    writeUInt32LE(value: number): void {
        const buffer = new Uint8Array(4);
        // Use DataView or manual shift.
        const view = new DataView(buffer.buffer);
        view.setUint32(0, value, true); // true for little-endian
        this.chunks.push(buffer);
        this.totalLength += 4;
    }

    /**
     * Writes a 64-bit unsigned integer (little-endian).
     * Accept number or bigint.
     *
     * @param value - The 64-bit integer value.
     */
    writeUInt64LE(value: number | bigint): void {
        const buffer = new Uint8Array(8);
        const view = new DataView(buffer.buffer);
        view.setBigUint64(0, BigInt(value), true);
        this.chunks.push(buffer);
        this.totalLength += 8;
    }

    /**
     * Writes a Bitcoin variable-length integer (VarInt).
     *
     * @param value - The integer value.
     */
    writeVarInt(value: number): void {
        if (value < 0xfd) {
            this.writeUInt8(value);
        } else if (value <= 0xffff) {
            this.writeUInt8(0xfd);
            this.writeUInt16LE(value);
        } else if (value <= 0xffffffff) {
            this.writeUInt8(0xfe);
            this.writeUInt32LE(value);
        } else {
            this.writeUInt8(0xff);
            this.writeUInt64LE(BigInt(value));
        }
    }

    /**
     * Writes raw bytes.
     *
     * @param bytes - The bytes to write.
     */
    writeBytes(bytes: Uint8Array): void {
        this.chunks.push(bytes);
        this.totalLength += bytes.length;
    }

    /**
     * Writes raw bytes from a hex string.
     *
     * @param hex - The hex string.
     */
    writeHex(hex: string): void {
        this.writeBytes(hexToBytes(hex));
    }

    /**
     * Returns the constructed buffer.
     *
     * @returns The Uint8Array buffer.
     */
    toBuffer(): Uint8Array {
        const result = new Uint8Array(this.totalLength);
        let offset = 0;
        for (const chunk of this.chunks) {
            result.set(chunk, offset);
            offset += chunk.length;
        }
        return result;
    }
}
