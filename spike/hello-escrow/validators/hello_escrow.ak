//// Hello-escrow validator — toolchain spike proof.
//// Thin wrapper delegating to `hello_escrow/logic`, mirroring the
//// ContractsLibrary pattern (thin reference validator + reusable logic).

use cardano/transaction.{OutputReference, Transaction}
use hello_escrow/logic.{HelloDatum, HelloRedeemer}

validator hello_escrow {
  spend(
    datum: Option<HelloDatum>,
    redeemer: HelloRedeemer,
    _own_ref: OutputReference,
    self: Transaction,
  ) {
    expect Some(escrow_datum) = datum
    logic.validate_spend(
      escrow_datum,
      redeemer,
      self.extra_signatories,
      self.validity_range,
    )
  }

  else(_) {
    fail
  }
}
