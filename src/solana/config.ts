/**
 * Solana integration configuration.
 *
 * Everything is disabled unless an operator configures it explicitly.
 * Nothing here reads a private key or signing secret: this module never
 * signs, funds, or deploys anything. Mainnet requires a separate explicit
 * opt-in, and programs are never deployed from this codebase.
 */

export type SolanaCluster = "devnet" | "testnet" | "mainnet-beta";

export interface SolanaIntegrationConfig {
  enabled: boolean;
  cluster: SolanaCluster | null;
  rpcUrl: string | null;
  commitment: "confirmed" | "finalized";
  universalPause: {
    programId: string | null;
    gateAddress: string | null;
    accountDiscriminatorHex: string | null;
    layoutVersion: string | null;
    pauseAuthority: string | null;
    recoveryAuthority: string | null;
  };
  blockers: string[];
}

const BASE58_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/** Well-known addresses that must never be configured as the trusted pause program or gate. */
const PLACEHOLDER_ADDRESSES = new Set([
  "11111111111111111111111111111111", // System Program / all-ones placeholder
  "Fg6PaFpoGXkYsidMpWTK6W2BeZ7FEfcYkg476zPFsLnS", // Anchor's default template program ID
  "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
  "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"
]);

export function isValidAddress(value: string): boolean {
  return BASE58_ADDRESS.test(value);
}

function clean(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export function loadSolanaConfig(env: NodeJS.ProcessEnv = process.env): SolanaIntegrationConfig {
  const blockers: string[] = [];
  const clusterRaw = clean(env.SOLANA_CLUSTER);
  let cluster: SolanaCluster | null = null;
  if (!clusterRaw) {
    blockers.push("solana_cluster_not_configured");
  } else if (clusterRaw === "devnet" || clusterRaw === "testnet" || clusterRaw === "mainnet-beta") {
    cluster = clusterRaw;
  } else {
    blockers.push("solana_cluster_invalid");
  }
  if (cluster === "mainnet-beta" && env.SOLANA_ALLOW_MAINNET !== "true") {
    blockers.push("mainnet_requires_explicit_operator_opt_in");
  }

  const rpcUrl = clean(env.SOLANA_RPC_URL);
  if (!rpcUrl) {
    blockers.push("solana_rpc_url_not_configured");
  } else {
    try {
      const url = new URL(rpcUrl);
      if (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))) {
        blockers.push("solana_rpc_url_must_use_https");
      }
      if (url.username || url.password) blockers.push("solana_rpc_url_must_not_embed_credentials");
    } catch {
      blockers.push("solana_rpc_url_invalid");
    }
  }

  const commitment = env.SOLANA_COMMITMENT === "finalized" ? "finalized" : "confirmed";

  const programId = clean(env.UNIVERSAL_PAUSE_PROGRAM_ID);
  const gateAddress = clean(env.UNIVERSAL_PAUSE_GATE_ADDRESS);
  const discriminator = clean(env.UNIVERSAL_PAUSE_ACCOUNT_DISCRIMINATOR)?.toLowerCase() ?? null;
  const layoutVersion = clean(env.UNIVERSAL_PAUSE_LAYOUT_VERSION);
  const pauseAuthority = clean(env.UNIVERSAL_PAUSE_AUTHORITY);
  const recoveryAuthority = clean(env.UNIVERSAL_PAUSE_RECOVERY_AUTHORITY);

  for (const [name, value] of [
    ["universal_pause_program_id", programId],
    ["universal_pause_gate_address", gateAddress]
  ] as const) {
    if (!value) blockers.push(`${name}_not_configured`);
    else if (!isValidAddress(value)) blockers.push(`${name}_invalid`);
    else if (PLACEHOLDER_ADDRESSES.has(value)) blockers.push(`${name}_is_placeholder`);
  }
  if (programId && gateAddress && programId === gateAddress) blockers.push("universal_pause_gate_equals_program");
  if (!discriminator) blockers.push("universal_pause_discriminator_not_configured");
  else if (!/^[0-9a-f]{16}$/.test(discriminator)) blockers.push("universal_pause_discriminator_invalid");
  if (!layoutVersion) blockers.push("universal_pause_layout_not_configured");

  for (const [name, value] of [
    ["universal_pause_authority", pauseAuthority],
    ["universal_pause_recovery_authority", recoveryAuthority]
  ] as const) {
    if (!value) blockers.push(`${name}_not_configured`);
    else if (!isValidAddress(value)) blockers.push(`${name}_invalid`);
  }
  // Recovery (resume) must be authorized separately from pausing.
  if (pauseAuthority && recoveryAuthority && pauseAuthority === recoveryAuthority) {
    blockers.push("recovery_authority_must_differ_from_pause_authority");
  }

  return {
    enabled: blockers.length === 0,
    cluster,
    rpcUrl,
    commitment,
    universalPause: {
      programId,
      gateAddress,
      accountDiscriminatorHex: discriminator,
      layoutVersion,
      pauseAuthority,
      recoveryAuthority
    },
    blockers
  };
}

/** Non-sensitive status for operators. Never includes the RPC URL (it may contain an API key in its path). */
export function describeSolanaStatus(config: SolanaIntegrationConfig) {
  return {
    enabled: config.enabled,
    cluster: config.cluster,
    commitment: config.commitment,
    universalPause: {
      programId: config.universalPause.programId,
      gateAddress: config.universalPause.gateAddress,
      layoutVersion: config.universalPause.layoutVersion
    },
    blockers: config.blockers,
    deployment: "none_from_this_codebase",
    signing: "not_performed_by_this_service"
  };
}
