import "server-only";

import { parseServerEnv, type ServerEnv } from "@/config/env";
import { SessionStore } from "./session-store";

let sharedStore: SessionStore | undefined;

export function getRuntimeEnv(): ServerEnv {
  return parseServerEnv();
}

export function getSessionStore(env: ServerEnv = getRuntimeEnv()): SessionStore {
  sharedStore ??= new SessionStore({
    connectionString: env.SESSION_DATABASE_URL,
    secret: env.SESSION_KEY,
  });
  return sharedStore;
}

export function resetSessionStoreForTests() {
  sharedStore = undefined;
}
