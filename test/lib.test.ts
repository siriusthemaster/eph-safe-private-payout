import { describe, expect, it } from "vitest";
import { ANNOUNCER, generateStealthKeys, metaUri, preparePayment, scanAnnouncement } from "@ephmoney/stealth-receive";
import {
  buildMetadata,
  buildStealthBatch,
  decodeRegistryResult,
  normalizeMetaInput,
  parseAmount,
  registryLookupCall,
} from "../src/lib";

const keys = generateStealthKeys();
const meta = metaUri(keys.metaAddress);
const eph = "0x" + "11".repeat(32);

describe("parseAmount", () => {
  it("parses decimals", () => {
    expect(parseAmount("1.5", 18)).toBe(1_500_000_000_000_000_000n);
    expect(parseAmount("250", 6)).toBe(250_000_000n);
    expect(parseAmount("0.000001", 6)).toBe(1n);
  });
  it("rejects junk", () => {
    for (const bad of ["", "0", "0.0", "-1", "1e3", "1,5", "abc", "1.1234567"]) {
      expect(() => parseAmount(bad, 6)).toThrow();
    }
  });
});

describe("buildStealthBatch (ETH)", () => {
  it("matches the SDK's preparePayment byte for byte", () => {
    const amount = 10n ** 16n;
    const ref = preparePayment({ metaAddress: meta, amountWei: amount, ephemeralPriv: eph });
    const b = buildStealthBatch({ meta, amount, ephemeralPriv: eph });
    expect(b.txs).toHaveLength(2);
    expect(b.txs[0]).toEqual({ to: ref.sendTx.to, value: amount.toString(), data: "0x" });
    expect(b.txs[1].to).toBe(ANNOUNCER);
    expect(b.txs[1].value).toBe("0");
    expect(b.txs[1].data).toBe(ref.announceTx.data);
    expect(b.stealthAddress).toBe(ref.stealthAddress);
  });
  it("is found and spendable by the recipient", () => {
    const amount = 123456789n;
    const b = buildStealthBatch({ meta, amount, ephemeralPriv: eph });
    const ref = preparePayment({ metaAddress: meta, amountWei: amount, ephemeralPriv: eph });
    const hit = scanAnnouncement({
      pView: keys.pView,
      pSpend: keys.pSpend,
      PSpend: keys.PSpend,
      ephemeralPublicKey: ref.ephemeralPublicKey,
      expectedTag: b.viewTag,
    });
    expect(hit.match).toBe(true);
    if (hit.match) expect(hit.stealthAddress?.toLowerCase()).toBe(b.stealthAddress.toLowerCase());
    expect(b.stealthAddress.toLowerCase()).toBe(ref.stealthAddress.toLowerCase());
  });
  it("uses a fresh address every time", () => {
    const a = buildStealthBatch({ meta, amount: 1n });
    const c = buildStealthBatch({ meta, amount: 1n });
    expect(a.stealthAddress).not.toBe(c.stealthAddress);
  });
});

describe("buildStealthBatch (ERC-20)", () => {
  const usdc = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";
  it("transfers the token to the stealth address and announces the token", () => {
    const b = buildStealthBatch({ meta, amount: 250_000_000n, token: usdc, ephemeralPriv: eph });
    expect(b.txs[0].to).toBe(usdc);
    expect(b.txs[0].value).toBe("0");
    expect(b.txs[0].data.startsWith("0xa9059cbb")).toBe(true);
    expect(b.txs[0].data.length).toBe(2 + 8 + 64 + 64);
    expect(b.txs[0].data.slice(10 + 24, 10 + 64).toLowerCase()).toBe(b.stealthAddress.slice(2).toLowerCase());
    expect(BigInt("0x" + b.txs[0].data.slice(10 + 64))).toBe(250_000_000n);
    const md = buildMetadata(b.viewTag, usdc, 250_000_000n);
    expect(md.slice(0, 4)).toBe("0x" + b.viewTag.replace("0x", ""));
    expect(md.slice(4, 12)).toBe("a9059cbb");
    expect(md.slice(12, 52)).toBe(usdc.slice(2).toLowerCase());
    expect(b.txs[1].data.toLowerCase()).toContain(md.slice(2));
  });
  it("rejects a bad token", () => {
    expect(() => buildStealthBatch({ meta, amount: 1n, token: "0x1234" })).toThrow();
  });
});

describe("meta input and registry", () => {
  it("normalises st:eth: and bare hex", () => {
    expect(normalizeMetaInput(meta)).toBe(meta);
    expect(normalizeMetaInput(keys.metaAddress)).toBe(meta);
    expect(() => normalizeMetaInput("hello")).toThrow();
  });
  it("builds the registry lookup for scheme 1 and decodes the answer", () => {
    const c = registryLookupCall("0x" + "ab".repeat(20));
    expect(c.to.toLowerCase()).toBe("0x6538e6bf4b0ebd30a8ea093027ac2422ce5d6538");
    expect(c.data.endsWith("0".repeat(63) + "1")).toBe(true);
    const bytes = keys.metaAddress.replace(/^(st:eth:)?0x/, "");
    const ret = "0x" + "20".padStart(64, "0") + "42".padStart(64, "0") + bytes.padEnd(128, "0");
    expect(decodeRegistryResult(ret)).toBe(meta);
    expect(decodeRegistryResult("0x" + "20".padStart(64, "0") + "0".repeat(64))).toBeNull();
  });
});
