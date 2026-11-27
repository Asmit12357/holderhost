import { PublicKey } from "@solana/web3.js";
// Program IDs from the protocols' official source repositories.
export const POOL_PROGRAMS: Record<string, string> = {
  "675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8": "Raydium AMM v4",
  "CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C": "Raydium CPMM",
  "CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK": "Raydium CLMM",
  "whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc": "Orca Whirlpool",
  "LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo": "Meteora DLMM",
  "Eo7WjKq67rjJQSZxS6z3YkapzY3eMj6Xy8X5EQVn5UaB": "Meteora pools",
  "cpamdpZCGKUy5JxQXB4dcpGPiikHawvSWAd6mEn1sGG": "Meteora DAMM v2",
  "24Uqj9JCLxUeoC3hGfh5W3s9FM9uCHDS2SG3LYwBpyTi": "Meteora dynamic vault",
  "6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P": "pump.fun bonding curve",
  "pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA": "PumpSwap",
};

// These authorities can be system-owned or unallocated, so account.owner alone
// cannot identify them. Derive from verified program seeds, never wallet lists.
// https://github.com/raydium-io/raydium-amm/blob/master/program/src/processor.rs
// https://github.com/raydium-io/raydium-cp-swap/blob/master/programs/cp-swap/src/lib.rs
// https://github.com/MeteoraAg/damm-v2/blob/main/programs/cp-amm/src/const_pda.rs
export const POOL_AUTHORITY_SEEDS = [
  ["675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8", "amm authority"],
  ["CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C", "vault_and_lp_mint_auth_seed"],
  ["cpamdpZCGKUy5JxQXB4dcpGPiikHawvSWAd6mEn1sGG", "pool_authority"],
] as const;
export async function poolAuthorities() {
  return new Map(await Promise.all(POOL_AUTHORITY_SEEDS.map(async ([program, seed]) => {
    const [wallet] = await PublicKey.findProgramAddress([new TextEncoder().encode(seed)], new PublicKey(program));
    return [wallet.toBase58() as string, program] as const;
  })));
}
