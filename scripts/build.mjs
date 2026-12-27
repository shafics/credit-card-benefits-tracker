import { build } from "esbuild";
import fs from "node:fs";
import { zipSync } from "fflate";
import { createHash } from "node:crypto";
import { z } from "zod";
import { schema } from "../src/engine.ts";
fs.writeFileSync(
  "examples/wallet.schema.json",
  JSON.stringify(z.toJSONSchema(schema, { unrepresentable: "any" }), null, 2) +
    "\n",
);
const skill = "skills/credit-card-benefits-tracker";
for (let path of ["dist", "release"]) {
  fs.rmSync(path, { force: true, recursive: true });
  fs.mkdirSync(path);
}
fs.mkdirSync("work", { recursive: true });
for (const k of ["app", "worker", "cli", "tests"]) {
  const node = ["cli", "tests"].includes(k);
  await build({
    entryPoints: [
      k === "tests"
        ? "scripts/test-api.ts"
        : "src/" + k + (k === "app" ? ".tsx" : ".ts"),
    ],
    outfile:
      k === "tests"
        ? "work/test.cjs"
        : k === "cli"
          ? "dist/cli/cards.cjs"
          : "dist/" + k + ".js",
    bundle: true,
    minify: true,
    target: "es2022",
    format: node ? "cjs" : "iife",
    platform: node ? "node" : "browser",
    jsx: "automatic",
    loader: { ".csv": "text" },
    plugins: [
      {
        name: "font",
        setup(b) {
          b.onResolve({ filter: /font\.woff2$/ }, () => ({
            path: "/skills/cards/font.woff2",
            external: true,
          }));
        },
      },
    ],
  });
}
const read = fs.readFileSync;
fs.copyFileSync("index.html", "dist/index.html");
fs.copyFileSync(
  "node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2",
  "dist/font.woff2",
);
if (fs.existsSync("docs/preview.png"))
  fs.copyFileSync("docs/preview.png", "dist/preview.png");
const version =
  process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA || "local";
fs.writeFileSync("dist/revision.txt", version);
let licenses = "";
for (const name of [
  "react",
  "react-dom",
  "scheduler",
  "lucide-react",
  "papaparse",
  "fflate",
  "zod",
  "@fontsource-variable/dm-sans",
]) {
  let p = "node_modules/" + name + "/";
  licenses +=
    name +
    "\n" +
    read(p + fs.readdirSync(p).find((k) => /^license/i.test(k)), "utf8") +
    "\n";
}
fs.writeFileSync("dist/notices.txt", licenses);
const files = (names) =>
  Object.fromEntries(names.map((x) => [x, new Uint8Array(read(x))]));
let sums = "";
function zip(file, map) {
  const blob = zipSync(map, { level: 7, mtime: new Date(2024, 0, 1) });
  fs.writeFileSync("release/" + file, blob);
  sums += createHash("sha256").update(blob).digest("hex") + "  " + file + "\n";
}
const docs = files([
  "LICENSE",
  ...[
    "README.md",
    "PRIVACY.md",
    "docs/documents.md",
    "docs/family.md",
    "docs/outcomes.md",
    "docs/billing.md",
    "docs/hosting.md",
    "docs/import.md",
    "docs/methods.md",
  ].filter((x) => fs.existsSync(x)),
]);
const samples = files([
  "examples/wallet.schema.json",
  "examples/household.json",
  "examples/activity.csv",
  "examples/template.csv",
  "catalog.json",
]);
const cli = {
  ...docs,
  ...samples,
  "cards.cjs": read("dist/cli/cards.cjs"),
  "notices.txt": read("dist/notices.txt"),
};
zip("cards-cli.zip", cli);
zip("examples.zip", samples);
zip("cards-offline.zip", {
  ...docs,
  ...samples,
  ...files([
    "scripts/serve.mjs",
    "scripts/documents.mjs",
    "vercel.json",
    ...fs
      .readdirSync("dist")
      .filter((x) => x !== "cli")
      .sort()
      .map((x) => "dist/" + x),
  ]),
});
if (fs.existsSync(skill + "/SKILL.md"))
  zip("credit-card-benefits-tracker-skill.zip", {
    "credit-card-benefits-tracker": {
      "SKILL.md": read(skill + "/SKILL.md"),
      scripts: cli,
    },
  });
fs.writeFileSync("release/SHA256SUMS.txt", sums);
