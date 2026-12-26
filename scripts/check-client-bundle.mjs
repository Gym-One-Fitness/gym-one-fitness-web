import { existsSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import { join, relative } from "node:path";

const staticRoot = ".next/static";
if (!existsSync(staticRoot)) {
  console.error("No production client build found. Run npm run build first.");
  process.exit(2);
}

async function collectFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await collectFiles(fullPath)));
    else if (/\.(js|css|json|map)$/.test(entry.name)) files.push(fullPath);
  }
  return files;
}

async function readDotEnvValues() {
  const values = new Set();
  for (const file of [".env.local", ".env.example"]) {
    if (!existsSync(file)) continue;
    const source = await readFile(file, "utf8");
    for (const line of source.split(/\r?\n/)) {
      const match = /^(OIDC_CLIENT_SECRET|SESSION_KEY|SESSION_DATABASE_URL|SESSION_MIGRATION_DATABASE_URL)=(.*)$/.exec(
        line.trim(),
      );
      if (match && match[2].trim().length >= 8) values.add(match[2].trim());
    }
  }
  return values;
}

const sensitiveIdentifiers = [
  "OIDC_CLIENT_SECRET",
  "SESSION_KEY",
  "SESSION_DATABASE_URL",
  "SESSION_MIGRATION_DATABASE_URL",
  "web.sessions",
  "web.auth_transactions",
  "openid-client",
  "authorizationCodeGrant",
  "refreshTokenGrant",
  "EncryptJWT",
  "jwtDecrypt",
];

const secretValues = await readDotEnvValues();
for (const name of [
  "OIDC_CLIENT_SECRET",
  "SESSION_KEY",
  "SESSION_DATABASE_URL",
  "SESSION_MIGRATION_DATABASE_URL",
]) {
  const value = process.env[name];
  if (value && value.length >= 8) secretValues.add(value);
}

const markers = [...sensitiveIdentifiers, ...secretValues];
const files = await collectFiles(staticRoot);
const findings = [];

for (const file of files) {
  const content = await readFile(file, "utf8");
  for (const marker of markers) {
    if (content.includes(marker)) {
      findings.push(`${relative(process.cwd(), file)} matches a server-only marker`);
    }
  }
}

if (findings.length > 0) {
  console.error("Client bundle isolation check failed:");
  for (const finding of [...new Set(findings)].slice(0, 20)) console.error(`- ${finding}`);
  process.exit(1);
}

console.log(`Client bundle isolation check passed across ${files.length} static files.`);
