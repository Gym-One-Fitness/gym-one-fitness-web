import "server-only";

import { apiOrigin, parseServerEnv } from "@/config/env";

const ALLOWED_OPERATIONS = new Set(["/api/v1/account"]);

export async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  if (!ALLOWED_OPERATIONS.has(url)) {
    throw new Error("Unsupported API operation");
  }

  const env = parseServerEnv();
  const origin = apiOrigin(env);
  const target = new URL(url, origin);
  if (target.origin !== origin || target.pathname !== url) {
    throw new Error("Invalid API operation target");
  }

  const method = (options.method ?? "GET").toUpperCase();
  if (method !== "GET") {
    throw new Error("Unsupported API method");
  }

  const headers = new Headers(options.headers);
  if (!headers.has("Accept")) headers.set("Accept", "application/json");

  const response = await fetch(target, {
    ...options,
    method,
    headers,
    cache: "no-store",
    redirect: "error",
    signal: options.signal ?? AbortSignal.timeout(10_000),
  });

  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = undefined;
    }
  }

  return { data, status: response.status, headers: response.headers } as T;
}
