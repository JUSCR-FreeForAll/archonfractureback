import { TipLink } from "@tiplink/api";
import { assertExplicitConsent, type ExplicitConsent } from "./consent.js";
import type { UniversalPauseGuard } from "./universal-pause.js";

/**
 * TipLink creation behind Universal Pause and explicit consent.
 *
 * A TipLink URL contains the private key of its wallet: whoever holds the URL
 * controls the funds. This module therefore:
 * - creates an unfunded link only (it never funds, signs, or sends);
 * - returns the URL once to the caller and never logs or stores it;
 * - refuses while the Universal Pause gate is paused, unreadable, or unconfigured.
 * The secret is returned in a non-enumerable property so accidental
 * JSON.stringify / structured logging of the result cannot leak it.
 */

export type TipLinkFactory = () => Promise<{ url: URL; keypair: { publicKey: { toBase58(): string } } }>;

export interface CreatedTipLink {
  publicKey: string;
  funded: false;
  /** Bearer secret. Not enumerable; read it explicitly and hand it only to the consenting participant. */
  readonly secretUrl: string;
}

export async function createUnfundedTipLink(
  guard: UniversalPauseGuard,
  consent: ExplicitConsent | null,
  participantId: string,
  purpose: string,
  factory: TipLinkFactory = () => TipLink.create(),
  now: Date = new Date()
): Promise<CreatedTipLink> {
  assertExplicitConsent(consent, { participantId, operation: "tiplink.create", resource: "new_tiplink", purpose }, now);
  await guard.assertNotPaused();
  const link = await factory();
  const result = { publicKey: link.keypair.publicKey.toBase58(), funded: false as const };
  Object.defineProperty(result, "secretUrl", { value: link.url.toString(), enumerable: false, writable: false });
  return result as CreatedTipLink;
}
