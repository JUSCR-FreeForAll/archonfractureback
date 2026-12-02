import { address, createSolanaRpc, type Address } from "@solana/kit";
import type { SolanaIntegrationConfig } from "./config.js";
import { SolanaGuardError } from "./errors.js";

/**
 * Fail-closed Universal Pause guard (read side).
 *
 * Before any guarded off-chain step, the guard reads the configured gate
 * account and refuses unless every check passes: integration enabled,
 * account exists, owned by the trusted program, discriminator matches,
 * a code-reviewed layout decoder is registered, and the gate is not paused.
 * An RPC error never falls back to "allowed".
 *
 * Limits (also documented in docs/solana/integration.md):
 * - An off-chain read followed by a later transaction is NOT atomic. Real
 *   on-chain enforcement requires the protected program to read the gate
 *   account inside the SAME transaction; `assertInstructionBindsGate` only
 *   refuses to sign instructions that omit the gate account.
 * - The Universal Pause program's account layout is not in this repository,
 *   so no decoder is registered and the guard blocks every guarded action
 *   until a reviewed decoder is added to REVIEWED_PAUSE_LAYOUTS.
 * - Pausing and recovery (resume) are on-chain operations with separate
 *   authorities; this service builds neither.
 */

export interface GateAccountSnapshot {
  owner: string;
  data: Uint8Array;
  slot: bigint;
}

export type GateAccountFetcher = (gate: Address) => Promise<GateAccountSnapshot | null>;

export interface DecodedPauseState {
  paused: boolean;
  epoch: bigint;
}

export type PauseLayoutDecoder = (data: Uint8Array) => DecodedPauseState;

/**
 * Code-reviewed account decoders, keyed by UNIVERSAL_PAUSE_LAYOUT_VERSION.
 * Intentionally empty: add an entry only from the reviewed program IDL.
 */
export const REVIEWED_PAUSE_LAYOUTS: Readonly<Record<string, PauseLayoutDecoder>> = Object.freeze({});

export function createKitGateFetcher(rpcUrl: string, commitment: "confirmed" | "finalized"): GateAccountFetcher {
  const rpc = createSolanaRpc(rpcUrl);
  return async (gate) => {
    const response = await rpc.getAccountInfo(gate, { encoding: "base64", commitment }).send();
    if (!response.value) return null;
    const [base64] = response.value.data;
    return {
      owner: response.value.owner,
      data: Uint8Array.from(Buffer.from(base64, "base64")),
      slot: response.context.slot
    };
  };
}

export interface PauseCheckResult {
  allowed: true;
  epoch: bigint;
  slot: bigint;
}

export class UniversalPauseGuard {
  private readonly decoder: PauseLayoutDecoder | undefined;

  constructor(
    private readonly config: SolanaIntegrationConfig,
    private readonly fetchGate: GateAccountFetcher,
    layouts: Readonly<Record<string, PauseLayoutDecoder>> = REVIEWED_PAUSE_LAYOUTS
  ) {
    const version = config.universalPause.layoutVersion;
    this.decoder = version && Object.prototype.hasOwnProperty.call(layouts, version) ? layouts[version] : undefined;
  }

  /** Throws SolanaGuardError unless the trusted gate is readable and not paused. */
  async assertNotPaused(): Promise<PauseCheckResult> {
    const { enabled, blockers, universalPause } = this.config;
    if (!enabled || !universalPause.gateAddress || !universalPause.programId || !universalPause.accountDiscriminatorHex) {
      throw new SolanaGuardError("integration_disabled", "Solana Universal Pause is not configured; guarded actions are blocked.", blockers.join(","));
    }
    if (!this.decoder) {
      throw new SolanaGuardError("pause_layout_not_reviewed", "No reviewed Universal Pause account decoder is registered; guarded actions are blocked.");
    }

    let snapshot: GateAccountSnapshot | null;
    try {
      snapshot = await this.fetchGate(address(universalPause.gateAddress));
    } catch (error) {
      throw new SolanaGuardError("pause_state_unavailable", "Could not read the Universal Pause gate; guarded actions are blocked.",
        error instanceof Error ? error.name : "unknown");
    }
    if (!snapshot) throw new SolanaGuardError("pause_account_untrusted", "The Universal Pause gate account does not exist.");
    if (snapshot.owner !== universalPause.programId) {
      throw new SolanaGuardError("pause_account_untrusted", "The gate account is not owned by the trusted Universal Pause program.");
    }
    const expected = Buffer.from(universalPause.accountDiscriminatorHex, "hex");
    if (snapshot.data.length < expected.length || !Buffer.from(snapshot.data.subarray(0, expected.length)).equals(expected)) {
      throw new SolanaGuardError("pause_account_untrusted", "The gate account discriminator does not match.");
    }

    let state: DecodedPauseState;
    try {
      state = this.decoder(snapshot.data);
    } catch {
      throw new SolanaGuardError("pause_account_untrusted", "The gate account could not be decoded with the reviewed layout.");
    }
    if (typeof state.paused !== "boolean") {
      throw new SolanaGuardError("pause_account_untrusted", "The decoded pause state is malformed.");
    }
    if (state.paused) {
      throw new SolanaGuardError("paused", "Universal Pause is active; guarded actions are blocked.", `epoch:${state.epoch}`);
    }
    return { allowed: true, epoch: state.epoch, slot: snapshot.slot };
  }

  /**
   * Refuses an instruction that does not pass the trusted gate account, so the
   * protected program can enforce the pause inside the same transaction.
   */
  assertInstructionBindsGate(instruction: { accounts?: ReadonlyArray<{ address: string }> }): void {
    const gate = this.config.universalPause.gateAddress;
    if (!gate || !instruction.accounts?.some((account) => account.address === gate)) {
      throw new SolanaGuardError("instruction_not_bound_to_gate", "The instruction does not include the trusted Universal Pause gate account.");
    }
  }
}
