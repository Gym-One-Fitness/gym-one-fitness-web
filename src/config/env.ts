import { z } from "zod";

const httpUrl = z.string().refine((value) => {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}, "Expected an http(s) URL");

export const serverEnvSchema = z.object({
  API_ORIGIN: httpUrl,
  OIDC_ISSUER: httpUrl,
  OIDC_CLIENT_ID: z.string().trim().min(1, "Expected a client ID"),
  OIDC_REDIRECT_URI: httpUrl,
  OIDC_POST_LOGOUT_REDIRECT_URI: httpUrl,
  OIDC_CLIENT_SECRET: z.string().min(1, "Expected a client secret"),
  SESSION_KEY: z.string().min(32, "Expected at least 32 characters"),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

type EnvSource = Record<string, string | undefined>;

export function parseServerEnv(source: EnvSource = process.env): ServerEnv {
  const result = serverEnvSchema.safeParse(source);
  if (!result.success) {
    const names = Array.from(
      new Set(result.error.issues.map((issue) => String(issue.path[0] ?? "environment"))),
    ).sort();
    throw new Error(
      `Invalid server configuration: ${names.join(", ")}. Copy .env.example to .env.local and provide valid values.`,
    );
  }
  return result.data;
}
