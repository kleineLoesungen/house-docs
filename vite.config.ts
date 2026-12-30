import { defineConfig } from "vite";

const API_SERVER = "http://127.0.0.1:8080";

export default defineConfig({
  root: "src/web",
  build: { outDir: "../../dist", emptyOutDir: true, chunkSizeWarningLimit: 900 },
  // During development Vite serves the page and forwards data requests to `npm start`.
  server: {
    host: "127.0.0.1",
    proxy: { "/api": API_SERVER, "/files": API_SERVER },
  },
});
