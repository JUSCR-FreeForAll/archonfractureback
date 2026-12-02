import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import Fastify from "fastify";
import { generateKeyPairSigner, type Address } from "@solana/kit";
import { publicKey } from "@metaplex-foundation/umi";
import { getRecordAccountDataSerializer, SOLANA_RECORD_SERVICE_PROGRAM_ID } from "srs-lib";
import { Keypair } from "@solana/web3.js";
import { describe, expect, it } from "vitest";
import { loadSolanaConfig } from "../src/solana/config.js";
import { assertExplicitConsent, type ExplicitConsent } from "../src/solana/consent.js";
import { SolanaGuardError } from "../src/solana/errors.js";
import { decodeSrsRecord } from "../src/solana/records.js";
import { registerSolanaRoutes } from "../src/solana/routes.js";
import { normalizeSnsDomain, resolveSnsOwner } from "../src/solana/sns.js";
import { requestTimeAuctionAction } from "../src/solana/time-auction.js";
import { createUnfundedTipLink } from "../src/solana/tiplink.js";
import { UniversalPauseGuard, type GateAccountFetcher, type PauseLayoutDecoder } from "../src/solana/universal-pause.js";

// Synthetic, randomly generated addresses only; no real program or account.
const randomAddress = () => Keypair.generate().publicKey.toBase58();
const PROGRAM = randomAddress();
const GATE = randomAddress();
const PAUSER = randomAddress();
const RECOVERY = randomAddress();
const DISCRIMINATOR = "0102030405060708";

const configuredEnv = {
  SOLANA_CLUSTER: "devnet",
  SOLANA_RPC_URL: "https://rpc.synthetic.invalid",
  UNIVERSAL_PAUSE_PROGRAM_ID: PROGRAM,
  UNIVERSAL_PAUSE_GATE_ADDRESS: GATE,
  UNIVERSAL_PAUSE_ACCOUNT_DISCRIMINATOR: DISCRIMINATOR,
  UNIVERSAL_PAUSE_LAYOUT_VERSION: "test-layout-v1",
  UNIVERSAL_PAUSE_AUTHORITY: PAUSER,
  UNIVERSAL_PAUSE_RECOVERY_AUTHORITY: RECOVERY
};

/** Test-only layout: 8-byte discriminator, 1-byte paused flag, u64 LE epoch. */
const testLayout: PauseLayoutDecoder = (data) => {
  if (data.length < 17) throw new Error("short");
  return { paused: data[8] === 1, epoch: Buffer.from(data).readBigUInt64LE(9) };
};
const layouts = { "test-layout-v1": testLayout };

function gateData(paused: boolean, epoch = 7n, discriminator = DISCRIMINATOR): Uint8Array {
  const buffer = Buffer.alloc(17);
  Buffer.from(discriminator, "hex").copy(buffer, 0);
  buffer[8] = paused ? 1 : 0;
  buffer.writeBigUInt64LE(epoch, 9);
  return buffer;
}

const fetcher = (snapshot: Awaited<ReturnType<GateAccountFetcher>>): GateAccountFetcher => async () => snapshot;

async function refusal(promise: Promise<unknown> | (() => unknown)): Promise<SolanaGuardError> {
  try {
    await (typeof promise === "function" ? promise() : promise);
  } catch (error) {
    if (error instanceof SolanaGuardError) return error;
    throw error;
  }
  throw new Error("expected a refusal");
}

const now = new Date("2026-12-02T12:00:00Z");
const consent = (overrides: Partial<ExplicitConsent> = {}): ExplicitConsent => ({
  participantId: "participant-synthetic",
  operation: "tiplink.create",
  resource: "new_tiplink",
  purpose: "gift",
  grantedAt: new Date(now.getTime() - 1000),
  expiresAt: new Date(now.getTime() + 60_000),
  explicit: true,
  ...overrides
});

describe("Solana configuration", () => {
  it("is disabled with explicit blockers when nothing is configured", () => {
    const config = loadSolanaConfig({});
    expect(config.enabled).toBe(false);
    expect(config.blockers).toEqual(expect.arrayContaining([
      "solana_cluster_not_configured", "solana_rpc_url_not_configured",
      "universal_pause_program_id_not_configured", "universal_pause_gate_address_not_configured"
    ]));
  });

  it("refuses mainnet without an explicit opt-in, placeholders, and a shared recovery authority", () => {
    const config = loadSolanaConfig({
      ...configuredEnv,
      SOLANA_CLUSTER: "mainnet-beta",
      UNIVERSAL_PAUSE_PROGRAM_ID: "11111111111111111111111111111111",
      UNIVERSAL_PAUSE_RECOVERY_AUTHORITY: PAUSER
    });
    expect(config.enabled).toBe(false);
    expect(config.blockers).toEqual(expect.arrayContaining([
      "mainnet_requires_explicit_operator_opt_in",
      "universal_pause_program_id_is_placeholder",
      "recovery_authority_must_differ_from_pause_authority"
    ]));
  });

  it("rejects insecure or credential-bearing RPC URLs", () => {
    expect(loadSolanaConfig({ ...configuredEnv, SOLANA_RPC_URL: "http://rpc.example.com" }).blockers)
      .toContain("solana_rpc_url_must_use_https");
    expect(loadSolanaConfig({ ...configuredEnv, SOLANA_RPC_URL: "https://user:pw@rpc.example.com" }).blockers)
      .toContain("solana_rpc_url_must_not_embed_credentials");
  });

  it("is enabled only when every value is present and valid", () => {
    expect(loadSolanaConfig(configuredEnv)).toMatchObject({ enabled: true, blockers: [] });
  });
});

