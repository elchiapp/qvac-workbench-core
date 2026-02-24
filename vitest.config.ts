import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    globals: false,
  },
  resolve: {
    alias: {
      "@services": "./src/services",
      "@shared": "./src/shared",
      "@tui": "./src/tui",
    },
  },
});
