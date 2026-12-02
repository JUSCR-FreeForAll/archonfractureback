import { SolanaGuardError } from "./errors.js";

/**
 * Explicit, operation-bound consent for Solana-related actions.
 * A consent covers exactly one operation on one resource for one purpose,
 * and expires. Callers must obtain it from the participant for each action;
 * it is never inferred from silence or a prior consent.
 */
export type SolanaOperation =
  | "sns.resolve"
  | "srs.read_record"
  | "tiplink.create"
  | "time_auction.bid"
  | "time_auction.settle";

export interface ExplicitConsent {
  participantId: string;
  operation: SolanaOperation;
  resource: string;
  purpose: string;
  grantedAt: Date;
  expiresAt: Date;
  explicit: true;
}

export interface ConsentRequirement {
  participantId: string;
  operation: SolanaOperation;
  resource: string;
  purpose: string;
}

const MAX_CONSENT_MS = 15 * 60 * 1000;

export function assertExplicitConsent(
  consent: ExplicitConsent | null | undefined,
  required: ConsentRequirement,
  now: Date = new Date()
): void {
  if (!consent || consent.explicit !== true) {
    throw new SolanaGuardError("consent_missing", "Explicit consent is required for this action.");
  }
  if (
    consent.participantId !== required.participantId ||
    consent.operation !== required.operation ||
    consent.resource !== required.resource ||
    consent.purpose !== required.purpose
  ) {
    throw new SolanaGuardError("consent_mismatch", "The consent does not cover this participant, operation, resource, and purpose.");
  }
  const granted = consent.grantedAt.getTime();
  const expires = consent.expiresAt.getTime();
  if (!Number.isFinite(granted) || !Number.isFinite(expires) || expires <= granted || expires - granted > MAX_CONSENT_MS) {
    throw new SolanaGuardError("consent_mismatch", "The consent window is invalid.");
  }
  if (granted > now.getTime() || expires <= now.getTime()) {
    throw new SolanaGuardError("consent_expired", "The consent is not currently valid.");
  }
}
