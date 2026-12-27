import { service, httpHandler } from "../server/service.mjs";
import { Problem } from "../server/providers.mjs";
const bridge = "https://bridge.simplefin.org";
export const fixtureCode = Buffer.from(
  bridge + "/simplefin/claim/syntheticToken",
).toString("base64");
export const sample = {
  accounts: [
    {
      id: "acct1",
      name: "Test account",
      currency: "USD",
      balance: "2222.22",
      transactions: [
        {
          posted: 1767326400,
          id: "row1",
          amount: "-23.45",
          description: "Sample Bakery",
          mcc: "5462",
        },
        {
          posted: 1767326400,
          id: "row2",
          amount: "4.50",
          description: "Adjustment",
        },
        { posted: 0, id: "row3", amount: "25.00", pending: true },
      ],
    },
  ],
  errors: ["Test provider warning"],
};
export function fakeStore() {
  const rows = new Map();
  return {
    rows,
    async read(path) {
      return structuredClone(rows.get(path));
    },
    async write(path, data, etag) {
      if ((rows.get(path)?.etag ?? null) !== etag)
        throw new Problem(409, "Conflict");
      rows.set(path, {
        data: structuredClone(data),
        etag: crypto.randomUUID(),
      });
    },
    async erase(path, etag) {
      if (rows.get(path)?.etag !== etag) throw new Problem(409, "Conflict");
      rows.delete(path);
    },
  };
}
export async function fixtureRequest(url, options) {
  if (options.redirect !== "error") throw Error();
  if (url.endsWith("/info/developers"))
    return new Response(
      Buffer.from(bridge + "/simplefin/claim/DEMO-fake").toString("base64"),
    );
  if (url.startsWith(bridge + "/simplefin/claim/") && options.method === "POST")
    return new Response(
      "https://fake:synthetic@bridge.simplefin.org/simplefin",
    );
  if (
    url.startsWith(bridge + "/simplefin/accounts?") &&
    options.headers.Authorization ===
      "Basic " + Buffer.from("fake:synthetic").toString("base64")
  )
    return Response.json(sample);
  if (url.includes("/gold/"))
    return new Response(
      "<p>Dining Credit, earn up to a maximum with Gold Card at Five Guys, Grubhub (including Seamless), and Wonder. Enrollment required.</p>",
    );
  return new Response("unavailable", { status: 503 });
}
export function gateway() {
  const data = fakeStore(),
    requests = [];
  const handle = httpHandler(service(data, fixtureRequest), [
    "http://127.0.0.1:4328",
  ]);
  return {
    data,
    requests,
    async route(route) {
      const req = route.request();
      requests.push(req.postData());
      let result;
      await handle(
        {
          method: req.method(),
          body: req.postDataJSON(),
          headers: req.headers(),
        },
        {
          setHeader() {},
          end(body) {
            result = {
              status: this.statusCode,
              contentType: "application/json",
              body,
            };
          },
        },
      );
      await route.fulfill(result);
    },
  };
}
