# Solana / Phoenix Fortress recovery gate

Status: BLOCKED; documentation only. No production deployment or financial operations authorized by this document.

Preserve original contract variants and frontend separately in access-controlled storage. Use the voting-capable variant as a functional requirements baseline, not as deployable code. Reconcile account layouts and generated IDLs before integration.

Acceptance gates:
- Independently verify cluster, executable program, loader and upgrade authority using read-only RPC. Treat all placeholder addresses as invalid configuration.
- Inventory only accounts whose relationship and ownership are verified. No recovery transaction without separate authorization.
- Require independent security review of account authorization, escrow custody, voting integrity, token mint identity and arithmetic.
- Require fail-closed pause and co-approval enforcement at every applicable on-chain mutation; UI checks are not sufficient.
- Use generated Anchor IDL clients; validate transaction simulation and account constraints.
- Calendar integration must use explicit consent, minimal scopes and fresh availability; keep private event data off-chain.
- Reconstruct missing token distribution tooling only for isolated local/devnet fixtures, with explicit cluster and mint checks, dry-run default, and no embedded keys.
- Require local validator tests, negative authorization tests, devnet validation and independent approval before production.
- Keep Secret Rooms private and reversible. Sharing and financial activity require separate consent.

Do not merge or deploy until all gates have evidence. No source contracts or credentials are included in this public recovery document.
