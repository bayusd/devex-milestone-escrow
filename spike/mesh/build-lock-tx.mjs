// MeshJS spike: build + sign a hello-escrow Lock tx offline.
// Uses REAL preprod protocol params via Koios, a fabricated funding UTxO
// (the spike wallet is unfunded — faucet needs an API key), and the Aiken
// blueprint from ../hello-escrow/plutus.json. The signed tx is NOT submitted:
// submission is blocked only by funding, which Yaci DevKit topup or a faucet
// API key resolves at kickoff. Building+signing proves the off-chain path.
import { readFileSync, writeFileSync, chmodSync } from "node:fs";
import {
  MeshWallet,
  MeshTxBuilder,
  KoiosProvider,
  generateMnemonic,
  applyCborEncoding,
  serializePlutusScript,
  resolvePaymentKeyHash,
} from "@meshsdk/core";

const provider = new KoiosProvider("preprod");

// --- wallets (client from wallet.json; freelancer generated + stored 600) ---
const client = JSON.parse(
  readFileSync(new URL("./wallet.json", import.meta.url), "utf8"),
);
const clientWallet = new MeshWallet({
  networkId: 0,
  fetcher: provider,
  submitter: provider,
  key: { type: "mnemonic", words: client.mnemonic.split(" ") },
});
await clientWallet.init();
const clientAddress = await clientWallet.getChangeAddress();

const freelancerMnemonic = generateMnemonic();
const freelancerWallet = new MeshWallet({
  networkId: 0,
  fetcher: provider,
  submitter: provider,
  key: { type: "mnemonic", words: freelancerMnemonic.split(" ") },
});
await freelancerWallet.init();
const freelancerAddress = await freelancerWallet.getChangeAddress();
writeFileSync(
  new URL("./wallet-freelancer.json", import.meta.url),
  JSON.stringify(
    {
      network: "preprod",
      networkId: 0,
      mnemonic: freelancerMnemonic,
      changeAddress: freelancerAddress,
      createdAt: new Date().toISOString(),
    },
    null,
    2,
  ),
);
chmodSync(new URL("./wallet-freelancer.json", import.meta.url), 0o600);
console.log("clientAddress:", clientAddress);
console.log("freelancerAddress:", freelancerAddress);

// --- script from Aiken blueprint; cross-check address vs `aiken address` ---
const blueprint = JSON.parse(
  readFileSync(new URL("../hello-escrow/plutus.json", import.meta.url), "utf8"),
);
const spend = blueprint.validators.find((v) => v.title.endsWith(".spend"));
const script = {
  code: applyCborEncoding(spend.compiledCode),
  version: "V3",
};
const scriptAddress = serializePlutusScript(script, undefined, 0).address;
console.log("scriptAddress (MeshJS):", scriptAddress);
console.log("scriptHash:", spend.hash);
console.log(
  "matches `aiken address`:",
  scriptAddress ===
    "addr_test1wr0h93fc3eupkxhyww7lnr5q85mk9n7wgl8kdh3h9zl2w7gm2qp9t",
);

// --- datum: HelloDatum { client, freelancer, deadline } = constr 0 ---
const deadline = Date.now() + 7 * 24 * 3600 * 1000; // +7 days, POSIX ms
const datum = {
  alternative: 0,
  fields: [
    resolvePaymentKeyHash(clientAddress),
    resolvePaymentKeyHash(freelancerAddress),
    deadline,
  ],
};
console.log("datum:", JSON.stringify(datum));

// --- build Lock tx against real preprod params (Koios), fabricated UTxO ---
const fakeUtxo = {
  input: { txHash: "aa".repeat(32), outputIndex: 0 },
  output: {
    address: clientAddress,
    amount: [{ unit: "lovelace", quantity: "20000000" }],
  },
};
const txBuilder = new MeshTxBuilder({ fetcher: provider, submitter: provider });
const unsignedTx = await txBuilder
  .txOut(scriptAddress, [{ unit: "lovelace", quantity: "5000000" }])
  .txOutInlineDatumValue(datum)
  .changeAddress(clientAddress)
  .selectUtxosFrom([fakeUtxo])
  .complete();
console.log("unsignedTx bytes:", unsignedTx.length / 2);

const signedTx = await clientWallet.signTx(unsignedTx);
console.log("signedTx bytes:", signedTx.length / 2);
console.log("signedTx prefix:", signedTx.slice(0, 64));

writeFileSync(
  new URL("./lock-tx.json", import.meta.url),
  JSON.stringify(
    {
      network: "preprod",
      scriptAddress,
      scriptHash: spend.hash,
      clientAddress,
      freelancerAddress,
      deadline,
      lockLovelace: "5000000",
      unsignedTx,
      signedTx,
      submitted: false,
      note: "Built+signing proof only. Funding UTxO fabricated; submit after faucet/Yaci topup at kickoff.",
    },
    null,
    2,
  ),
);
console.log("wrote lock-tx.json (not submitted)");
