import { resolve as snsResolve } from "@bonfida/spl-name-service";
import { Connection, type PublicKey } from "@solana/web3.js";
import type { SolanaIntegrationConfig } from "./config.js";
import { assertExplicitConsent, type ExplicitConsent } from "./consent.js";
import { SolanaGuardError } from "./errors.js";

/**
 * Read-only SNS.id (.sol) lookup through the official SNS SDK
 * (@bonfida/spl-name-service). The SDK targets the mainnet name program, so
 * lookups run only when the operator selected mainnet-beta with the explicit
 * opt-in. A failed lookup is reported as a failure, never replaced by a guess.
 */

export type SnsResolver = (domain: string) => Promise<PublicKey>;

// Labels: lowercase letters, digits, hyphen; optional one-level subdomain; ".sol" suffix optional.
const DOMAIN = /^(?:[a-z0-9-]{1,63}\.)?[a-z0-9-]{1,63}(?:\.sol)?$/;

export function normalizeSnsDomain(input: string): string {
  const domain = input.trim().toLowerCase();
  if (!DOMAIN.test(domain) || domain.startsWith("-") || domain.includes("--.")) {
    throw new SolanaGuardError("invalid_input", "Not a valid .sol domain.");
  }
  return domain.endsWith(".sol") ? domain : `${domain}.sol`;
}

export function createSnsResolver(config: SolanaIntegrationConfig): SnsResolver {
  if (config.cluster !== "mainnet-beta" || config.blockers.includes("mainnet_requires_explicit_operator_opt_in") || !config.rpcUrl) {
    return async () => {
      throw new SolanaGuardError("integration_disabled", "SNS lookups need an opted-in mainnet-beta RPC endpoint.");
    };
  }
  const connection = new Connection(config.rpcUrl, config.commitment);
  return (domain) => snsResolve(connection, domain.replace(/\.sol$/, ""));
}

export async function resolveSnsOwner(
  resolver: SnsResolver,
  input: string,
  consent: ExplicitConsent | null,
  participantId: string,
  now: Date = new Date()
): Promise<{ domain: string; owner: string }> {
  const domain = normalizeSnsDomain(input);
  assertExplicitConsent(consent, { participantId, operation: "sns.resolve", resource: domain, purpose: "identity_lookup" }, now);
  try {
    const owner = await resolver(domain);
    return { domain, owner: owner.toBase58() };
  } catch (error) {
    if (error instanceof SolanaGuardError) throw error;
    throw new SolanaGuardError("lookup_failed", "The SNS domain could not be resolved.", error instanceof Error ? error.name : "unknown");
  }
}
