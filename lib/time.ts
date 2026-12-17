const day = new Intl.DateTimeFormat("sk", { day: "numeric", month: "numeric" });
const clock = new Intl.DateTimeFormat("sk", { hour: "2-digit", minute: "2-digit" });

// Legacy requests have no recorded air time; showing nothing beats showing "Invalid Date".
export function when(timestamp: number | null, mode: "at" | "since" = "at"): string {
  if (timestamp === null || !Number.isFinite(timestamp)) return "";
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "";
  const today = new Date(Date.now());
  const sameDay = date.getFullYear() === today.getFullYear() && date.getMonth() === today.getMonth() && date.getDate() === today.getDate();
  if (mode === "since") return `od ${clock.format(date)}${sameDay ? "" : ` (${day.format(date)})`}`;
  return `${sameDay ? "dnes" : day.format(date)} o ${clock.format(date)}`;
}
