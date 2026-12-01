import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// The public REST and EVM endpoints send no CORS headers, so the browser calls
// same origin paths. In dev and preview Vite forwards them. In production
// vercel.json and netlify.toml do the same.
const proxy = {
  "/lcd": { target: "https://api-testnet.qore.host", changeOrigin: true, rewrite: (p: string) => p.replace(/^\/lcd/, "") },
  "/evm": { target: "https://evm-testnet.qore.host", changeOrigin: true, rewrite: (p: string) => p.replace(/^\/evm/, "") },
};

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy },
  preview: { proxy },
});
