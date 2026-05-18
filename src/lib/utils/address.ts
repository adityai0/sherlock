import { address, networks } from "bitcoinjs-lib";
import { Network } from "../types";

/**
 * Derives a Bitcoin address from a scriptPubKey.
 * Only supports standard script types (P2PKH, P2SH, P2WPKH, P2WSH, P2TR).
 *
 * @param scriptPubKey - The scriptPubKey as a Uint8Array.
 * @param networkType - The network ('mainnet', 'testnet', 'regtest').
 * @returns The address string, or null if the script is not recognized or invalid.
 */
export function deriveAddress(scriptPubKey: Uint8Array, networkType: Network): string | null {
    try {
        const network =
            networkType === "mainnet"
                ? networks.bitcoin
                : networkType === "testnet"
                  ? networks.testnet
                  : networks.regtest; // regtest uses testnet params usually

        // Convert Uint8Array to Buffer for bitcoinjs-lib
        const buffer = Buffer.from(scriptPubKey);

        return address.fromOutputScript(buffer, network);
    } catch {
        // If address cannot be derived (e.g. OP_RETURN, bare multisig, non-standard), return null
        return null;
    }
}
