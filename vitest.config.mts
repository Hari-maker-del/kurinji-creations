import { defineConfig } from "vitest/config";
import path from "node:path";
export default defineConfig({ resolve: { alias: { "@": path.resolve("src"), "server-only": path.resolve("tests/unit/empty.ts") } }, test: { include: ["tests/{unit,db}/**/*.test.ts"], testTimeout: 20000 } });
