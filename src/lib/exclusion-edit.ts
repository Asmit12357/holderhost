import { address, BURN } from "./solana";
import type { Project } from "./db";
export type ExclusionEdit = { wallet: string; excluded: boolean; label: string };
export function editExclusion(project: Project, edit: ExclusionEdit) {
  const wallet = address(edit.wallet);
  if (BURN.includes(wallet)) throw new Error("Standard burn addresses are always excluded.");
  if (typeof edit.excluded !== "boolean" || !["", "Pool", "Exchange", "Team", "Burn"].includes(edit.label))
    throw new Error("Choose a valid exclusion and label.");
  const wallets = new Set(project.exclude_list);
  const labels = { ...project.exclusion_labels };
  if (edit.excluded) { wallets.add(wallet); labels[wallet] = edit.label || "Excluded"; }
  else { wallets.delete(wallet); delete labels[wallet]; }
  if (wallets.size > 500) throw new Error("Maximum 500 excluded addresses.");
  return { exclude_list: [...wallets], exclusion_labels: labels };
}
