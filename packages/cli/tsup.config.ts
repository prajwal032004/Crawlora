import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  target: "node20",
  clean: true,
  // Bundle the core engine so the published CLI is self-contained.
  noExternal: ["@sitelens/core"],
  external: ["playwright", "lighthouse", "chrome-launcher", "@axe-core/playwright"],
  banner: { js: "#!/usr/bin/env node" },
});
