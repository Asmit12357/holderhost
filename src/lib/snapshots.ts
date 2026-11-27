import "server-only";
import { db, checked, type Project } from "./db";
import { snapshotNft, snapshotToken, csv, Rpc } from "./solana";
export async function collect(
  project: Pick<Project, "type" | "address" | "exclude_list" | "exclusion_labels">,
  rpc = new Rpc(),
) {
  return project.type === "nft"
    ? snapshotNft(project.address, {
        exclude: project.exclude_list,
        labels: project.exclusion_labels,
        client: rpc,
      })
    : snapshotToken(project.address, {
        exclude: project.exclude_list,
        labels: project.exclusion_labels,
        client: rpc,
      });
}
export async function persist(project: Project, rpc = new Rpc()) {
  const result = await collect(project, rpc),
    client = db();
  const row = checked(
    await client
      .from("snapshots")
      .insert({
        project_id: project.id,
        exclusions: result.exclusions || [],
        slot: result.slot,
        end_slot: result.endSlot,
        taken_at: result.takenAt,
        holder_count: result.holders.length,
        total_counted: result.totalCounted,
        decimals: result.decimals,
        rarity: {
          traits: result.rarity,
          coverage: result.traitCoverage,
          total: result.nftCount,
        },
        credits: result.credits,
        request_count: result.requests,
      })
      .select("id")
      .single(),
  );
  if (!row) throw new Error("Snapshot could not be created.");
  const id = row.id,
    base = `${project.id}/${id}`;
  try {
    for (let offset = 0; offset < result.holders.length; offset += 500)
      checked(
        await client
          .from("holders")
          .insert(
            result.holders
              .slice(offset, offset + 500)
              .map((h) => ({ ...h, snapshot_id: id })),
          ),
      );
    checked(
      await client.storage
        .from("snapshots")
        .upload(`${base}.csv`, csv(result), { contentType: "text/csv" }),
    );
    checked(
      await client.storage
        .from("snapshots")
        .upload(`${base}.json`, JSON.stringify(result), {
          contentType: "application/json",
        }),
    );
    const published = checked(
      await client
        .from("snapshots")
        .update({
          status: "complete",
          csv_path: `${base}.csv`,
          json_path: `${base}.json`,
        })
        .eq("id", id).eq("status", "building")
        .select("id").single(),
    );
    if (!published || published.id !== id)
      throw new Error("Snapshot publication was not confirmed.");
    return { id, holderCount: result.holders.length, credits: result.credits };
  } catch (error) {
    // A lost publication response may hide a committed complete snapshot.
    // Delete exports only after confirming this row was still unpublished.
    const failed = await client.from("snapshots")
      .update({ status: "failed" }).eq("id", id).eq("status", "building")
      .select("id").maybeSingle();
    if (!failed.error && failed.data)
      await client.storage.from("snapshots").remove([`${base}.csv`, `${base}.json`]);
    throw error;
  }
}
