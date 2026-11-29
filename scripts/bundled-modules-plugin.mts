import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";

// Records every module of node_modules that ends up in a bundle, so that
// scripts/third-party-notices.mjs lists the packages that really ship, not the ones installed.
// The list goes to dist/bundled-modules/<name>.json (not shipped: .vscodeignore is an allow list).
export const bundledModules = (name: string): Plugin => ({
  name: "romeo-bundled-modules",
  generateBundle(_options, bundle) {
    const ids = new Set<string>();
    for (const chunk of Object.values(bundle)) {
      if (chunk.type !== "chunk") continue;
      for (const id of Object.keys(chunk.modules)) {
        if (id.includes("/node_modules/")) ids.add(id.split("?")[0] ?? id);
      }
    }
    const dir = join("dist", "bundled-modules");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, `${name}.json`), JSON.stringify([...ids].sort(), null, 1) + "\n");
  },
});
