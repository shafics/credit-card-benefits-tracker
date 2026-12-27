import { list } from "@vercel/blob";
import { space, store, grants } from "./cardguard.js";
import { protect, unprotect, entitlement } from "../server/service.mjs";
import { checkOne, configured } from "../server/monitor.mjs";
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  if (
    req.method !== "GET" ||
    !configured() ||
    req.headers.authorization !== "Bearer " + process.env.CRON_SECRET
  ) {
    res.statusCode = 403;
    return res.end();
  }
  const stats = { checked: 0, removed: 0, expired: 0, failed: 0, skipped: 0 };
  let cursor;
  const start = Date.now();
  do {
    const page = await list({ prefix: space + "jobs/", limit: 12, cursor });
    cursor = page.cursor;
    await Promise.all(
      page.blobs.map(async (item) => {
        const filename = item.pathname.slice((space + "jobs/").length);
        if (!/^[0-9a-f]{64}\.json$/.test(filename)) return;
        try {
          const key = await checkOne({
            store,
            path: "wallets/" + filename,
            protect,
            unprotect,
            entitlement: (r, n, ref) =>
              entitlement(r, n, ref, grants).tier === "Pro",
          });
          stats[key]++;
        } catch {
          stats.failed++;
        }
      }),
    );
    if (cursor && Date.now() - start > 48000) {
      stats.failed++;
      break;
    }
  } while (cursor);
  res.statusCode = stats.failed ? 503 : 200;
  res.end(JSON.stringify(stats));
}
