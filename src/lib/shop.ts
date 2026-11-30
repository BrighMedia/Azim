import { sql } from "./db";
import type { ShopInfo } from "./billing";

// Shop details almost never change, so each server keeps them for a minute instead of asking the database on every page.
let cached: { v: ShopInfo; at: number } | null = null;

export async function getShop(): Promise<ShopInfo> {
  if (cached && Date.now() - cached.at < 60_000) return cached.v;
  const [row] = await sql<{ value: ShopInfo }[]>`select value from app_settings where key='shop'`;
  const v = row?.value ?? { name: "S.S Tradings" };
  cached = { v, at: Date.now() };
  return v;
}
export function forgetShop() {
  cached = null;
}
