import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { extname } from "node:path";

const allowedExtensions = new Set([
  ".ts",
  ".tsx",
  ".mjs",
  ".js",
  ".cjs",
  ".json",
  ".yml",
  ".yaml",
  ".md",
  ".css",
]);
const excludedPaths = new Set([
  "openapi.json",
  "package-lock.json",
  "src/api/generated/account.ts",
]);

let output;
try {
  output = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
    encoding: "utf8",
  });
} catch {
  console.error("Formatting check requires a Git checkout.");
  process.exit(2);
}

const files = output.split("\0").filter(Boolean);
const problems = [];

for (const file of files) {
  if (!allowedExtensions.has(extname(file)) || excludedPaths.has(file)) continue;
  const content = readFileSync(file, "utf8");
  if (content.includes("\r")) problems.push(`${file}: CRLF line endings`);
  if (!content.endsWith("\n")) problems.push(`${file}: missing final newline`);
  if (content.endsWith("\n\n")) problems.push(`${file}: extra blank line at end`);
  content.split("\n").forEach((line, index) => {
    if (/[ \t]+$/.test(line)) problems.push(`${file}:${index + 1}: trailing whitespace`);
    if (line.startsWith("\t")) problems.push(`${file}:${index + 1}: tab indentation`);
  });
}

if (problems.length > 0) {
  console.error("Formatting check failed:");
  for (const problem of problems.slice(0, 50)) console.error(`- ${problem}`);
  if (problems.length > 50) console.error(`- ... and ${problems.length - 50} more`);
  process.exit(1);
}

console.log(`Formatting check passed across ${files.length} repository files.`);
