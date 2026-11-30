import { POOL_PROGRAMS, poolAuthorities } from "./pool-programs";
import { PublicKey } from "@solana/web3.js";
export const TOKEN = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const TOKEN_2022 = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
export const BURN = [
  "11111111111111111111111111111111",
  "1nc1nerator11111111111111111111111111111111",
];
export function address(value: string) {
  try {
    const trimmed = value.trim();
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(trimmed)) throw new Error("Invalid address");
    return new PublicKey(trimmed).toBase58();
  } catch {
    throw new Error("That doesn't look like a Solana address.");
  }
}
export function decimal(raw: bigint, decimals: number) {
  const s = raw.toString().padStart(decimals + 1, "0");
  return decimals ? `${s.slice(0, -decimals)}.${s.slice(-decimals)}` : s;
}
export type Holder = {
  wallet: string;
  amount: string;
  pct: number;
  rank: number;
};
export type Trait = {
  trait: string;
  value: string;
  count: number;
  frequency: number;
  rarity: number;
};
export type ExcludedHolder = { wallet: string; amount: string; label: string; reason: string };
export type Snapshot = {
  exclusions?: ExcludedHolder[];
  slot: number;
  endSlot: number;
  takenAt: string;
  holders: Holder[];
  totalCounted: string;
  decimals: number;
  rarity: Trait[];
  traitCoverage: number;
  nftCount: number;
  credits: number;
  requests: number;
};
export type Options = { exclude?: string[]; pools?: string[]; client?: Rpc; labels?: Record<string, string> };
export class Rpc {
  credits = 0;
  requests = 0;
  private started = Date.now();
  onUsage?: (credits: number, requests: number) => Promise<void>;
  constructor(
    private transport: typeof fetch = fetch,
    private sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)),
  ) {}
  checkDeadline() {
    if (Date.now() - this.started > 210000)
      throw new Error("Snapshot exceeded the synchronous time budget. No partial snapshot was published.");
  }
  async call<T>(method: string, params: unknown): Promise<T> {
    if (
      ![
        "getSlot",
        "getTransaction",
        "getAccountInfo",
        "getMultipleAccounts",
        "getAssetsByGroup",
        "getProgramAccountsV2",
        "getProgramAccounts",
      ].includes(method)
    )
      throw new Error("Read-only RPC method required.");
    const key = process.env.HELIUS_API_KEY;
    if (!key) throw new Error("HELIUS_API_KEY is not configured.");
    for (let attempt = 0; attempt < 5; attempt++) {
      this.checkDeadline();

      const cost =
        method === "getAssetsByGroup" || method === "getProgramAccounts"
          ? 10
          : 1;
      const budget = Number(process.env.MAX_SNAPSHOT_CREDITS || 2000);
      if (
        !Number.isFinite(budget) ||
        budget < 1 ||
        this.credits + cost > budget
      )
        throw new Error(
          "Snapshot credit budget exceeded; no partial snapshot was published.",
        );
      this.credits += cost;
      this.requests++;
      await this.onUsage?.(this.credits, this.requests);
      let response: Response;
      try {
        response = await this.transport(
          `https://mainnet.helius-rpc.com/?api-key=${encodeURIComponent(key)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              jsonrpc: "2.0",
              id: this.requests,
              method,
              params,
            }),
            signal: AbortSignal.timeout(25000),
          },
        );
      } catch {
        throw new Error(
          "Helius is unavailable or timed out. Please retry later.",
        );
      }
      if (response.status === 429 || response.status >= 500) {
        if (attempt === 4)
          throw new Error(
            "Helius is rate limited or unavailable. Please retry later.",
          );
        const retry = response.headers.get("retry-after");
        const seconds = Number(retry);
        const date = retry ? Date.parse(retry) : NaN;
        const delay = retry
          ? Number.isFinite(seconds)
            ? seconds * 1000
            : date - Date.now()
          : 0;
        await this.sleep(
          Math.min(
            30000,
            Math.max(delay || 0, 500 * 2 ** attempt + Math.random() * 250),
          ),
        );
        continue;
      }
      if (!response.ok)
        throw new Error(`Helius request failed (HTTP ${response.status}).`);
      let body;
      try {
        body = await response.json();
      } catch {
        throw new Error("Helius returned an unreadable response. Please retry later.");
      }
      if (body.error) {
        if (body.error.code === 429 && attempt < 4) {
          await this.sleep(500 * 2 ** attempt);
          continue;
        }
        const code = Number.isSafeInteger(body.error.code) ? body.error.code : "unknown";
        throw new Error(`Helius RPC failed (code ${code}).`);
      }
      if (body.result === undefined)
        throw new Error("Helius returned an incomplete response.");
      return body.result as T;
    }
    throw new Error("Helius retry limit reached.");
  }
}
function exclusions(o: Options) {
  return new Set<string>(
    [
      ...BURN,
      ...(o.exclude || []),
      ...(o.pools || []),
      ...(process.env.POOL_WALLETS || "").split(",").filter(Boolean),
    ].map(address),
  );
}
export function aggregate(
  balances: Map<string, bigint>,
  decimals: number,
): { holders: Holder[]; totalCounted: string } {
  const rows = [...balances.entries()]
    .filter(([, v]) => v > 0n)
    .sort((a, b) =>
      a[1] === b[1] ? a[0].localeCompare(b[0]) : a[1] > b[1] ? -1 : 1,
    );
  const total = rows.reduce((sum, [, n]) => sum + n, 0n);
  return {
    totalCounted: decimal(total, decimals),
    holders: rows.map(([wallet, n], i) => ({
      wallet,
      amount: decimal(n, decimals),
      pct: total ? Number((n * 100000000n) / total) / 1000000 : 0,
      rank: i + 1,
    })),
  };
}
const MARKETS: Record<string, string> = {
  M2mx93ekt1fmXSVkTrUL9xVFHkmME8HTUi5Cyc5aF7K: "Magic Eden M2",
  TSWAPaqyCSx2KABk68Shruf4rp7CxcNi8hAsbdwmHbN: "TensorSwap",
  hausS13jsjafwWwGqZTUQRmWyvyxn9EQpqMwV1PBBmk: "Metaplex Auction House",
};
async function listingSeller(assetId: string, escrow: string) {
  try {
    const response = await fetch("https://api-mainnet.magiceden.dev/v2/tokens/" + address(assetId) + "/listings", { redirect: "error", signal: AbortSignal.timeout(2500) });
    if (!response.ok) return;
    const listings = await response.json();
    if (!Array.isArray(listings)) return;
    const sellers = new Set<string>();
    for (const row of listings) {
      if (row.tokenMint !== assetId || row.tokenSize !== 1 || (row.expiry > 0 && row.expiry <= Date.now()/1000)) continue;
      sellers.add(address(row.seller));
    }
    const [seller] = sellers;
    if (sellers.size === 1 && seller !== escrow) return seller;
  } catch { /* Unknown seller: retain the escrow exclusion. */ }
}
type Asset = {
  interface?: string;
  id: string;
  burnt?: boolean;
  ownership: { owner: string };
  content?: {
    json_uri?: string;
    metadata?: { attributes?: unknown };
  };
};
function validTraits(value: unknown): { trait_type: string; value: string | number | boolean }[] {
  if (!Array.isArray(value)) return [];
  return value.filter((a) => a !== null && typeof a === "object" &&
    typeof a.trait_type === "string" &&
    (["string", "boolean"].includes(typeof a.value) ||
      (typeof a.value === "number" && Number.isFinite(a.value))));
}
// Fetch metadata only from fixed public gateways; never arbitrary project-controlled hosts.
// Redirects are rejected, response size and request concurrency are bounded.
async function hydrateTraits(assets: Asset[], rpc: Rpc) {
  let next = 0;
  await Promise.all(
    Array.from({ length: 16 }, async () => {
      while (next < assets.length) {
        rpc.checkDeadline();
        const asset = assets[next++];
        if (validTraits(asset.content?.metadata?.attributes).length) continue;
        const uri = asset.content?.json_uri;
        if (!uri) continue;
        try {
          const url = new URL(
            uri.startsWith("ipfs://")
              ? `https://ipfs.io/ipfs/${uri.slice(7).replace(/^ipfs\//, "")}`
              : uri,
          );
          if (
            url.protocol !== "https:" ||
            !["arweave.net", "ipfs.io"].includes(url.hostname) ||
            url.port ||
            url.username ||
            url.password
          )
            continue;
          const response = await fetch(url, {
            redirect: "error",
            signal: AbortSignal.timeout(4000),
          });
          if (!response.ok || !response.body) continue;
          const reader = response.body.getReader();
          let size = 0;
          const chunks: Uint8Array[] = [];
          try {
            for (;;) {
              const part = await reader.read();
              if (part.done) break;
              size += part.value.length;
              if (size > 1048576) throw new Error("Metadata too large");
              chunks.push(part.value);
            }
          } finally {
            await reader.cancel();
          }
          const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
          if (Array.isArray(data.attributes) && asset.content) {
            asset.content.metadata = {
              ...asset.content.metadata,
              attributes: data.attributes.filter(
                (a: unknown) =>
                  typeof a === "object" &&
                  a !== null &&
                  "trait_type" in a &&
                  "value" in a,
              ),
            };
          }
        } catch {
          /* Missing, invalid, or unavailable traits are reflected in coverage. */
        }
      }
    }),
  );
}
export async function snapshotNft(
  collection: string,
  o: Options = {},
): Promise<Snapshot> {
  collection = address(collection);
  const rpc = o.client || new Rpc(),
    excluded = exclusions(o),
    balances = new Map<string, bigint>(),
    seen = new Set<string>();
  const slot = await rpc.call<number>("getSlot", [{ commitment: "finalized" }]);
  const excludedAmounts = new Map<string, bigint>([...excluded].map(wallet => [wallet, 0n]));
  const checkedCoreOwners = new Set<string>();
  const markets = new Map<string, string>();
  const corePools = new Map<string, string>();
  let traitCoverage = 0,
    nftCount = 0;
  const traits = new Map<
    string,
    { trait: string; value: string; count: number }
  >();
  for (let page = 1; ; page++) {
    if (page > 10000) throw new Error("Collection pagination limit exceeded.");
    const result = await rpc.call<{ items: Asset[]; errors?: unknown[] }>(
      "getAssetsByGroup",
      { groupKey: "collection", groupValue: collection, page, limit: 1000 },
    );
    if (!Array.isArray(result.items) || result.errors?.length)
      throw new Error("Helius returned incomplete collection data.");
    if (result.items.length === 0) break;
    if (result.items.some((asset) => !asset || typeof asset.id !== "string" || !asset.id.trim()))
      throw new Error("Missing asset identifier; refusing an incomplete snapshot.");
    const coreOwners = [...new Set(result.items.filter(asset => asset.interface && !asset.burnt).map(asset => address(asset.ownership.owner)))].filter(wallet => !checkedCoreOwners.has(wallet));
    if (coreOwners.length) {
      const authorities = await poolAuthorities();
      for (let offset = 0; offset < coreOwners.length; offset += 100) {
        const batch = coreOwners.slice(offset, offset + 100);
        const accounts = await rpc.call<{ value: ({ owner: string } | null)[] }>("getMultipleAccounts", [batch, { encoding: "base64", dataSlice: { offset: 0, length: 0 }, commitment: "finalized", minContextSlot: slot }]);
        if (accounts.value?.length !== batch.length) throw new Error("Incomplete Core owner lookup.");
        batch.forEach((wallet, index) => {
          checkedCoreOwners.add(wallet);
          const program = authorities.get(wallet) || accounts.value[index]?.owner;
          const market = MARKETS[wallet] || (program && MARKETS[program]);
          if (market) {
            markets.set(wallet, market);
            excluded.add(wallet);
            if (!excludedAmounts.has(wallet)) excludedAmounts.set(wallet, 0n);
          }
          if (program && POOL_PROGRAMS[program]) {
            corePools.set(wallet, POOL_PROGRAMS[program]);
            excluded.add(wallet);
          }
        });
      }
    }
    await hydrateTraits(result.items, rpc);
    let fresh = 0;
    for (const asset of result.items) {
      if (seen.has(asset.id)) continue;
      seen.add(asset.id);
      fresh++;
      if (asset.burnt) continue;
      let owner: string = address(asset.ownership.owner);
      if (markets.has(owner)) {
        rpc.checkDeadline();
        owner = await listingSeller(asset.id, owner) || owner;
      }
      if (excluded.has(owner)) {
        excludedAmounts.set(owner, (excludedAmounts.get(owner) || 0n) + 1n);
        continue;
      }
      balances.set(owner, (balances.get(owner) || 0n) + 1n);
      nftCount++;
      const attributes = validTraits(asset.content?.metadata?.attributes);
      if (attributes?.length) {
        traitCoverage++;
        const unique = new Set<string>();
        for (const a of attributes) {
          if (
            typeof a.trait_type !== "string" ||
            !["string", "number", "boolean"].includes(typeof a.value)
          )
            continue;
          const value = String(a.value),
            key = JSON.stringify([a.trait_type, value]);
          if (unique.has(key)) continue;
          unique.add(key);
          const old = traits.get(key);
          traits.set(key, {
            trait: a.trait_type,
            value,
            count: (old?.count || 0) + 1,
          });
        }
      }
    }
    if (!fresh)
      throw new Error("Helius repeated a collection page; snapshot stopped.");
  }
  const rarity = [...traits.values()]
    .map((t) => ({
      ...t,
      frequency: traitCoverage ? (t.count / traitCoverage) * 100 : 0,
      rarity: traitCoverage / t.count,
    }))
    .sort((a, b) => b.rarity - a.rarity);
  return {
    exclusions: [...excludedAmounts].map(([wallet, amount]) => ({ wallet, amount: amount.toString(), label: BURN.includes(wallet) ? "Burn" : markets.has(wallet) ? "Marketplace escrow" : corePools.has(wallet) ? "Pool" : o.labels?.[wallet] || "Excluded", reason: BURN.includes(wallet) ? "Standard burn address" : markets.get(wallet) || corePools.get(wallet) || "Project or global exclusion list" })),
    slot,
    endSlot: await rpc.call<number>("getSlot", [{ commitment: "finalized" }]),
    takenAt: new Date().toISOString(),
    ...aggregate(balances, 0),
    decimals: 0,
    rarity,
    traitCoverage,
    nftCount,
    credits: rpc.credits,
    requests: rpc.requests,
  };
}
type Account = {
  pubkey: string;
  account: {
    data: {
      parsed?: {
        type: string;
        info: {
          mint: string;
          owner: string;
          tokenAmount: { amount: string; decimals: number };
        };
      };
    };
  };
};
export async function snapshotToken(
  mint: string,
  o: Options = {},
): Promise<Snapshot> {
  mint = address(mint);
  const rpc = o.client || new Rpc(),
    excluded = exclusions(o),
    balances = new Map<string, bigint>(),
    seen = new Set<string>(),
    cursors = new Set<string>();
  const info = await rpc.call<{
    context: { slot: number };
    value: null | {
      owner: string;
      data: { parsed?: { type: string; info: { decimals: number } } };
    };
  }>("getAccountInfo", [
    mint,
    { encoding: "jsonParsed", commitment: "finalized" },
  ]);
  if (
    !info.value ||
    ![TOKEN, TOKEN_2022].includes(info.value.owner) ||
    info.value.data.parsed?.type !== "mint"
  )
    throw new Error("Address is not an SPL Token or Token-2022 mint.");
  const decimals = info.value.data.parsed.info.decimals;
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 255)
    throw new Error("Invalid mint decimals.");
  let paginationKey: string | null = null;
  do {
    const result: { accounts: Account[]; paginationKey: string | null } =
      await rpc.call("getProgramAccountsV2", [
        info.value.owner,
        {
          encoding: "jsonParsed",
          commitment: "finalized",
          minContextSlot: info.context.slot,
          filters: [
            { memcmp: { offset: 0, bytes: mint } },
            ...(info.value.owner === TOKEN ? [{ dataSize: 165 }] : []),
          ],
          limit: 1000,
          ...(paginationKey ? { paginationKey } : {}),
        },
      ]);
    if (!Array.isArray(result.accounts))
      throw new Error("Helius returned invalid token accounts.");
    const cursor = result.paginationKey;
    if (cursor !== null && (typeof cursor !== "string" || !cursor.trim()))
      throw new Error("Invalid pagination cursor; refusing an incomplete snapshot.");
    for (const a of result.accounts) {
      if (!a || typeof a.pubkey !== "string" || !a.pubkey.trim())
        throw new Error("Missing account identifier; refusing an incomplete snapshot.");
      if (seen.has(a.pubkey)) continue;
      seen.add(a.pubkey);
      const parsed = a.account.data.parsed;
      if (parsed?.type !== "account")
        throw new Error(
          "Unparsed token account; refusing an incomplete snapshot.",
        );
      const row = parsed.info;
      if (row.mint !== mint || row.tokenAmount.decimals !== decimals)
        throw new Error("Token account does not match mint.");
      const raw = row.tokenAmount.amount;
      if (typeof raw !== "string" || !/^[0-9]{1,20}$/.test(raw))
        throw new Error("Invalid raw token amount; refusing an incomplete snapshot.");
      const amount = BigInt(raw);
      if (amount > 18446744073709551615n)
        throw new Error("Invalid raw token amount; refusing an incomplete snapshot.");
      const owner = address(row.owner);
      if (amount > 0n)
        balances.set(owner, (balances.get(owner) || 0n) + amount);
    }
    paginationKey = cursor;
    if (paginationKey) {
      if (cursors.has(paginationKey))
        throw new Error("Helius repeated a pagination cursor.");
      cursors.add(paginationKey);
    }
  } while (paginationKey);
  const audit: ExcludedHolder[] = [...excluded].map(wallet => ({
    wallet, amount: decimal(balances.get(wallet) || 0n, decimals),
    label: BURN.includes(wallet) ? "Burn" : o.labels?.[wallet] || "Excluded",
    reason: BURN.includes(wallet) ? "Standard burn address" : "Project or global exclusion list",
  }));
  const authorities = await poolAuthorities();
  const programs = new Map<string, string | undefined>();
  const parents = new Map<string, string>();
  let pending = [...balances.keys()];
  while (pending.length) {
    const next = new Set<string>();
    for (let offset = 0; offset < pending.length; offset += 100) {
      const batch = pending.slice(offset, offset + 100);
      const config = { commitment: "finalized", minContextSlot: info.context.slot };
      const accounts = await rpc.call<{ value: ({ owner: string } | null)[] }>("getMultipleAccounts", [batch, { ...config, encoding: "base64", dataSlice: { offset: 0, length: 0 } }]);
      if (accounts.value?.length !== batch.length) throw new Error("Incomplete pool detection response; snapshot stopped.");
      const tokenAccounts: string[] = [];
      batch.forEach((wallet, i) => {
        const account = accounts.value[i];
        if (account !== null && !account?.owner) throw new Error("Invalid owner program response.");
        programs.set(wallet, account?.owner);
        if (account?.owner === TOKEN || account?.owner === TOKEN_2022) tokenAccounts.push(wallet);
      });
      if (!tokenAccounts.length) continue;
      const parsed = await rpc.call<{value: ({owner: string; data: {parsed?: {type: string; info: {owner: string}}}} | null)[]}>("getMultipleAccounts", [tokenAccounts, { ...config, encoding: "jsonParsed" }]);
      if (parsed.value?.length !== tokenAccounts.length) throw new Error("Incomplete token authority response.");
      tokenAccounts.forEach((wallet, i) => {
        const row = parsed.value[i];
        if (!row || row.owner !== programs.get(wallet) || !row.data.parsed) throw new Error("Unresolved token authority.");
        if (row.data.parsed.type !== "account") return;
        const parent = address(row.data.parsed.info.owner);
        if (parent === wallet) return;
        parents.set(wallet, parent);
        if (!programs.has(parent)) next.add(parent);
      });
    }
    pending = [...next].filter(wallet => !programs.has(wallet));
  }
  const resolved = new Map<string, bigint>();
  for (const [source, amount] of balances) {
    let wallet = source;
    const visited = new Set<string>();
    while (parents.has(wallet) && !excluded.has(wallet) && !authorities.has(wallet)) {
      if (visited.has(wallet)) throw new Error("Cyclic token authority chain.");
      visited.add(wallet);
      wallet = parents.get(wallet)!;
    }
    resolved.set(wallet, (resolved.get(wallet) || 0n) + amount);
  }
  balances.clear();
  for (const [wallet, amount] of resolved) {
      balances.set(wallet, amount);
      const owner = programs.get(wallet);
      const account = owner ? { owner } : null;
      const derivedProgram = authorities.get(wallet);
      const program = derivedProgram ? POOL_PROGRAMS[derivedProgram] : account ? POOL_PROGRAMS[account.owner] : undefined;
      const vault = account && account.owner !== TOKEN && account.owner !== TOKEN_2022 && account.owner !== BURN[0] && !PublicKey.isOnCurve(new PublicKey(wallet).toBytes()) && o.labels?.[wallet] !== "Count program vault";
      if (excluded.has(wallet) || program || vault) {
        const existing = audit.findIndex(row => row.wallet === wallet);
        if (existing >= 0) audit.splice(existing, 1);
        audit.push({ wallet, amount: decimal(balances.get(wallet)!, decimals), label: BURN.includes(wallet) ? "Burn" : program ? "Pool" : vault ? "Protocol/program vault" : o.labels?.[wallet] || "Excluded", reason: BURN.includes(wallet) ? "Standard burn address" : derivedProgram ? `Program-derived pool authority for ${program} (${derivedProgram})` : program ? `Owner account belongs to ${program} (${account!.owner})` : vault ? "Protocol/program vault owned by " + account!.owner : "Project or global exclusion list" });
        balances.delete(wallet);
      }
  }
  return {
    exclusions: audit,
    slot: info.context.slot,
    endSlot: await rpc.call<number>("getSlot", [{ commitment: "finalized" }]),
    takenAt: new Date().toISOString(),
    ...aggregate(balances, decimals),
    decimals,
    rarity: [],
    traitCoverage: 0,
    nftCount: 0,
    credits: rpc.credits,
    requests: rpc.requests,
  };
}
export function csv(snapshot: Snapshot) {
  return (
    "wallet,amount,pct,rank\r\n" +
    snapshot.holders
      .map((h) => [h.wallet, h.amount, h.pct, h.rank].join(","))
      .join("\r\n")
  );
}
