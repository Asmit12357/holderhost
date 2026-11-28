export function localDate(value: string, timeZone?: string) {
  return new Date(value).toLocaleString("en-GB", {
    day: "numeric", month: "short", year: "numeric", hour: "numeric",
    minute: "2-digit", hour12: true, ...(timeZone ? { timeZone } : {}),
  }).replace(/\b(am|pm)\b/g, s => s.toUpperCase());
}
export function snapshotTime(value: string, now: number, timeZone?: string) {
  const minutes = Math.floor(Math.max(0, now - new Date(value).getTime()) / 60000);
  const hours = Math.floor(minutes / 60), days = Math.floor(hours / 24);
  const count = days || hours || minutes, unit = days ? "day" : hours ? "hour" : "minute";
  return `${localDate(value, timeZone)} · ${count ? `${count} ${unit}${count === 1 ? "" : "s"} ago` : "just now"}`;
}
