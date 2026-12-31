import { bindings, defineConfig, defineWorker } from "cf/config";

export default defineConfig({
  accountId: "0af9e0921b880657d84a6c07307f8aef",
  worker: defineWorker({
    name: "finlandspends",
    entrypoint: "./src/worker.ts",
    compatibilityDate: "2026-12-25",
    domains: ["finlandspends.com", "www.finlandspends.com"],
    workersDev: false,
    previewUrls: false,
    cache: { enabled: true },
    observability: {
      enabled: true,
      traces: { enabled: true, headSamplingRate: 0.1 },
    },
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: [
        "/*",
        "!/assets/*",
        "!/og/*",
        "!/favicon.svg",
        "!/manifest.webmanifest",
      ],
    },
    env: {
      ASSETS: bindings.assets(),
    },
  }),
});
