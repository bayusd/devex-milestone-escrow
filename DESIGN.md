# Milestone Escrow — Design Sketch

Status: pre-build design (toolchain spike, 2 Dec 2026). Implementation lands
in the 10–13 Dec 2026 build window on a cardano-init scaffold
(`--on-chain aiken --off-chain meshjs --devnet yaci`), composing
ContractsLibrary's vesting predicates and pluggable authorization.

## Concept

A client hires a freelancer for work split into milestones. The client locks
the full payment (ada and/or native tokens) in one escrow UTxO whose datum
lists every milestone (amount + deadline). Each milestone is released
independently; disputed milestones go to a named arbiter; milestones neither
released nor disputed by their deadline auto-refund to the client. Partial
releases keep the remainder locked under an updated datum (state machine,
unlike vesting's immutable datum — see composition notes).

## Datum / redeemer sketch

```aiken
pub type Milestone {
  amount: Int,            // lovelace (v1: ada-only; bundle support is a stretch goal)
  deadline: Int,          // POSIX ms; after this, timeout refund unlocks
  status: MilestoneStatus // Pending | Released | Refunded | Disputed
}

pub type EscrowDatum {
  client: Credential,       // locks funds, releases milestones, claims timeouts
  freelancer: Credential,   // receives released milestones; may open disputes
  arbiter: Credential,      // resolves disputed milestones
  milestones: List<Milestone>,
  escrow_id: ByteArray,     // unique id (prevents cross-instance confusion)
}

pub type EscrowRedeemer {
  Release { milestone: Int }        // client signs; milestone -> Released
  Dispute { milestone: Int }        // freelancer or client signs; -> Disputed
  Resolve { milestone: Int, pay_freelancer: Bool } // arbiter signs; terminal
  Timeout { milestone: Int }        // anyone submits after deadline; -> Refunded
}
```

Credentials are ContractsLibrary-style pluggable `Credential`s (key or
script), so any role can later be a multisig, DAO, or smart wallet without
validator changes.

## Flows

### 1. Release (happy path)
Client signs `Release{i}`. Validator checks: client credential satisfied;
milestone `i` is `Pending`; exactly `milestones[i].amount` leaves to the
freelancer (continuation output holds the remainder with milestone `i`
marked `Released`, datum otherwise identical, same script address). When
every milestone is terminal, no continuation is required and the UTxO is
fully consumed (min-ada residue returns to the client).

### 2. Dispute
Either party signs `Dispute{i}` while milestone `i` is `Pending` and before
its deadline; status becomes `Disputed` and the amount stays locked (full
continuation). The arbiter then signs `Resolve{i, pay_freelancer}`:
validator checks arbiter credential; funds go to the freelancer or back to
the client per the flag; milestone becomes terminal. Disputed milestones are
immune to `Timeout` until resolved (arbiter liveness is a stated assumption;
a dispute deadline with default-to-client is a stretch mitigation).

### 3. Timeout (auto-refund)
After `milestones[i].deadline`, anyone may submit `Timeout{i}` (validity
range entirely after the deadline, read from the lower bound — the same
time-read pattern as ContractsLibrary vesting §5.2). Validator checks the
milestone is still `Pending`; its amount returns to the client; continuation
marks it `Refunded`. No client signature needed, so funds can never strand
on an absent client.

## Composition from ContractsLibrary

| Need | Source |
|---|---|
| Time-read + timeout/refund shape | `docs/vesting/spec.md` §5.2, §4.3 (`Cancel` after `recovery_time` ≈ `Timeout` after milestone deadline) |
| No-over-release / continuation discipline | vesting spec §5.1 + invariants I2/I3/I3a (count-preserving continuations, clean continuations, inline datums only) |
| Pluggable role authorization | `contracts_library/authorization.ak` (on-chain) + `offchain/meshjs/lib/src/authorization.ts` (`applyAuthorization`, withdraw-0 for script credentials) |
| Off-chain builder shape | `offchain/meshjs/lib/src/vesting/vesting.ts` (`buildLockTx`/`buildClaimTx`/`buildCancelTx` → our `buildLockTx`/`buildReleaseTx`/`buildResolveTx`/`buildTimeoutTx`), incl. `assertLockValue` lock-time checks and `slotBound` time conversion |
| Validator structure | `onchain/validators/linear_vesting.ak` (thin wrapper delegating to reusable logic in `contracts-library-aiken`) |
| Arbiter as script (stretch) | `smart_wallet` / `dao` contracts as script credentials behind the same authorization interface |

Key difference from vesting: escrow state mutates (milestone statuses), so
the validator must verify the continuation datum is the *legal successor*
(only the targeted milestone's status changed, amounts/deadlines/parties
byte-identical). Vesting's immutable-datum rule (I3) becomes a
successor-check here; the double-satisfaction and merge defenses (k
continuations, exact address+datum matching) carry over with `escrow_id`
making instances distinguishable.

## Threat model outline

Defended (validator-enforced):
- **Unauthorized release/resolve** — credential checks per redeemer (client
  for Release, arbiter for Resolve, either party for Dispute).
- **Over-release / double-spend of a milestone** — successor-datum check +
  exact amount accounting per milestone; terminal milestones cannot move
  again; continuation value must equal locked total minus terminal payouts.
- **Datum tampering** — successor check pins parties, amounts, deadlines,
  and all non-targeted milestone statuses; inline datums only (no hashes).
- **Premature timeout** — validity lower bound must be entirely after the
  milestone deadline (strict), mirroring vesting's `Cancel` rule.
- **Dispute evasion** — a `Disputed` milestone rejects `Release`/`Timeout`;
  only `Resolve` can move it.
- **Double satisfaction / instance merging** — continuations matched by
  full address + successor datum; `escrow_id` uniqueness; count-preserving
  rule adapted from vesting §5.1.
- **Token spam / reference-script bloat** — clean-continuation rule (ada +
  listed assets only, no reference script), as in vesting I3a.

Assumptions / out of scope (v1):
- **Arbiter liveness & honesty** — a silent arbiter freezes disputed funds;
  a corrupt arbiter can misdirect them. Mitigations (dispute deadline,
  arbiter bond, multisig arbiter via script credential) are stretch goals.
- **Lock-time correctness** — like vesting, the validator does not validate
  the initial lock; off-chain builders reject malformed datums (amounts sum
  to locked value, deadlines ordered, distinct credentials).
- **Delivery quality** — the contract escrows payment, not work product;
  release is the client's attestation.
- **Min-ada residue** — the final continuation's min-ada returns to the
  client on full consumption.

## Build plan (10–13 Dec)

1. `cardano-init --name milestone-escrow --on-chain aiken --off-chain meshjs --devnet yaci`; `cardano-init doctor`.
2. On-chain: escrow validator + Aiken tests (release/dispute/resolve/timeout, successor-datum attacks, double-satisfaction).
3. Off-chain: MeshJS builders mirroring the vesting builder shape; Yaci devnet e2e (topup → lock → release → dispute → resolve → timeout).
4. Preprod smoke test with faucet-funded wallets; demo script + README polish.
