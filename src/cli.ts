import { recoverySummary } from "./recovery";
import { tools, defaults, calculate } from "./decisions";
import fs from "node:fs";
import { schema, brief, audit, day, catalogSchema, products } from "./engine";
import { demo, parseRows, html } from "./io";
const args = process.argv.slice(2),
  option = (s: string) =>
    args.includes(s) ? args[args.indexOf(s) + 1] : undefined;
function read(path?: string) {
  if (!path || fs.statSync(path).size > 12000000) throw Error();
  return fs.readFileSync(path, "utf8");
}
function run() {
  if (args[0] === "scenario") {
    const tool = tools.find((t) => t.id === args[1]);
    if (
      !tool ||
      (args.length !== 2 &&
        (args.length !== 4 || args[2] !== "--input" || !args[3]))
    )
      throw Error();
    let input = option("--input")
      ? JSON.parse(read(option("--input")))
      : defaults(tool);
    if (Object.keys(input).some((k) => !tool.fields.find((f) => f.key === k)))
      throw Error();
    return JSON.stringify(
      {
        scenario: tool.id,
        mode: option("--input") ? "user assumptions" : "synthetic example",
        ...calculate(tool, input),
      },
      null,
      2,
    );
  }
  if (args[0] === "tools")
    return JSON.stringify(
      tools.map((t) => ({ id: t.id, title: t.title, example: defaults(t) })),
      null,
      2,
    );

  if (args[0] === "validate") {
    let list = catalogSchema.parse(JSON.parse(read(args[1])));
    return JSON.stringify({
      rules: list.length,
      products: new Set(list.map((x) => x.product)).size,
    });
  }
  if (!["demo", "audit", "report", "recovery"].includes(args[0])) throw Error();
  const w =
    args[0] === "demo"
      ? demo()
      : schema.parse(JSON.parse(read(option("--wallet"))));
  if (option("--as-of")) w.asOf = day.parse(option("--as-of"));
  if (option("--csv")) {
    let a =
      w.accounts.find((a) => a.id === option("--account")) ||
      (!option("--account") && w.accounts.length === 1 ? w.accounts[0] : null);
    if (!a) throw Error();
    w.events.push(
      ...parseRows(
        read(option("--csv")),
        a,
        w.events,
        undefined,
        option("--sign"),
        option("--dates"),
      ).out,
    );
  }
  schema.parse(w);
  if (args[0] === "recovery") {
    const { cases, ...totals } = recoverySummary(w);
    return JSON.stringify(
      {
        asOf: w.asOf,
        units: "USD cents except roi in percent",
        ...totals,
        cases: cases.map(({ state, recovered, gap }) => ({
          state,
          recovered,
          gap,
        })),
      },
      null,
      2,
    );
  }
  if (args[0] === "report") {
    let list = audit(w).list,
      c = option("--case")
        ? list[Number(option("--case")) - 1]
        : list.find((c) => c.check);
    if (!c) throw Error();
    return html(c);
  }
  return JSON.stringify(brief(w), null, 2);
}
try {
  console.log(run());
} catch {
  console.error(
    "Check the wallet schema, USD CSV, dates, account or case. Commands: tools | scenario rebook [--input FILE] | demo | audit --wallet FILE [--csv FILE] | recovery --wallet FILE | validate FILE | report --wallet FILE --case N",
  );
  process.exitCode = 2;
}