describe("Universal Pause guard fails closed", () => {
  const config = loadSolanaConfig(configuredEnv);
  const open = { owner: PROGRAM, data: gateData(false), slot: 10n };

  it("allows only an unpaused, trusted, correctly decoded gate", async () => {
    const guard = new UniversalPauseGuard(config, fetcher(open), layouts);
    await expect(guard.assertNotPaused()).resolves.toEqual({ allowed: true, epoch: 7n, slot: 10n });
  });

  it.each([
    ["integration disabled", loadSolanaConfig({}), fetcher(open), layouts, "integration_disabled"],
    ["no reviewed layout (production default)", config, fetcher(open), undefined, "pause_layout_not_reviewed"],
    ["paused", config, fetcher({ ...open, data: gateData(true) }), layouts, "paused"],
    ["RPC error, no fallback", config, (async () => { throw new Error("ECONNRESET"); }) as GateAccountFetcher, layouts, "pause_state_unavailable"],
    ["missing account", config, fetcher(null), layouts, "pause_account_untrusted"],
    ["wrong owner", config, fetcher({ ...open, owner: GATE }), layouts, "pause_account_untrusted"],
    ["wrong discriminator", config, fetcher({ ...open, data: gateData(false, 7n, "ffffffffffffffff") }), layouts, "pause_account_untrusted"],
    ["truncated data", config, fetcher({ ...open, data: gateData(false).subarray(0, 10) }), layouts, "pause_account_untrusted"]
  ] as const)("refuses when %s", async (_label, cfg, fetch, layoutSet, code) => {
    const guard = new UniversalPauseGuard(cfg, fetch, layoutSet);
    expect((await refusal(guard.assertNotPaused())).code).toBe(code);
  });

  it("refuses instructions that do not carry the trusted gate account", async () => {
    const guard = new UniversalPauseGuard(config, fetcher(open), layouts);
    expect((await refusal(() => guard.assertInstructionBindsGate({ accounts: [{ address: PAUSER }] }))).code)
      .toBe("instruction_not_bound_to_gate");
    expect(() => guard.assertInstructionBindsGate({ accounts: [{ address: GATE }] })).not.toThrow();
  });
});

describe("explicit consent", () => {
  const required = { participantId: "participant-synthetic", operation: "tiplink.create", resource: "new_tiplink", purpose: "gift" } as const;
  it.each([
    ["missing", null, "consent_missing"],
    ["not explicit", { ...consent(), explicit: false as unknown as true }, "consent_missing"],
    ["other participant", consent({ participantId: "someone-else" }), "consent_mismatch"],
    ["other operation", consent({ operation: "sns.resolve" }), "consent_mismatch"],
    ["other purpose", consent({ purpose: "marketing" }), "consent_mismatch"],
    ["too long", consent({ expiresAt: new Date(now.getTime() + 60 * 60_000) }), "consent_mismatch"],
    ["expired", consent({ grantedAt: new Date(now.getTime() - 120_000), expiresAt: new Date(now.getTime() - 1) }), "consent_expired"]
  ] as const)("refuses %s consent", async (_label, given, code) => {
    expect((await refusal(() => assertExplicitConsent(given, required, now))).code).toBe(code);
  });
});

describe("TipLink", () => {
  const config = loadSolanaConfig(configuredEnv);
  const fakeLink = async () => ({
    url: new URL("https://tiplink.io/i#SYNTHETICSECRET"),
    keypair: { publicKey: { toBase58: () => GATE } }
  });

  it("creates an unfunded link only after consent and an open gate, without exposing the secret when serialized", async () => {
    const guard = new UniversalPauseGuard(config, fetcher({ owner: PROGRAM, data: gateData(false), slot: 1n }), layouts);
    const link = await createUnfundedTipLink(guard, consent(), "participant-synthetic", "gift", fakeLink, now);
    expect(link.funded).toBe(false);
    expect(link.secretUrl).toContain("SYNTHETICSECRET");
    expect(JSON.stringify(link)).not.toContain("SYNTHETICSECRET");
    expect(Object.keys(link)).toEqual(["publicKey", "funded"]);
  });

  it("never calls the factory while paused or without consent", async () => {
    let calls = 0;
    const counting = async () => { calls += 1; return fakeLink(); };
    const paused = new UniversalPauseGuard(config, fetcher({ owner: PROGRAM, data: gateData(true), slot: 1n }), layouts);
    expect((await refusal(createUnfundedTipLink(paused, consent(), "participant-synthetic", "gift", counting, now))).code).toBe("paused");
    expect((await refusal(createUnfundedTipLink(paused, null, "participant-synthetic", "gift", counting, now))).code).toBe("consent_missing");
    const unreviewed = new UniversalPauseGuard(config, fetcher({ owner: PROGRAM, data: gateData(false), slot: 1n }));
    expect((await refusal(createUnfundedTipLink(unreviewed, consent(), "participant-synthetic", "gift", counting, now))).code)
      .toBe("pause_layout_not_reviewed");
    expect(calls).toBe(0);
  });
});

