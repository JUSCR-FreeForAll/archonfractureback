import type { FastifyInstance } from "fastify";
import { describeSolanaStatus, type SolanaIntegrationConfig } from "./config.js";

/**
 * Read-only operator status. No RPC call, no signing, no secrets.
 * State-changing Solana routes are intentionally not exposed: this service has
 * no authenticated participant identity yet, and identity supplied in a request
 * body is never accepted as proof.
 */
export async function registerSolanaRoutes(app: FastifyInstance, config: SolanaIntegrationConfig): Promise<void> {
  app.get("/solana/status", async () => ({
    ...describeSolanaStatus(config),
    timeAuction: "contract_not_reviewed",
    tiplink: "library_only_unfunded_links_behind_pause_and_consent",
    sns: config.cluster === "mainnet-beta" && !config.blockers.includes("mainnet_requires_explicit_operator_opt_in")
      ? "read_only_lookup_available_to_server_code"
      : "disabled",
    phoenix: "independent_no_solana_dependency"
  }));
}
