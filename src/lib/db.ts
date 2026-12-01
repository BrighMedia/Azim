import postgres from "postgres";

// One pool per server process. Numbers come back as JS numbers and dates as plain
// "YYYY-MM-DD" strings so nothing in the UI has to worry about time zones.
const g = globalThis as unknown as { __sql?: postgres.Sql };

export const sql: postgres.Sql =
  g.__sql ??
  (g.__sql = postgres(process.env.DATABASE_URL ?? "postgres://postgres@127.0.0.1:5433/sstrading", {
    max: 8, // pages run their queries side by side, so the pool needs room
    prepare: false, // required for the Supabase transaction pooler
    // Opening a connection to the database costs about a second (secure handshake across the world), so keep
    // connections for 5 minutes instead of 20 seconds. The keep-warm ping runs every 4 minutes.
    idle_timeout: 300,
    max_lifetime: 1800,
    connect_timeout: 15,
    keep_alive: 30,
    types: {
      numeric: { to: 1700, from: [1700], serialize: (x: unknown) => String(x), parse: (x: string) => Number(x) },
      bigint: { to: 20, from: [20], serialize: (x: unknown) => String(x), parse: (x: string) => Number(x) },
      date: { to: 1082, from: [1082], serialize: (x: unknown) => String(x), parse: (x: string) => x },
    },
  }));

export async function audit(actor: string, action: string, entity: string, entityId: string | number, detail?: unknown) {
  await sql`insert into audit_log (actor, action, entity, entity_id, detail)
            values (${actor}, ${action}, ${entity}, ${String(entityId)}, ${sql.json((detail ?? {}) as never)})`;
}
