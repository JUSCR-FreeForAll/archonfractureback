export type SolanaGuardCode =
  | "integration_disabled"
  | "paused"
  | "pause_state_unavailable"
  | "pause_account_untrusted"
  | "pause_layout_not_reviewed"
  | "consent_missing"
  | "consent_mismatch"
  | "consent_expired"
  | "instruction_not_bound_to_gate"
  | "invalid_input"
  | "contract_not_reviewed"
  | "lookup_failed";

/** Every Solana integration refusal. Callers must treat any instance as "do not proceed". */
export class SolanaGuardError extends Error {
  constructor(
    readonly code: SolanaGuardCode,
    message: string,
    readonly detail?: string
  ) {
    super(message);
    this.name = "SolanaGuardError";
  }
}
