import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import babel from "@rolldown/plugin-babel";
import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

// https://vite.dev/config/
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  plugins: [
    tailwindcss(),
    react(),
    babel({ presets: [reactCompilerPreset()] }),
  ],
  worker: {
    // The Sculta worker is an ES module that imports the prebuilt
    // `sculta.wasm` asset via `sculta-3d/sculta.wasm?url` — no WASM
    // plugin or extra config is needed for Vite to bundle both.
    format: "es",
  },
});
