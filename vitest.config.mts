import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL(".", import.meta.url)) }
  },
  test: {
    include: ["tests/**/*.test.ts"],
    // A zone far from UTC, so mixing up local days and UTC days fails a test.
    env: { TZ: "America/Los_Angeles" },
    setupFiles: ["tests/setup.ts"]
  }
});
