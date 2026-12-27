// Optional offline helper. No server, uploads or implicit filesystem writes.
import { spawnSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
const path = process.argv[2];
const pdf = /\.pdf$/i.test(path || "");
function stop(reason) {
  console.error(reason);
  process.exit(1);
}
if (
  process.argv.length !== 3 ||
  (!pdf && !/\.(png|jpe?g|webp|tiff?)$/i.test(path))
)
  stop(
    "Use node scripts/documents.mjs <file.pdf|image.png|photo.jpg> on a trusted local file.",
  );
let input;
try {
  const s = statSync(path);
  if (!s.isFile() || s.size > 5000000) throw Error();
  input = readFileSync(path);
} catch {
  stop("Choose a readable file under 5 MB.");
}
const command = pdf ? "pdftotext" : "tesseract";
const result = spawnSync(
  command,
  pdf ? ["-layout", "-", "-"] : ["stdin", "stdout", "-l", "eng", "--psm", "6"],
  { input, encoding: "utf8", maxBuffer: 1000000, timeout: 20000, shell: false },
);
if (result.error?.code === "ENOENT")
  stop("Install " + command + " locally before running this helper.");
if (result.status !== 0 || !result.stdout.trim())
  stop("No readable text. For scanned PDFs try an image of one page.");
// Output may be sensitive. Use a private terminal and review before pasting.
process.stdout.write(result.stdout);
