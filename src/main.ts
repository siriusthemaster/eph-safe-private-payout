import SafeAppsSDK from "@safe-global/safe-apps-sdk";
import {
  buildStealthBatch,
  decodeRegistryResult,
  normalizeMetaInput,
  parseAmount,
  registryLookupCall,
} from "./lib";

const SUPPORTED: Record<number, string> = { 1: "Ethereum", 8453: "Base", 42161: "Arbitrum One", 11155111: "Sepolia" };
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const sdk = new SafeAppsSDK();
let chainId = 0;
let safeAddress = "";

function show(text: string, kind: "" | "err" | "ok" = "") {
  const o = $("out");
  o.hidden = false;
  o.className = "box " + kind;
  o.textContent = text;
}

async function ethCall(to: string, data: string): Promise<string> {
  return (await sdk.eth.call([{ to, data }, "latest"])) as string;
}

async function resolveMeta(input: string): Promise<string> {
  const t = input.trim();
  if (/^0x[0-9a-fA-F]{40}$/.test(t)) {
    const meta = decodeRegistryResult(await ethCall(...(Object.values(registryLookupCall(t)) as [string, string])));
    if (!meta) throw new Error("That address has no scheme 1 meta-address in the ERC-6538 Registry on this network");
    return meta;
  }
  return normalizeMetaInput(t);
}

async function tokenDecimals(token: string): Promise<number> {
  const r = await ethCall(token, "0x313ce567");
  const d = Number(BigInt(r));
  if (!Number.isInteger(d) || d < 0 || d > 36) throw new Error("Not an ERC-20 token on this network");
  return d;
}

async function go() {
  const btn = $<HTMLButtonElement>("go");
  btn.disabled = true;
  try {
    const meta = await resolveMeta($<HTMLInputElement>("to").value);
    const isToken = $<HTMLSelectElement>("asset").value === "erc20";
    const token = isToken ? $<HTMLInputElement>("token").value.trim() : null;
    const decimals = isToken ? await tokenDecimals(token as string) : 18;
    const amount = parseAmount($<HTMLInputElement>("amount").value, decimals);
    const batch = buildStealthBatch({ meta, amount, token });
    show(`Sending to one-time address ${batch.stealthAddress} and announcing it. Confirm in Safe.`);
    const res = await sdk.txs.send({ txs: batch.txs });
    show(`Proposed. Safe transaction hash ${res.safeTxHash}. Once it executes, the recipient finds the payment by scanning.`, "ok");
  } catch (e) {
    show(e instanceof Error ? e.message : String(e), "err");
  } finally {
    btn.disabled = chainId === 0 || !SUPPORTED[chainId];
  }
}

async function init() {
  $("asset").addEventListener("change", () => {
    $("tokenrow").hidden = $<HTMLSelectElement>("asset").value !== "erc20";
  });
  $("go").addEventListener("click", go);
  try {
    const info = await Promise.race([
      sdk.safe.getInfo(),
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), 2500)),
    ]);
    chainId = info.chainId;
    safeAddress = info.safeAddress;
    const name = SUPPORTED[chainId];
    $("ctx").textContent = name
      ? `Safe ${safeAddress} on ${name}`
      : `Safe ${safeAddress} on chain ${chainId}. The canonical ERC-5564 Announcer is only checked on Ethereum, Base, Arbitrum One and Sepolia, so this app is off here.`;
    $<HTMLButtonElement>("go").disabled = !name;
  } catch {
    $("ctx").textContent = "Open this app inside Safe{Wallet}: Apps, My custom apps, Add custom app.";
  }
}

init();
