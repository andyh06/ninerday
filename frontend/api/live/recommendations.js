// Update the public calendar before asking the fitted model to rank its current rows.
const calendar = "https://spmwoqrgyjilbivzodxw.supabase.co/functions/v1/d5-live-calendar";
const model = "https://n-a-testing--charlotte-events-d4-api.us-east.modal.run/live/recommendations";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!["GET", "POST"].includes(req.method)) return res.status(405).end();
  const body = JSON.stringify(req.method === "GET" ? {} : req.body);
  const headers = {"Content-Type":"application/json"};
  const key = process.env.LIVE_FEED_ANON_KEY;
  if (!key) return res.status(503).json({error:"Calendar unavailable"});
  try {
    const feed = await fetch(calendar, {method:"POST", body, headers:{...headers, Authorization:"Bearer "+key, apikey:key},
      signal:AbortSignal.timeout(28000)});
    if (!feed.ok) return res.status(feed.status === 422 ? 422 : 503).json({error:"Calendar request failed"});
    const listing = await feed.json();
    if (req.body?.source) return res.status(200).json(listing);
    try {
      const input = {...JSON.parse(body), as_of:listing.as_of};
      const ranked = await fetch(model, {method:"POST", body:JSON.stringify(input), headers, signal:AbortSignal.timeout(7000)});
      if (ranked.ok) {
        const result = await ranked.json();
        if (result.mode === "model" && Array.isArray(result.results)) return res.status(200).json(result);
      }
    } catch { /* Show current, date-ordered calendar results during a model outage. */ }
    return res.status(200).json(listing);
  } catch { return res.status(503).json({error:"Calendar temporarily unavailable"}); }
}
