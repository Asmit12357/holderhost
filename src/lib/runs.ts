import "server-only";
import { randomUUID } from "node:crypto";
import { db, checked, type Project } from "./db";
import { collect, persist } from "./snapshots";
import { Rpc } from "./solana";
import { limit } from "./limits";
import { editExclusion, type ExclusionEdit } from "./exclusion-edit";
export class SnapshotSkipped extends Error {}
export async function runSnapshot(project: Project, edit?: ExclusionEdit, options: { daily?: boolean } = {}) {
  const client = db(),
    token = randomUUID();
  if (!options.daily) await limit(`snapshot:${project.id}`, 1, 60);
  if (
    !checked(
      await client.rpc("acquire_snapshot_lock", {
        p_project: project.id,
        p_token: token,
      }),
    )
  )
    throw new SnapshotSkipped(
      "A snapshot is already running. Interrupted runs unlock after 15 minutes.",
    );
  const rpc = new Rpc();
  let runId: string | undefined;
  let published: Awaited<ReturnType<typeof persist>> | undefined;
  try {
    // Read settings after acquiring the same lock used by exclusion edits.
    project = checked(await client.from("projects").select("*").eq("id", project.id).single()) as Project;
    if (options.daily) {
      if (project.refresh_schedule !== "daily") throw new SnapshotSkipped("Project is set to manual updates.");
      const day = new Date(); day.setUTCHours(0, 0, 0, 0);
      const existing = checked(await client.from("snapshots").select("id").eq("project_id", project.id).eq("status", "complete").gte("taken_at", day.toISOString()).limit(1).maybeSingle());
      if (existing) throw new SnapshotSkipped("A completed snapshot already exists for today (UTC).");
      await limit(`snapshot:${project.id}`, 1, 60);
    }
    if (edit) {
      const changes = editExclusion(project, edit);
      checked(await client.from("projects").update(changes).eq("id", project.id));
      project = { ...project, ...changes };
    }
    const row = checked(
      await client
        .from("snapshot_runs")
        .insert({ project_id: project.id, kind: options.daily ? "daily" : "snapshot" })
        .select("id")
        .single(),
    );
    if (!row) throw new Error("Could not record snapshot run.");
    runId = row.id;
    rpc.onUsage = async (credits, requests) => {
      checked(
        await client
          .from("snapshot_runs")
          .update({ credits, requests })
          .eq("id", row.id),
      );
    };
    const result = await persist(project, rpc);
    published = result;
    checked(
      await client
        .from("projects")
        .update({ last_error: null })
        .eq("id", project.id),
    );
    checked(
      await client
        .from("snapshot_runs")
        .update({
          status: "complete",
          credits: rpc.credits,
          requests: rpc.requests,
          finished_at: new Date().toISOString(),
        })
        .eq("id", runId),
    );
    return result;
  } catch (error) {
    if (error instanceof SnapshotSkipped) throw error;
    if (published) return {
      ...published,
      warning: "Snapshot published. Run bookkeeping needs reconciliation; inspect the completed snapshot before retrying.",
    };
    const message =
      error instanceof Error ? error.message : "Snapshot refresh failed.";
    await client
      .from("projects")
      .update({ last_error: message })
      .eq("id", project.id);
    if (runId)
      await client
        .from("snapshot_runs")
        .update({
          status: "failed",
          error: message,
          credits: rpc.credits,
          requests: rpc.requests,
          finished_at: new Date().toISOString(),
        })
        .eq("id", runId);
    throw error;
  } finally {
    await client
      .from("snapshot_locks")
      .delete()
      .eq("project_id", project.id)
      .eq("token", token);
  }
}
export async function runPreview(
  project: Pick<Project, "type" | "address" | "exclude_list">,
) {
  await limit("preview:global", 3, 300);
  const client = db(),
    rpc = new Rpc();
  const row = checked(
    await client
      .from("snapshot_runs")
      .insert({ kind: "preview" })
      .select("id")
      .single(),
  );
  if (!row) throw new Error("Could not record preview.");
  rpc.onUsage = async (credits, requests) => {
    checked(
      await client
        .from("snapshot_runs")
        .update({ credits, requests })
        .eq("id", row.id),
    );
  };
  try {
    const result = await collect(project, rpc);
    checked(
      await client
        .from("snapshot_runs")
        .update({
          status: "complete",
          credits: rpc.credits,
          requests: rpc.requests,
          finished_at: new Date().toISOString(),
        })
        .eq("id", row.id),
    );
    return result;
  } catch (error) {
    await client
      .from("snapshot_runs")
      .update({
        status: "failed",
        credits: rpc.credits,
        requests: rpc.requests,
        error: error instanceof Error ? error.message : "Preview failed.",
        finished_at: new Date().toISOString(),
      })
      .eq("id", row.id);
    throw error;
  }
}
