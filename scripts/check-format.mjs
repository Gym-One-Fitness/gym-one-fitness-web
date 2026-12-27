import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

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
let inspected = 0;

for (const file of files) {
  if (excludedPaths.has(file)) continue;
  let buffer;
  try {
    buffer = readFileSync(file);
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") {
      continue;
    }
    problems.push(`${file}: could not be read`);
    continue;
  }
  if (buffer.includes(0)) continue;
  inspected += 1;
  const content = buffer.toString("utf8");
  if (content.includes("\r")) problems.push(`${file}: CRLF line endings`);
  if (!content.endsWith("\n")) problems.push(`${file}: missing final newline`);
  if (content.endsWith("\n\n")) problems.push(`${file}: extra blank line at end`);
  content.split("\n").forEach((line, index) => {
    if (/[ \t]+$/.test(line)) problems.push(`${file}:${index + 1}: trailing whitespace`);
    if (/^[ ]*\t/.test(line)) problems.push(`${file}:${index + 1}: tab indentation`);
  });
}

if (problems.length > 0) {
  console.error("Formatting check failed:");
  for (const problem of problems.slice(0, 50)) console.error(`- ${problem}`);
  if (problems.length > 50) console.error(`- ... and ${problems.length - 50} more`);
  process.exit(1);
}

console.log(`Formatting check passed across ${inspected} repository text files.`);
