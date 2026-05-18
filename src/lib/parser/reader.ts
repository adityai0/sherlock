import { bytesToHex } from "../utils/bytes";

/**
 * A class for reading data from a Uint8Array buffer.
 * Essential for parsing Bitcoin transactions and blocks.
 */
export class BytesReader {
    private buffer: Uint8Array;
    private offset: number;
    private view: DataView;

    /**
     * Creates a new BytesReader instance.
     *
     * @param buffer - The buffer to read from.
     */
    constructor(buffer: Uint8Array) {
        this.buffer = buffer;
        this.offset = 0;
        this.view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
    }

    /**
     * Returns the underlying buffer (for zero-copy slice access).
     */
    getBuffer(): Uint8Array {
        return this.buffer;
    }

    /**
     * Reads a single byte as a number.
     *
     * @returns The byte value (0-255).
     * @throws If the end of the buffer is reached.
     */
    readUInt8(): number {
        if (this.offset >= this.buffer.length) {
            throw new Error("Buffer overflow: Cannot read UInt8");
        }
        return this.buffer[this.offset++];
    }

    /**
     * Reads a 16-bit unsigned integer (little-endian).
     *
     * @returns The 16-bit integer value.
     * @throws If the buffer is too short.
     */
    readUInt16LE(): number {
        if (this.offset + 2 > this.buffer.length) {
            throw new Error("Buffer overflow: Cannot read UInt16LE");
        }
        const val = this.buffer[this.offset] | (this.buffer[this.offset + 1] << 8);
        this.offset += 2;
        return val;
    }

    /**
     * Reads a 32-bit unsigned integer (little-endian).
     *
     * @returns The 32-bit integer value.
     * @throws If the buffer is too short.
     */
    readUInt32LE(): number {
        if (this.offset + 4 > this.buffer.length) {
            throw new Error("Buffer overflow: Cannot read UInt32LE");
        }
        // Use DataView or manual shift. Manual shift requires >>> 0 for unsigned.
        const val =
            (this.buffer[this.offset] |
                (this.buffer[this.offset + 1] << 8) |
                (this.buffer[this.offset + 2] << 16) |
                (this.buffer[this.offset + 3] << 24)) >>>
            0;
        this.offset += 4;
        return val;
    }

    /**
     * Reads a 64-bit unsigned integer (little-endian).
     * Since JS numbers are doubles (safe integer limit 2^53), this returns a BigInt.
     *
     * @returns The 64-bit integer value as a BigInt.
     * @throws If the buffer is too short.
     */
    readUInt64LE(): bigint {
        if (this.offset + 8 > this.buffer.length) {
            throw new Error("Buffer overflow: Cannot read UInt64LE");
        }
        const val = this.view.getBigUint64(this.offset, true); // true for little-endian
        this.offset += 8;
        return val;
    }

    /**
     * Reads a Bitcoin variable-length integer (VarInt).
     *
     * @returns The integer value.
     * @throws If the buffer is too short or the VarInt is invalid.
     */
    readVarInt(): number {
        const first = this.readUInt8();
        if (first < 0xfd) {
            return first;
        } else if (first === 0xfd) {
            return this.readUInt16LE();
        } else if (first === 0xfe) {
            return this.readUInt32LE();
        } else {
            // 0xff: 64-bit integer.
            const val = this.readUInt64LE();
            if (val > BigInt(Number.MAX_SAFE_INTEGER)) {
                throw new Error("VarInt exceeds MAX_SAFE_INTEGER");
            }
            return Number(val);
        }
    }

    /**
     * Reads a Bitcoin CVarInt (used in undo data and block files).
     * This is a Base-128 encoding where the high bit indicates more bytes.
     *
     * @returns The integer value.
     */
    readCVarInt(): number {
        let n = 0n;
        while (true) {
            const chData = BigInt(this.readUInt8());
            n = n * 128n + (chData & 0x7fn);
            if (chData & 0x80n) {
                n++;
            } else {
                return Number(n);
            }
        }
    }

    /**
     * Reads a specific number of bytes.
     * Uses subarray() instead of slice() for zero-copy efficiency.
     *
     * @param length - The number of bytes to read.
     * @returns The bytes as a Uint8Array.
     * @throws If the buffer is too short.
     */
    readBytes(length: number): Uint8Array {
        if (this.offset + length > this.buffer.length) {
            throw new Error(`Buffer overflow: Cannot read ${length} bytes`);
        }
        const bytes = this.buffer.subarray(this.offset, this.offset + length);
        this.offset += length;
        return bytes;
    }

    /**
     * Reads a specific number of bytes and returns them as a hex string.
     *
     * @param length - The number of bytes to read.
     * @returns The hex string.
     */
    readHex(length: number): string {
        const bytes = this.readBytes(length);
        return bytesToHex(bytes);
    }

    /**
     * Sets the current offset to a specific position.
     *
     * @param offset - The new offset.
     * @throws If the offset is out of bounds.
     */
    seek(offset: number): void {
        if (offset < 0 || offset > this.buffer.length) {
            throw new Error(`Invalid seek offset: ${offset}`);
        }
        this.offset = offset;
    }

    /**
     * Checks if there are more bytes to read.
     *
     * @returns True if the current offset is less than the buffer length.
     */
    hasMore(): boolean {
        return this.offset < this.buffer.length;
    }

    /**
     * Gets the number of bytes remaining in the buffer.
     *
     * @returns The number of remaining bytes.
     */
    getRemaining(): number {
        return Math.max(0, this.buffer.length - this.offset);
    }

    /**
     * Gets the current offset.
     *
     * @returns The current offset in bytes.
     */
    getOffset(): number {
        return this.offset;
    }
}
