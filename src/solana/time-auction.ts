import { assertExplicitConsent, type ExplicitConsent, type SolanaOperation } from "./consent.js";
import { SolanaGuardError } from "./errors.js";
import type { UniversalPauseGuard } from "./universal-pause.js";

/**
 * Time Auction boundary.
 *
 * The six-segment blueprint keeps Time Auction behind a reviewed API and
 * consent boundary until its domain contract is approved. No such contract
 * exists in this repository, so every bid or settlement is refused after the
 * consent and pause checks, and nothing is created, signed, or sent.
 */
export async function requestTimeAuctionAction(
  guard: UniversalPauseGuard,
  operation: Extract<SolanaOperation, "time_auction.bid" | "time_auction.settle">,
  auctionId: string,
  consent: ExplicitConsent | null,
  participantId: string,
  now: Date = new Date()
): Promise<never> {
  assertExplicitConsent(consent, { participantId, operation, resource: auctionId, purpose: "time_auction" }, now);
  await guard.assertNotPaused();
  throw new SolanaGuardError(
    "contract_not_reviewed",
    "Time Auction actions are unavailable until the auction contract and consent flow are reviewed. Nothing was created or sent."
  );
}
