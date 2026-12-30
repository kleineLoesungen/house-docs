import { defineConfig, loadEnv } from "vite";

const DEFAULT_PORT = "8080";

export default defineConfig(({ mode }) => {
  // The same .env that `npm start` reads; the empty prefix includes variables without "VITE_".
  const port = loadEnv(mode, process.cwd(), "").PORT ?? DEFAULT_PORT;
  const apiServer = `http://127.0.0.1:${port}`;
  return {
    root: "src/web",
    build: { outDir: "../../dist", emptyOutDir: true, chunkSizeWarningLimit: 900 },
    // During development Vite serves the page and forwards data requests to `npm start`.
    server: {
      host: "127.0.0.1",
      proxy: { "/api": apiServer, "/files": apiServer },
    },
  };
});
