import { z } from "zod";

function parseUrl(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

const httpUrl = z.string().refine((value) => {
  const url = parseUrl(value);
  return url !== null && (url.protocol === "http:" || url.protocol === "https:");
}, "Expected an http(s) URL");

function hasNoCredentials(url: URL) {
  return url.username === "" && url.password === "";
}

const originUrl = httpUrl.refine((value) => {
  const url = parseUrl(value);
  return url !== null && hasNoCredentials(url) && url.pathname === "/" && url.search === "" && url.hash === "";
}, "Expected an origin URL");

const issuerUrl = httpUrl.refine((value) => {
  const url = parseUrl(value);
  return url !== null && hasNoCredentials(url) && url.search === "" && url.hash === "";
}, "Expected an issuer URL");

const callbackUrl = (pathname: string) =>
  httpUrl.refine((value) => {
    const url = parseUrl(value);
    return (
      url !== null &&
      hasNoCredentials(url) &&
      url.pathname === pathname &&
      url.search === "" &&
      url.hash === ""
    );
  }, `Expected ${pathname}`);

const postgresUrl = z.string().refine((value) => {
  const url = parseUrl(value);
  return (
    url !== null &&
    (url.protocol === "postgres:" || url.protocol === "postgresql:") &&
    url.hostname !== "" &&
    url.pathname !== "" &&
    url.pathname !== "/" &&
    url.hash === ""
  );
}, "Expected a PostgreSQL URL");

const flag = z
  .enum(["true", "false"])
  .optional()
  .transform((value) => value === "true");

export const serverEnvSchema = z
  .object({
    API_ORIGIN: originUrl,
    OIDC_ISSUER: issuerUrl,
    OIDC_CLIENT_ID: z.string().trim().min(1, "Expected a client ID"),
    OIDC_REDIRECT_URI: callbackUrl("/oidc/callback"),
    OIDC_POST_LOGOUT_REDIRECT_URI: callbackUrl("/signed-out"),
    OIDC_CLIENT_SECRET: z.string().min(1, "Expected a client secret"),
    SESSION_KEY: z.string().min(32, "Expected at least 32 characters"),
    SESSION_DATABASE_URL: postgresUrl,
    WEB_PREVIEW_MODE: flag,
  })
  .superRefine((value, context) => {
    try {
      if (new URL(value.OIDC_REDIRECT_URI).origin !== new URL(value.OIDC_POST_LOGOUT_REDIRECT_URI).origin) {
        context.addIssue({
          code: "custom",
          path: ["OIDC_POST_LOGOUT_REDIRECT_URI"],
          message: "Callback origins must match",
        });
      }
    } catch {
      // Field-level URL validation reports invalid values.
    }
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

export function webOrigin(env: ServerEnv) {
  return new URL(env.OIDC_REDIRECT_URI).origin;
}

export function apiOrigin(env: ServerEnv) {
  return new URL(env.API_ORIGIN).origin;
}
