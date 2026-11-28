export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export type PaymentQuote = {
  id: string; plan: "founding" | "regular"; asset: "USDC" | "SOL";
  receiver: string; usd_cents: number; expected_amount_raw: string;
  sol_usd_price: string | null; price_at: string | null; created_at: string; expires_at: string;
};
type TokenBalance = { accountIndex: number; mint: string; owner?: string; uiTokenAmount: { amount: string; decimals: number } };
type Instruction = { programId?: string; parsed?: { type?: string; info?: { destination?: string; source?: string; lamports?: number; amount?: string; mint?: string; tokenAmount?: { amount: string; decimals: number } } } };
export type ParsedPaymentTransaction = {
  blockTime: number | null;
  transaction: { signatures: string[]; message: { accountKeys: { pubkey: string; signer: boolean }[]; instructions: Instruction[] } };
  meta: { err: unknown; preBalances: number[]; postBalances: number[]; preTokenBalances?: TokenBalance[]; postTokenBalances?: TokenBalance[]; innerInstructions?: { instructions: Instruction[] }[] } | null;
};
export function validSignature(value: string) {
  if (!/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(value)) return false;
  const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  let n = 0n; for (const c of value) n = n * 58n + BigInt(alphabet.indexOf(c));
  let bytes = 0; for (; n; n >>= 8n) bytes++;
  return bytes + (value.match(/^1*/)?.[0].length || 0) === 64;
}
export function expectedRaw(cents: number, asset: "USDC" | "SOL", priceMicros?: bigint) {
  if (!Number.isSafeInteger(cents) || cents <= 0) throw new Error("Invalid price");
  if (asset === "USDC") return (BigInt(cents) * 10000n).toString();
  if (!priceMicros || priceMicros <= 0n) throw new Error("SOL price unavailable");
  return ((BigInt(cents) * 10000000000000n + priceMicros - 1n) / priceMicros).toString();
}
// The caller must fetch this response with commitment=finalized. Never infer finality from a slot.
export function verifyPayment(tx: ParsedPaymentTransaction | null, quote: PaymentQuote, signature: string) {
  const pending = (reason: string) => ({ verified: false, reason });
  try {
    if (!tx || !tx.meta || tx.meta.err !== null) return pending("Transaction unavailable, not finalized, or unsuccessful.");
    if (tx.transaction.signatures[0] !== signature) return pending("Transaction signature mismatch.");
    if (!Number.isSafeInteger(tx.blockTime) || tx.blockTime! * 1000 < Date.parse(quote.created_at) - 60000 || tx.blockTime! * 1000 > Date.parse(quote.expires_at))
      return pending("Payment is outside the saved quote window.");
    const keys = tx.transaction.message.accountKeys, meta = tx.meta;
    const instructions = [...tx.transaction.message.instructions, ...(meta.innerInstructions || []).flatMap(row => row.instructions)];
    const expected = BigInt(quote.expected_amount_raw);
    let received = 0n, transferred = 0n;
    if (quote.asset === "SOL") {
      const index = keys.findIndex(key => key.pubkey === quote.receiver && !key.signer);
      if (index < 0 || !Number.isSafeInteger(meta.preBalances[index]) || !Number.isSafeInteger(meta.postBalances[index])) return pending("Recipient balance could not be safely verified.");
      received = BigInt(meta.postBalances[index]) - BigInt(meta.preBalances[index]);
      for (const ix of instructions) {
        const info = ix.parsed?.info;
        if (ix.programId === "11111111111111111111111111111111" && ix.parsed?.type === "transfer" && info?.destination === quote.receiver && info.source !== quote.receiver) {
          if (!Number.isSafeInteger(info.lamports) || info.lamports! <= 0) return pending("Transfer amount could not be safely verified.");
          transferred += BigInt(info.lamports!);
        }
      }
    } else {
      if (!meta.preTokenBalances || !meta.postTokenBalances) return pending("Token balances unavailable.");
      const destinations = new Set<string>();
      for (const post of meta.postTokenBalances.filter(b => b.mint === USDC_MINT && b.owner === quote.receiver)) {
        const pre = meta.preTokenBalances.find(b => b.accountIndex === post.accountIndex);
        if (post.uiTokenAmount.decimals !== 6 || (pre && (pre.owner !== quote.receiver || pre.mint !== USDC_MINT || pre.uiTokenAmount.decimals !== 6))) return pending("Token ownership changed or decimals do not match USDC.");
        received += BigInt(post.uiTokenAmount.amount) - BigInt(pre?.uiTokenAmount.amount || "0");
        destinations.add(keys[post.accountIndex].pubkey);
      }
      // Closed recipient accounts or outgoing transfers need manual review.
      if (meta.preTokenBalances.some(b => b.owner === quote.receiver && b.mint === USDC_MINT && !meta.postTokenBalances!.some(p => p.accountIndex === b.accountIndex))) return pending("Recipient token account closed in this transaction.");
      for (const ix of instructions) {
        const info = ix.parsed?.info;
        if (ix.programId !== TOKEN_PROGRAM || !info?.destination || !destinations.has(info.destination) || destinations.has(info.source || "")) continue;
        if (ix.parsed?.type === "transfer") transferred += BigInt(info.amount!);
        if (ix.parsed?.type === "transferChecked" && info.mint === USDC_MINT && info.tokenAmount?.decimals === 6) transferred += BigInt(info.tokenAmount.amount);
      }
    }
    if (received <= 0n || received !== transferred) return pending("A matching incoming transfer and net balance increase were not confirmed.");
    const matches = quote.asset === "USDC" ? received === expected : received * 100n >= expected * 97n && received * 100n <= expected * 103n;
    return matches ? { verified: true, reason: "Finalized transfer matches the saved recipient, asset and amount." } : pending("Amount does not match the saved quote.");
  } catch { return pending("Transaction details need manual review."); }
}
