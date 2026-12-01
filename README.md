# Milestone Escrow — Cardano DevX Hackathon

Freelancer payment escrow on Cardano: a client locks funds per milestone in an
Aiken validator; the client releases each milestone on delivery, a named
arbiter resolves disputes, and a timeout auto-refunds unreleased funds to the
client. Built with the mandated hackathon stack:

- **cardano-init** ([input-output-hk/cardano-init](https://github.com/input-output-hk/cardano-init)) — project scaffolding (`--on-chain aiken --off-chain meshjs --devnet yaci`)
- **ContractsLibrary** ([input-output-hk/contracts-library](https://github.com/input-output-hk/contracts-library)) — reusable on-chain predicates + MeshJS builders (vesting, pluggable authorization)
- **Aiken** v1.1.24 (Plutus V3) — on-chain validator
- **MeshJS** `@meshsdk/core` 1.9.2 — off-chain transaction building
- **Yaci DevKit** — local devnet for end-to-end tests (kickoff)

**Team:** Jabrik78

**Status:** toolchain spike complete (2 Dec 2026) — build starts **10 Dec 2026**
(hackathon window 10–13 Dec). This repo currently contains the spike proof:
a hello-escrow Aiken validator that compiles and passes tests, its CIP-57
blueprint, and MeshJS scripts that generate wallets and build+sign a lock
transaction against preprod. See [`spike/PROOF.md`](spike/PROOF.md) and the
design sketch in [`DESIGN.md`](DESIGN.md).

## Spike proof (summary)

| Check | Result |
|---|---|
| Aiken v1.1.24+bacbeb3 `check` | 4/4 tests pass, 0 errors |
| Aiken `build` | `plutus.json` generated, script hash `df72c538…bea779` |
| MeshJS wallet (preprod) | `addr_test1qr67ru4…qsmcqyl`, Koios query OK (0 UTxOs) |
| Lock tx build+sign | 344-byte signed tx, hash `56ba0f99…a490e` (unsubmitted: funding pending faucet key / Yaci topup) |
| Script address cross-check | MeshJS-derived address == `aiken address` output |

## Layout

```
spike/
  hello-escrow/   Aiken hello validator (validators/ + lib/) + plutus.json
  mesh/           MeshJS wallet generation + lock-tx build scripts
  PROOF.md        exact commands, versions, and outputs from the spike
DESIGN.md         datum/redeemer sketch, flows, threat model outline
```

The full submission (cardano-init monorepo: `on-chain/`, `off-chain/`,
`devnet/`, `blueprint/`) lands here during the 10–13 Dec build window.
