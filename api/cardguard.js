import { get, put, del, head } from "@vercel/blob";
import { httpHandler, service } from "../server/service.mjs";
const allowed = ["https://depthfirst.dev"];
if (process.env.VERCEL_URL) allowed.push("https://" + process.env.VERCEL_URL);
export const space =
  process.env.VERCEL_ENV === "production" ? "live/" : "test/";
export const store = {
  async read(path) {
    // Read the object validator from storage before fetching the payload.
    // Transformed HTTP responses may have a different, weak ETag.
    let meta;
    try {
      meta = await head(space + path);
    } catch (e) {
      if (e.constructor.name === "BlobNotFoundError") return null;
      throw e;
    }
    if (!meta.etag) throw new Error("Missing storage validator");
    const item = await get(space + path, {
      access: "private",
      useCache: false,
    });
    if (!item || item.statusCode !== 200) return null;
    return { data: await new Response(item.stream).json(), etag: meta.etag };
  },
  async write(path, data, etag) {
    await put(space + path, JSON.stringify(data), {
      access: "private",
      contentType: "application/octet-stream",
      addRandomSuffix: false,
      ...(etag
        ? { ifMatch: etag, allowOverwrite: true }
        : { allowOverwrite: false }),
    });
  },
  async erase(path, etag) {
    await del(space + path, { ifMatch: etag });
  },
};
export const grants = JSON.parse(process.env.CARDGUARD_PRO_GRANTS || "{}");
export default httpHandler(service(store, fetch, Date.now, grants), allowed);
