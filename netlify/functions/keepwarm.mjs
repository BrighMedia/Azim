// The first visit after the site has been idle can take 3+ seconds while the server wakes up.
// This pings it every 5 minutes so that does not happen during shop hours.
export default async () => {
  const base = process.env.URL || "https://ss-tradings-erp.netlify.app";
  try {
    await fetch(`${base}/api/ping`, { headers: { "user-agent": "keepwarm" } });
  } catch {
    // The next ping will try again.
  }
  return new Response("ok");
};

export const config = { schedule: "*/5 * * * *" };
