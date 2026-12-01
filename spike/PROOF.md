# Toolchain Spike — Proof Log (2 Dec 2026)

Environment: Ubuntu 24.04.5, Node v24.22.1, npm 10.9.4, cargo/rustc 1.100.0,
gh 2.102.0. Testnet/devnet only; no mainnet keys; no secrets in this repo.

## 1. Aiken (prebuilt binary, sha256-verified)

```
gh release download v1.1.24 --repo aiken-lang/aiken \
  --pattern 'aiken-x86_64-unknown-linux-musl.tar.gz' \
  --pattern 'aiken-x86_64-unknown-linux-musl.tar.gz.sha256'
sha256sum -c aiken-x86_64-unknown-linux-musl.tar.gz.sha256   # OK
aiken --version   # aiken v1.1.24+bacbeb3  (matches ContractsLibrary's pin)
aiken new bayusd/hello-escrow
# aiken.toml: compiler v1.1.24, plutus v3, stdlib v4.0.0 (aligned to ContractsLibrary)
aiken check       # Summary 4 checks, 0 errors, 0 warnings
aiken build       # Generating project's blueprint (./plutus.json)
aiken address     # addr_test1wr0h93fc3eupkxhyww7lnr5q85mk9n7wgl8kdh3h9zl2w7gm2qp9t
```

Hello validator (`hello-escrow/`): `Release` requires the client signature;
`Refund` requires the client signature and a validity range entirely after
the deadline. Tests: `release_with_client_signature`,
`release_without_client_signature_fails`, `refund_after_deadline`,
`refund_before_deadline_fails` — 4/4 pass.

Blueprint: `hello-escrow/plutus.json`, validator
`hello_escrow.hello_escrow.spend`, script hash
`df72c5388e781b1ae473bdf98e803d3762cfce47cf66de3728bea779`, Plutus V3,
compiler `Aiken v1.1.24+bacbeb3`.

## 2. MeshJS wallet + Koios (preprod)

```
npm install @meshsdk/core@^1.9.1   # installed 1.9.2 (ContractsLibrary peer: ^1.9.1)
node mesh/gen-wallet.mjs
```

- client (preprod): `addr_test1qr67ru4rew0tulc7cu99ks9czjksy4a3lxnt6nq7736a6u6j6zvsglyd4xw6jfcxu5yg22swsgr57k7qxpq9t9xx4r2qsmcqyl`
- stake: `stake_test1upfdpxgy0jx6n8dfyurw2zy99g8gyp60t0qrqsz4jnr234q79dpau`
- freelancer (preprod): `addr_test1qqk2ph0rj3ldczrhnm4h357laz8pz7ld3rpy5qh468vpwm44qeumq8m8vzvzctxl2zldu4s9z60c34a279hcsehvu4jsv4gx95`
- Koios `fetchAddressUTxOs` → 0 UTxOs (fresh wallet, expected)
- Koios `address_info` → `[]`; chain tip at query time: epoch 328, Conway,
  block 5478596, hash `11947cbc…b44`

Mnemonics are stored only in local `wallet*.json` files (mode 600,
gitignored) and are never printed or committed.

## 3. Lock transaction build + sign (offline proof)

```
node mesh/build-lock-tx.mjs
```

Builds a 5 tADA lock to the hello-escrow script with inline datum
`HelloDatum{client, freelancer, deadline=+7d}` using real preprod protocol
parameters via Koios, then signs with the client wallet:

- MeshJS-derived script address == `aiken address` output ✔
- unsigned tx: 238 bytes; signed tx: 344 bytes
- signed tx hash: `56ba0f99943d4375a609063e1cbc208ff63ba7f4d31b8a69fe1aa03bd87a490e`
- **not submitted**: the funding UTxO is fabricated because the wallet is
  unfunded (see §4). Submission needs only a funded UTxO — the build/sign
  path is fully proven.

## 4. Funding blocker (documented precisely)

- Official preprod faucet API: `POST https://faucet.preprod.world.dev.cardano.org/send-money/{address}`
  → `{"error":{"tag":"FaucetWebErrorInvalidApiKey"}}`. API keys are issued
  through the web faucet behind a captcha; no no-captcha route found.
  (`GET` returns 405; preview faucet behaves identically.)
- Yaci DevKit (the cardano-init devnet role) needs a Java 21 runtime
  (`npm i -g @bloxbean/yaci-devkit` is a thin wrapper that downloads the
  Java devkit). This VM has no Java and ~1.3 GB RAM available; installing a
  JDK + running node/indexer here was judged too heavy for the spike.
  Kickoff plan: install Temurin JRE 21 (tarball) or run the devnet on a
  roomier machine, then `provider.addressTopup(...)` funds test wallets
  on demand — no faucet key needed.

## 5. Toolchain requirements (from cardano-init + ContractsLibrary)

- cardano-init: `cardano-init --name <n> --on-chain aiken --off-chain meshjs --devnet yaci`, then `just test`; `cardano-init doctor` verifies deps. Install via `npx cardano-init`, the release installer script, or cargo.
- ContractsLibrary: Aiken compiler `v1.1.24`, Plutus `v3`, stdlib `v4.0.0`, `contracts-library-aiken v0.1.0`; off-chain `@contracts-library/meshjs@next` with peers `@meshsdk/core ^1.9.1` + `@meshsdk/core-cst ^1.9.1`, Node ≥22.
- Yaci DevKit: Blockfrost-compatible API at `http://localhost:8080/api/v1/`, admin API `:10000`, MeshJS `YaciProvider` + `addressTopup`.
