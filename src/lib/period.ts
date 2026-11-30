import { addDays, monthStart, todayIST } from "./format";

export const RANGES = [
  ["month", "This month"], ["last", "Last month"], ["3m", "3 months"], ["fy", "This year"],
] as const;

export type Period = { range: string; from: string; to: string; prevFrom: string; prevTo: string; label: string };

const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000) + 1;

/** Turns ?range= or ?from=&to= into the period being viewed and the equally long period just before it. */
export function resolvePeriod(sp: { range?: string; from?: string; to?: string }): Period {
  const today = todayIST();
  let from = monthStart(today);
  let to = today;
  let range = sp.range ?? "month";
  const ok = (d?: string) => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d);
  if (ok(sp.from) && ok(sp.to)) {
    from = sp.from!; to = sp.to!; range = "custom";
  } else if (range === "last") {
    const end = addDays(monthStart(today), -1);
    from = monthStart(end); to = end;
  } else if (range === "3m") {
    const m = new Date(today + "T00:00:00Z");
    m.setUTCMonth(m.getUTCMonth() - 2);
    from = monthStart(m.toISOString().slice(0, 10));
  } else if (range === "fy") {
    const y = Number(today.slice(0, 4));
    from = `${Number(today.slice(5, 7)) >= 4 ? y : y - 1}-04-01`;
  } else range = "month";
  if (from > to) [from, to] = [to, from];
  const n = days(from, to);
  const prevTo = addDays(from, -1);
  const prevFrom = addDays(prevTo, -(n - 1));
  return { range, from, to, prevFrom, prevTo, label: `${n} days` };
}
