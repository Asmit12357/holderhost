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
// Matches vercel.json: midnight UTC daily. Hobby cron can start within the hour.
export function nextDailyUpdate(now: number, takenAt?: string) {
  const day = new Date(now); day.setUTCHours(0, 0, 0, 0);
  const start = day.getTime();
  const currentWindow = now < start + 3600000 && (!takenAt || Date.parse(takenAt) < start);
  return new Date(currentWindow ? start : start + 86400000).toISOString();
}