describe("SNS.id lookups", () => {
  it("normalizes valid names and rejects malformed ones", async () => {
    expect(normalizeSnsDomain(" Bonfida ")).toBe("bonfida.sol");
    expect(normalizeSnsDomain("dex.bonfida.sol")).toBe("dex.bonfida.sol");
    for (const bad of ["", "a b", "x.y.z.sol", "evil/../x", "-lead"]) {
      expect((await refusal(() => normalizeSnsDomain(bad))).code).toBe("invalid_input");
    }
  });

  it("requires consent for the exact domain and reports resolver failure without guessing", async () => {
    const owner = Keypair.generate().publicKey;
    const resolver = async () => owner;
    const snsConsent = consent({ operation: "sns.resolve", resource: "bonfida.sol", purpose: "identity_lookup" });
    await expect(resolveSnsOwner(resolver, "bonfida", snsConsent, "participant-synthetic", now))
      .resolves.toEqual({ domain: "bonfida.sol", owner: owner.toBase58() });
    expect((await refusal(resolveSnsOwner(resolver, "other", snsConsent, "participant-synthetic", now))).code).toBe("consent_mismatch");
    const failing = async () => { throw new Error("account does not exist"); };
    expect((await refusal(resolveSnsOwner(failing, "bonfida", snsConsent, "participant-synthetic", now))).code).toBe("lookup_failed");
  });
});

describe("Solana Record Service (srs-lib) decoding", () => {
  it("round-trips a record built with the official serializer and rejects foreign accounts", async () => {
    const kitSigner = await generateKeyPairSigner();
    const ownerAddress: Address = kitSigner.address;
    const recordClass = publicKey(randomAddress());
    const data = getRecordAccountDataSerializer().serialize({
      class: recordClass, owner: publicKey(ownerAddress), isFrozen: false, expiry: 0n, name: "synthetic", data: "hello"
    });
    const raw = { address: randomAddress(), owner: SOLANA_RECORD_SERVICE_PROGRAM_ID, data, lamports: 1n, executable: false };
    expect(decodeSrsRecord(raw)).toMatchObject({ recordClass: recordClass.toString(), owner: ownerAddress, name: "synthetic", data: "hello", frozen: false });
    expect((await refusal(() => decodeSrsRecord({ ...raw, owner: PROGRAM }))).code).toBe("invalid_input");
    expect((await refusal(() => decodeSrsRecord({ ...raw, data: new Uint8Array([1, 2, 3]) }))).code).toBe("invalid_input");
  });
});

describe("Time Auction", () => {
  it("is refused after consent and pause checks, creating nothing", async () => {
    const config = loadSolanaConfig(configuredEnv);
    const guard = new UniversalPauseGuard(config, fetcher({ owner: PROGRAM, data: gateData(false), slot: 1n }), layouts);
    const bid = consent({ operation: "time_auction.bid", resource: "auction-1", purpose: "time_auction" });
    expect((await refusal(requestTimeAuctionAction(guard, "time_auction.bid", "auction-1", bid, "participant-synthetic", now))).code)
      .toBe("contract_not_reviewed");
    const paused = new UniversalPauseGuard(config, fetcher({ owner: PROGRAM, data: gateData(true), slot: 1n }), layouts);
    expect((await refusal(requestTimeAuctionAction(paused, "time_auction.bid", "auction-1", bid, "participant-synthetic", now))).code)
      .toBe("paused");
  });
});

describe("status route and Phoenix independence", () => {
  it("serves non-sensitive status without the RPC URL", async () => {
    const app = Fastify();
    await registerSolanaRoutes(app, loadSolanaConfig({ ...configuredEnv, SOLANA_RPC_URL: "https://rpc.example.com/?api-key=SYNTHETICKEY" }));
    const response = await app.inject({ method: "GET", url: "/solana/status" });
    expect(response.statusCode).toBe(200);
    expect(response.body).not.toContain("SYNTHETICKEY");
    expect(response.json()).toMatchObject({ enabled: true, deployment: "none_from_this_codebase", timeAuction: "contract_not_reviewed" });
    await app.close();
  });

  it("keeps the Phoenix monitor free of Solana, TipLink, SNS, and record-service imports", () => {
    const dir = join(process.cwd(), "monitor", "src");
    for (const file of readdirSync(dir)) {
      const source = readFileSync(join(dir, file), "utf8");
      expect(source, file).not.toMatch(/@solana\/|@tiplink\/|@bonfida\/|srs-lib|@metaplex-foundation\/|src\/solana/);
    }
  });
});
