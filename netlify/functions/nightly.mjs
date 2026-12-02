// Every night at about 9 pm India time: back up all data (30 copies kept) and send the WhatsApp summary if set up.
export default async () => {
  const base = process.env.URL || "https://ss-tradings-erp.netlify.app";
  const token = process.env.REPORT_TOKEN;
  if (!token) return new Response("REPORT_TOKEN not set", { status: 503 });
  try {
    const r = await fetch(`${base}/api/cron/nightly?token=${encodeURIComponent(token)}`, { headers: { "user-agent": "nightly" } });
    return new Response(await r.text(), { status: r.status });
  } catch (e) {
    return new Response(String(e), { status: 500 });
  }
};

export const config = { schedule: "30 15 * * *" };
