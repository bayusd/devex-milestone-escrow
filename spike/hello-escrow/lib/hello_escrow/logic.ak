//// Hello-escrow logic — toolchain spike for Milestone Escrow.
////
//// Minimal two-party escrow predicate:
//// - `Release`: the client signs, funds may leave to the freelancer.
//// - `Refund`: the client signs AND the transaction validity range is
////   entirely after the deadline (timeout auto-refund path).
////
//// The real Milestone Escrow (build window 10-13 Dec 2026) extends this
//// with per-milestone state, an arbiter dispute path, and value-conservation
//// checks composed from ContractsLibrary's vesting predicates.

use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use aiken/interval.{Interval}

pub type HelloDatum {
  client: VerificationKeyHash,
  freelancer: VerificationKeyHash,
  deadline: Int,
}

pub type HelloRedeemer {
  Release
  Refund
}

pub fn validate_spend(
  datum: HelloDatum,
  redeemer: HelloRedeemer,
  signatories: List<VerificationKeyHash>,
  validity_range: Interval,
) -> Bool {
  let client_signed = list.has(signatories, datum.client)
  when redeemer is {
    Release -> client_signed
    Refund ->
      client_signed && interval.is_entirely_after(
        validity_range,
        datum.deadline,
      )
  }
}

test release_with_client_signature() {
  let datum = HelloDatum {
    client: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    freelancer: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    deadline: 1_800_000_000_000,
  }
  validate_spend(
    datum,
    Release,
    [#"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"],
    interval.everything,
  )
}

test release_without_client_signature_fails() {
  let datum = HelloDatum {
    client: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    freelancer: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    deadline: 1_800_000_000_000,
  }
  !validate_spend(
    datum,
    Release,
    [#"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"],
    interval.everything,
  )
}

test refund_after_deadline() {
  let datum = HelloDatum {
    client: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    freelancer: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    deadline: 1_800_000_000_000,
  }
  validate_spend(
    datum,
    Refund,
    [#"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"],
    interval.after(1_800_000_000_001),
  )
}

test refund_before_deadline_fails() {
  let datum = HelloDatum {
    client: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    freelancer: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    deadline: 1_800_000_000_000,
  }
  !validate_spend(
    datum,
    Refund,
    [#"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"],
    interval.before(1_800_000_000_000),
  )
}
