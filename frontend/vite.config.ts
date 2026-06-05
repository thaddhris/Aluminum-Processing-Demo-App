// Vite config — wired directly without @lovable.dev/vite-tanstack-config.
// The wrapper imported `lovable-tagger` (ESM) via CJS require, which breaks under
// Node 18 on deploy hosts. This config replicates what the wrapper did
// (tanstackStart + react + tailwind + tsconfigPaths) without that interop trap.
//
// TanStack Start is configured in SPA mode so `vite build` emits a static site
// to `dist/` (index.html + assets) that any static host can serve.
import { defineConfig, loadEnv, type Plugin } from "vite";
import path from "node:path";
import { File as BufferFile, Blob as BufferBlob } from "node:buffer";

// Polyfill globals that undici expects but Node 18 doesn't expose globally.
// `cheerio` (via @tanstack/start-plugin-core) and miniflare both pull in undici,
// whose top-level require fails on Node 18 with `ReferenceError: File is not defined`.
// node:buffer ships File since 18.13+, so we hoist it onto globalThis here.
if (typeof (globalThis as { File?: unknown }).File === "undefined") {
  (globalThis as { File: unknown }).File = BufferFile;
}
if (typeof (globalThis as { Blob?: unknown }).Blob === "undefined") {
  (globalThis as { Blob: unknown }).Blob = BufferBlob;
}

const ALLOWED_HOSTS = ["app-760cf1fd.iocompute.ai", "fmcg-poc.iocompute.ai"];

export default defineConfig(async ({ mode }) => {
  const { tanstackStart }          = await import("@tanstack/react-start/plugin/vite");
  const { default: react }         = await import("@vitejs/plugin-react");
  const { default: tailwindcss }   = await import("@tailwindcss/vite");
  const { default: tsConfigPaths } = await import("vite-tsconfig-paths");

  const plugins: Plugin[] = [
    tailwindcss(),
    tsConfigPaths({ projects: ["./tsconfig.json"] }),
    tanstackStart({
      importProtection: {
        behavior: "error",
        client: { files: ["**/server/**"], specifiers: ["server-only"] },
      },
      server: { entry: "server" },
      // Static-SPA mode: emit an index.html shell at the build root.
      spa: {
        enabled: true,
        maskPath: "/",
        prerender: { outputPath: "/index", crawlLinks: false },
      },
    }) as unknown as Plugin,
    react() as unknown as Plugin,
  ];

  const loadedEnv = loadEnv(mode, process.cwd(), "VITE_");
  const envDefine: Record<string, string> = {};
  for (const [k, v] of Object.entries(loadedEnv)) {
    envDefine[`import.meta.env.${k}`] = JSON.stringify(v);
  }

  return {
    define: envDefine,
    resolve: {
      alias: { "@": path.resolve(process.cwd(), "src") },
      dedupe: [
        "react",
        "react-dom",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
        "@tanstack/react-query",
        "@tanstack/query-core",
      ],
    },
    plugins,
    server: {
      host: "::",
      port: 8080,
      allowedHosts: ALLOWED_HOSTS,
    },
  };
});
