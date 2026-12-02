import { lamports, publicKey, type RpcAccount } from "@metaplex-foundation/umi";
import { deserializeRecord, SOLANA_RECORD_SERVICE_PROGRAM_ID } from "srs-lib";
import { SolanaGuardError } from "./errors.js";

/**
 * Read-only decoding of Solana Record Service (srs-lib) record accounts.
 * srs-lib is the Solana Foundation's Record Service client; it is NOT the SNS
 * SDK. Only decoding is exposed: creating, updating, transferring, freezing,
 * or deleting records needs a signer and is out of scope for this service.
 */

export interface RawRecordAccount {
  address: string;
  owner: string;
  data: Uint8Array;
  lamports: bigint;
  executable: boolean;
}

export interface DecodedRecord {
  address: string;
  recordClass: string;
  owner: string;
  frozen: boolean;
  expiry: bigint;
  name: string;
  data: string;
}

export function decodeSrsRecord(raw: RawRecordAccount): DecodedRecord {
  if (raw.owner !== SOLANA_RECORD_SERVICE_PROGRAM_ID) {
    throw new SolanaGuardError("invalid_input", "The account is not owned by the Solana Record Service program.");
  }
  if (raw.executable) throw new SolanaGuardError("invalid_input", "Record accounts are never executable.");
  const account: RpcAccount = {
    publicKey: publicKey(raw.address),
    owner: publicKey(raw.owner),
    executable: false,
    lamports: lamports(raw.lamports),
    data: raw.data
  };
  let record;
  try {
    record = deserializeRecord(account);
  } catch {
    throw new SolanaGuardError("invalid_input", "The account data is not a valid Solana Record Service record.");
  }
  return {
    address: raw.address,
    recordClass: record.class.toString(),
    owner: record.owner.toString(),
    frozen: record.isFrozen,
    expiry: record.expiry,
    name: record.name,
    data: record.data
  };
}
