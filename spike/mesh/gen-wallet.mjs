// MeshJS toolchain spike: offline wallet generation + preprod Koios query.
// The mnemonic is written ONLY to wallet.json (mode 600) and never printed.
import { writeFileSync, chmodSync } from "node:fs";
import { MeshWallet, KoiosProvider, generateMnemonic } from "@meshsdk/core";

const provider = new KoiosProvider("preprod");
const mnemonic = generateMnemonic();

const wallet = new MeshWallet({
  networkId: 0, // 0 = testnet (preprod/preview), 1 = mainnet
  fetcher: provider,
  submitter: provider,
  key: { type: "mnemonic", words: mnemonic.split(" ") },
});
await wallet.init();

const changeAddress = await wallet.getChangeAddress();
const rewardAddresses = await wallet.getRewardAddresses();
const unusedAddresses = await wallet.getUnusedAddresses();

writeFileSync(
  new URL("./wallet.json", import.meta.url),
  JSON.stringify(
    {
      network: "preprod",
      networkId: 0,
      mnemonic,
      changeAddress,
      rewardAddresses,
      unusedAddresses,
      createdAt: new Date().toISOString(),
    },
    null,
    2,
  ),
);
chmodSync(new URL("./wallet.json", import.meta.url), 0o600);

console.log("changeAddress:", changeAddress);
console.log("rewardAddresses:", rewardAddresses.join(", "));
console.log("unusedAddresses[0]:", unusedAddresses[0] ?? "(none)");

// Query preprod state via Koios public API (no API key).
const utxos = await provider.fetchAddressUTxOs(changeAddress);
console.log("koios fetchAddressUTxOs count:", utxos.length);

const res = await fetch("https://preprod.koios.rest/api/v1/address_info", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ _addresses: [changeAddress] }),
});
console.log("koios address_info HTTP:", res.status);
console.log("koios address_info body:", (await res.text()).slice(0, 500));
