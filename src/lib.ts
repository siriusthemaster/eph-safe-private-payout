import {
  ANNOUNCER,
  ETH_SELECTOR,
  ETH_TOKEN,
  REGISTRY,
  deriveStealthAddress,
  encodeAnnounce,
  encodeMetaOf,
  metaUri,
  parseMetaAddress,
} from "@ephmoney/stealth-receive";

export type SafeTx = { to: string; value: string; data: string };

const ERC20_TRANSFER = "0xa9059cbb";
const hex = (n: bigint, bytes: number) => n.toString(16).padStart(bytes * 2, "0");
const strip = (h: string) => (h.startsWith("0x") ? h.slice(2) : h);

/** Parse a decimal string ("12.5") into base units. Throws on junk, zero or too many decimals. */
export function parseAmount(text: string, decimals: number): bigint {
  const t = text.trim();
  if (!/^\d+(\.\d+)?$/.test(t)) throw new Error("Amount must be a plain decimal number");
  const [whole, frac = ""] = t.split(".");
  if (frac.length > decimals) throw new Error(`At most ${decimals} decimals`);
  const v = BigInt(whole + frac.padEnd(decimals, "0"));
  if (v <= 0n) throw new Error("Amount must be above zero");
  return v;
}

/** ERC-5564 metadata: view tag, then the transfer selector, token and amount (ERC-5564 section on metadata). */
export function buildMetadata(viewTag: string, token: string | null, amount: bigint): string {
  const selector = token ? ERC20_TRANSFER : ETH_SELECTOR;
  const tok = token ?? ETH_TOKEN;
  return "0x" + strip(viewTag).toLowerCase() + strip(selector) + strip(tok).toLowerCase() + hex(amount, 32);
}

export type StealthBatch = {
  stealthAddress: string;
  viewTag: string;
  txs: SafeTx[];
};

/**
 * Two calls for one Safe transaction: the transfer to a fresh one-time address and the ERC-5564
 * announcement. Both execute together or not at all, so the payment is never unannounced.
 */
export function buildStealthBatch(opts: {
  meta: string;
  amount: bigint;
  token?: string | null;
  ephemeralPriv?: Uint8Array | string;
}): StealthBatch {
  if (opts.amount <= 0n) throw new Error("Amount must be above zero");
  const token = opts.token ? opts.token : null;
  if (token && !/^0x[0-9a-fA-F]{40}$/.test(token)) throw new Error("Bad token address");
  const d = deriveStealthAddress(opts.meta, opts.ephemeralPriv);
  const send: SafeTx = token
    ? {
        to: token,
        value: "0",
        data: ERC20_TRANSFER + hex(BigInt(d.stealthAddress), 32) + hex(opts.amount, 32),
      }
    : { to: d.stealthAddress, value: opts.amount.toString(), data: "0x" };
  const announce: SafeTx = {
    to: ANNOUNCER,
    value: "0",
    data: encodeAnnounce({
      stealthAddress: d.stealthAddress,
      ephemeralPublicKey: d.ephemeralPublicKey,
      metadata: buildMetadata(d.viewTag, token, opts.amount),
    }),
  };
  return { stealthAddress: d.stealthAddress, viewTag: d.viewTag, txs: [send, announce] };
}

/** Accepts st:eth:0x<66 bytes> or the bare hex. Returns the canonical st:eth: URI or throws. */
export function normalizeMetaInput(text: string): string {
  const t = text.trim();
  const parsed = parseMetaAddress(t);
  return metaUri(parsed.metaAddress ?? t);
}

/** eth_call calldata for the canonical ERC-6538 Registry, scheme 1. */
export function registryLookupCall(registrant: string): { to: string; data: string } {
  return { to: REGISTRY, data: encodeMetaOf(registrant, 1) };
}

/** Decode `bytes` returned by stealthMetaAddressOf into an st:eth: URI. Empty result gives null. */
export function decodeRegistryResult(ret: string): string | null {
  const h = strip(ret);
  if (h.length < 128) return null;
  const len = Number(BigInt("0x" + h.slice(64, 128)));
  if (len === 0) return null;
  if (len !== 66) throw new Error(`Registry holds ${len} bytes, expected 66 (scheme 1)`);
  return normalizeMetaInput("0x" + h.slice(128, 128 + len * 2));
}
