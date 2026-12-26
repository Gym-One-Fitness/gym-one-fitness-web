import { defineConfig } from "orval";

export default defineConfig({
  gymOne: {
    input: "./openapi.json",
    output: {
      target: "./src/api/generated/account.ts",
      client: "fetch",
      mode: "single",
      override: {
        mutator: {
          path: "./src/api/mutator.ts",
          name: "apiFetch",
        },
      },
    },
  },
});
