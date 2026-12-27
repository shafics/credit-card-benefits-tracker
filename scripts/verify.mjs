import { unzipSync } from "fflate";
import assert from "node:assert/strict";
import fs from "node:fs";
import { spawn, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
const dir = process.argv[2] || "release";
let files = fs
  .readFileSync(dir + "/SHA256SUMS.txt", "utf8")
  .trim()
  .split("\n");
assert.equal(files.length, 4);
const base = "work/unpacked/";
fs.mkdirSync(base, { recursive: true });
for (const row of files) {
  let [hash, key] = row.split("  ");
  assert.match(key, /^[a-z-]+\.zip$/);
  const data = fs.readFileSync(dir + "/" + key);
  assert.equal(createHash("sha256").update(data).digest("hex"), hash);
  const path = base + key.slice(0, -4);
  fs.rmSync(path, { recursive: true, force: true });
  for (const [k, b] of Object.entries(unzipSync(data))) {
    assert.ok(!k.includes("..") && !k.startsWith("/") && !k.includes("\\"));
    fs.mkdirSync(path + "/" + k.slice(0, k.lastIndexOf("/") + 1), {
      recursive: true,
    });
    if (!k.endsWith("/")) fs.writeFileSync(path + "/" + k, b);
  }
  console.log("Verified", key);
}
for (const folder of [
  "cards-cli",
  "credit-card-benefits-tracker-skill/credit-card-benefits-tracker/scripts",
]) {
  const data = JSON.parse(
    execFileSync(
      process.execPath,
      [
        "cards.cjs",
        "audit",
        "--wallet",
        "examples/household.json",
        "--csv",
        "examples/activity.csv",
      ],
      { cwd: base + folder },
    ),
  );
  const plan = JSON.parse(
    execFileSync(process.execPath, ["cards.cjs", "scenario", "rebook"], {
      cwd: base + folder,
    }),
  );
  assert.equal(plan.headline, "$220 worse");
  const outcomes = JSON.parse(
    execFileSync(
      process.execPath,
      [
        "cards.cjs",
        "recovery",
        "--wallet",
        "examples/household.json",
        "--csv",
        "examples/activity.csv",
      ],
      { cwd: base + folder },
    ),
  );
  assert.equal(outcomes.recovered, 0);
  assert.equal(outcomes.posted, 11500);
  assert.equal(data.totals.after, -6800);
  assert.equal(data.totals.check, 1000);
}
let skill = fs.readFileSync(
  base +
    "credit-card-benefits-tracker-skill/credit-card-benefits-tracker/SKILL.md",
  "utf8",
);
assert.match(
  skill,
  /^---\nname: credit-card-benefits-tracker\ndescription: .+\n---/,
);
const proc = spawn(process.execPath, ["scripts/serve.mjs"], {
  cwd: base + "cards-offline",
});
try {
  await wait(500);
  assert.equal(proc.exitCode, null);
  for (let path of [
    "",
    "/",
    "/app.css",
    "/app.js",
    "/worker.js",
    "/font.woff2",
  ]) {
    const r = await fetch("http://127.0.0.1:4328/skills/cards" + path);
    assert.equal(r.status, 200);
    assert.ok((await r.arrayBuffer()).byteLength > 100);
  }
  console.log("Clean offline app, CLI and skill passed");
} finally {
  proc.kill();
}
