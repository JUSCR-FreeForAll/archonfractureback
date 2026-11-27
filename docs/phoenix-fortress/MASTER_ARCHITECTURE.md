# Phoenix Fortress | Master Architecture
Version 0.1 • Proposed engineering baseline • 26 November 2026

## 1. Mission and boundaries
Provide portable, consent-based protection and recovery for people, identities, data, devices and services. Anyone may enroll voluntarily; no system can guarantee physical safety or recover every account or device. Human safety workflows support, but never replace, emergency responders or qualified professionals. This is a reconstructed specification, not a transcription of the inaccessible research report or evidence of deployed functionality.

## 2. Architecture and integration
Run Fortress as an independent service with a versioned HTTP API and offline CLI. Use Flask, SQLite and an optional Socket.IO notification adapter as the initial implementation. Host applications retain their own identity and business logic. JUSCR provides federated identity; Lost Legacies Live consumes shared recovery services; Secret Rooms may provide private recovery workspaces; Ouroborus Ward may coordinate containment; Archon Fracture Back may consume integrity events; Time Engine may consume recovery timelines; Realm Charters and Rights may supply policy constraints. These mappings are proposed, not verified existing interfaces.

Separate modules: identity, policy, consent, safety, backup, recovery, ledger, sync, adapters and operations. Each tenant has isolated storage and keys. Never synchronize raw secrets or sensitive safety records by default. Use a versioned JSON schema for events, stable operation IDs and a transactional outbox. CRDTs may reconcile non-sensitive collaborative records; authorization, revocation and key state require authoritative validation, not last-writer-wins. Defer MCP and peer-to-peer networking until these boundaries pass tests.

## 3. Human and identity protection
Offer voluntary enrollment, accessible safety plans, user-selected trusted contacts and explicit per-contact sharing scopes. Allow discreet exit, revocation and safe communication preferences. No automatic location tracking or third-party alerts without consent. Provide local emergency-service guidance for imminent danger. Never claim that a digital signal proves physical harm. Identity recovery uses provider-supported account recovery, passkeys or MFA, offline recovery codes, verified ownership and step-up authentication. Recovery agents cannot impersonate users or bypass external providers. Device recovery is limited to owned or explicitly authorized devices using platform-supported tools; destructive actions require separate confirmation.

## 4. Key management and authorization
Generate keys with an operating-system CSPRNG or managed KMS. Use separate master recovery and backup extraction key roles, per-tenant and versioned. The master recovery key authorizes a tightly scoped recovery workflow; it is not a universal decryptor. The extraction key wraps per-backup data encryption keys using a vetted KMS or authenticated key-wrapping primitive. Store master recovery material offline or in hardware-backed custody; store extraction keys in a separate KMS security boundary. Never put plaintext keys in Git, logs, chat, environment examples or backups. Use dual approval for privileged organizational recovery, with an independently designed personal recovery path. Support rotation, revocation, key inventory, tested escrow and documented lost-key limitations. Require short-lived scoped tokens, tenant checks and step-up authentication; deny by default. No global bypass account.

## 5. Backup and integrity
Use SQLite online backup API for consistent snapshots. Encrypt snapshots with a vetted AEAD library (AES-256-GCM with unique nonces or equivalent). Authenticate manifest metadata including tenant, schema, backup ID, key version and ciphertext digest. Maintain encrypted offsite and offline copies with retention and deletion policies; test restore regularly. Keep personal payloads out of the immutable ledger: store minimal event metadata and opaque references. Preserve the existing SovereignChain hash formula for legacy verification; define a new versioned canonical encoding for new records. Verify genesis, sequence, previous hash and record hash. Sign checkpoints and store them independently to detect wholesale rewriting or truncation; a hash chain alone cannot establish authenticity. Treat JSONL as a derived export from a transactional outbox, not a second authoritative write. Reconcile after crashes and reject divergent chains.

## 6. Recovery protocol
1. Request: authenticate requester, identify scope and record consent.
2. Contain: revoke compromised sessions and isolate affected resources; preserve evidence with restricted access.
3. Approve: validate policy, ownership, key availability and independent approvals where required.
4. Extract: verify manifest signature and ciphertext integrity; decrypt into isolated staging with least privilege.
5. Validate: verify database integrity, schema, ledger checkpoints, tenant boundaries and application invariants. Reject invalid, missing or stale evidence according to policy.
6. Restore: stop conflicting writes, preserve the previous state, atomically switch to the validated snapshot and run health checks. Roll back on failure.
7. Return control: rotate compromised credentials, revoke temporary access, notify authorized parties and record outcome. Never silently overwrite the only surviving copy.

## 7. API and event contract
Proposed endpoints: GET /health/live; GET /health/ready; POST /v1/backups; GET /v1/backups/{id}; POST /v1/recovery-requests; POST /v1/recovery-requests/{id}/approve; POST /v1/recovery-requests/{id}/execute; GET /v1/recovery-requests/{id}; POST /v1/consents/{id}/revoke. Every mutation requires authorization, tenant scope and idempotency key. Recovery execution is asynchronous and auditable. Event envelope: schema_version, event_id, tenant_id, actor_ref, event_type, occurred_at, correlation_id, payload_ref, previous_hash, hash. Validate types and reject unknown schema versions. Never expose sensitive details in health endpoints.

## 8. Deployment and operations
Repository layout: fortress/ (modules), adapters/, migrations/, tests/, docs/, Dockerfile, compose.yaml, requirements.lock, .env.example. Pin dependencies and base image digests; build an offline wheelhouse for disconnected installations. Run non-root, use persistent volumes, restrictive file permissions, TLS and secret injection. Keep SQLite on a supported local filesystem; use a single writer deployment initially. Readiness fails on invalid ledger or missing required keys; liveness only indicates process health. Separate staging and production keys. CI runs unit, integration, migration, dependency and secret scanning tests. Release only after restore drills and independent security review. Proposed initial service objectives: RPO 24 hours, RTO 4 hours, subject to measured workload and risk; no guarantee until validated.

## 9. Acceptance tests and release gates
- AUTH-01: cross-tenant access and revoked credentials denied; no data leakage.
- KEY-01: extraction key cannot approve recovery; master role alone cannot decrypt; rotation restores old authorized backups.
- BAK-01: live SQLite snapshot restores consistent data; wrong key and modified ciphertext fail.
- LED-01: changed record, missing record, reordered records and rewritten chain fail against trusted checkpoint.
- REC-01: interrupted restore preserves original database; successful restore passes integrity and application checks.
- SYNC-01: duplicate operations are idempotent; offline reconnect converges permitted records; revoked rights cannot be resurrected.
- SAFE-01: consent withdrawal stops future sharing; no contact notification without authorization.
- OPS-01: offline boot, Docker boot, restart and volume persistence pass; readiness fails on corruption.
- DR-01: restore from independent backup in clean environment; record measured RPO/RTO.
All tests are proposed and unexecuted. Production gate: all critical tests pass, unresolved high-risk findings closed, recovery drill documented and operator approval recorded.

## 10. Implementation sequence and decisions
Phase 1: inspect repository, establish contracts and threat model, implement policy and tenant isolation. Phase 2: implement keys, encrypted backup, signed checkpoints and isolated restore. Phase 3: integrate consent-based human, identity and device adapters. Phase 4: connect ecosystem services, test offline sync and run disaster drills. Phase 5: staged release with rollback and monitoring. Initial design choices (Flask, SQLite, HTTP API, separate key roles and provisional RPO/RTO) require owner review. No repository was changed, no keys were generated and no service was deployed. Reconcile this baseline with the original research when readable, before declaring architectural compliance.