# Solana integration: Universal Pause, SNS.id, TipLink, Solana Record Service, Time Auction

**Status:** library integration, disabled by default. Nothing is deployed, signed,
funded, or sent by this code. Mainnet is never used without an explicit operator
opt-in, and no program is deployed from this repository.

## Packages

| Package | Version | Why | Notes |
| --- | --- | --- | --- |
| `@solana/kit` | ^8.6.0 | RPC reads for the Universal Pause gate | Official (anza-xyz/kit). Node ≥ 20.18. |
| `@solana/signers` | ^8.6.0 | Signer abstraction for future reviewed signing flows | Official. Not used to sign anything yet. |
| `@metaplex-foundation/umi` | ^1.6.0 | Account model used by `srs-lib` | Official Metaplex. |
| `srs-lib` | 1.0.0 | Read-only decoding of Solana Record Service records | Solana Foundation's **Record Service** client, not the SNS SDK. Only version published (May 2025). Bundles its own `@solana/kit` 2.3.0. Installed at the requester's explicit choice. |
| `@bonfida/spl-name-service` | ^4.0.1 | Read-only SNS.id (`.sol`) lookups | Official SNS SDK. The newer kit-native `@solana-name-service/sns-sdk-kit` needs Node 24 and kit 6.x, so it is incompatible with this Node 22 / kit 8 project. |
| `@solana/web3.js` | ^1.99.0 | Required peer of the SNS SDK | Legacy v1 API; used only inside `src/solana/sns.ts`. |
| `@tiplink/api` | 0.3.1 | Creation of unfunded TipLinks | Last published Nov 2024. Pulls Anchor 0.29, spl-token, web3.js v1 (see audit). Installed at the requester's explicit choice. |

`vitest` was raised from ^2.1.5 to ^5.1.0 because Replit's package firewall blocks
vitest 2.1.9 (critical CVE), which prevented any install. The lockfile was regenerated
(the CI workflow already noted the old lockfile predated the Prisma dependencies).

## Safety properties

- **Fail-closed Universal Pause (`src/solana/universal-pause.ts`).** Guarded actions
  are refused unless the integration is configured, the gate account exists, is owned
  by the configured program, matches the configured 8-byte discriminator, decodes with
  a code-reviewed layout, and is not paused. RPC errors never fall back to "allowed".
- **No reviewed layout yet.** The Universal Pause program's IDL/account layout is not in
  this repository, so `REVIEWED_PAUSE_LAYOUTS` is empty and every guarded action is
  blocked (`pause_layout_not_reviewed`). Add a decoder only from the reviewed program.
- **Atomicity limit.** An off-chain read before a later transaction is not atomic.
  On-chain enforcement requires the protected program to read the gate account in the
  same transaction; `assertInstructionBindsGate` refuses to proceed with instructions
  that omit the trusted gate account.
- **Separate recovery authorization.** Configuration requires distinct pause and
  recovery authorities and refuses when they are equal. This service builds neither
  pause nor resume instructions.
- **Explicit consent (`src/solana/consent.ts`).** Each action needs a consent bound to
  participant, operation, resource, and purpose, valid for at most 15 minutes.
- **TipLink.** Links are created unfunded, only after consent and an open gate. The URL
  holds the wallet's private key: it is returned once in a non-enumerable property and
  never logged or stored.
- **SNS.id.** Read-only lookups, consent-bound to the exact domain, mainnet-beta with
  opt-in only. Failures are reported, never guessed.
- **Time Auction.** Refused (`contract_not_reviewed`) after consent and pause checks,
  per the six-segment blueprint, until its contract and consent flow are reviewed.
- **Phoenix independence.** The Phoenix monitor (`monitor/`) imports none of these
  packages; a test enforces that. `/health` does not depend on Solana.
- **No state-changing routes.** Only `GET /solana/status` (non-sensitive, no RPC call,
  never echoes the RPC URL). This service has no authenticated participant identity, and
  request-body identity is never accepted.

## Configuration

See `.env.example`. Values: `SOLANA_CLUSTER`, `SOLANA_RPC_URL` (https, no embedded
credentials), `SOLANA_ALLOW_MAINNET`, `SOLANA_COMMITMENT`, `UNIVERSAL_PAUSE_PROGRAM_ID`,
`UNIVERSAL_PAUSE_GATE_ADDRESS`, `UNIVERSAL_PAUSE_ACCOUNT_DISCRIMINATOR` (16 hex chars),
`UNIVERSAL_PAUSE_LAYOUT_VERSION`, `UNIVERSAL_PAUSE_AUTHORITY`,
`UNIVERSAL_PAUSE_RECOVERY_AUTHORITY`. Placeholder addresses (all-ones, Anchor template
ID, token programs) are rejected. RPC API keys belong in server secrets, never in git.

## Audit (npm audit, after install)

0 critical, 12 high, 8 moderate (before: 0 critical, 5 high, 1 moderate). New findings
come from the legacy web3.js v1 chain pulled in by the SNS SDK and TipLink
(`bigint-buffer`, `@solana/buffer-layout-utils`, `@solana/spl-token`, `toml` via
Anchor, `jayson`/`stream-json` via web3.js). npm's only offered fixes are major
downgrades (`@bonfida/spl-name-service@0.1.25`, `@tiplink/api@0.1.3`) or
`@solana/web3.js@3`, which the SNS SDK does not support. Mitigation: these libraries
are only reached from server code behind explicit consent and configuration, and no
untrusted buffers are passed to `bigint-buffer` paths by this code. Removing TipLink
removes the Anchor/`toml` findings.

## Rollback

Revert the commit. No database schema, migration, or stored data is involved.
