import { NextResponse } from "next/server";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Touches the server and the database so neither has gone to sleep. Called every few minutes by netlify/functions/keepwarm.mjs. */
export async function GET() {
  await sql`select 1`;
  return NextResponse.json({ ok: true });
}
