import { loadEnvConfig } from "@next/env";
import { mkdir, writeFile } from "node:fs/promises";
import { snapshotNft, snapshotToken } from "../src/lib/solana";
loadEnvConfig(process.cwd());
async function main() {
  if (!process.env.HELIUS_API_KEY)
    throw new Error(
      "BLOCKED: HELIUS_API_KEY is missing. No mainnet results have been generated.",
    );
  const cases = [
    {
      name: "Okay Bears",
      address: "3saAedkM9o5g1u5DCqsuMZuC4GRqPB4TuMkvSsSVvGQ3",
      run: snapshotNft,
    },
    {
      name: "SLERF",
      address: "9999FVbjHioTcoJpoBiSjpxHW6xEn3witVuXKqBh2RFQ",
      run: snapshotToken,
    },
  ];
  await mkdir("work", { recursive: true });
  for (const c of cases) {
    const result = await c.run(c.address);
    if (!result.holders.length)
      throw new Error(
        `${c.name}: returned zero counted holders; manual investigation required.`,
      );
    const report = {
      name: c.name,
      address: c.address,
      network: "mainnet-beta",
      takenAt: result.takenAt,
      slot: result.slot,
      endSlot: result.endSlot,
      holderCount: result.holders.length,
      totalCounted: result.totalCounted,
      decimals: result.decimals,
      traitCoverage: result.traitCoverage,
      nftCount: result.nftCount,
      credits: result.credits,
      requests: result.requests,
    };
    await writeFile(
      `work/${c.name.replaceAll(" ", "-").toLowerCase()}-mainnet.json`,
      JSON.stringify(report, null, 2),
    );
    console.log(JSON.stringify(report, null, 2));
  }
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : "Mainnet validation failed.");
  process.exitCode = 1;
});
