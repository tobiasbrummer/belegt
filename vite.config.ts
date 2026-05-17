import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import type { IncomingMessage, ServerResponse } from "node:http";
import { handleAsk } from "./src/api/ask";
import { handleLocations } from "./src/api/locations";
import { handleLocationsReverse } from "./src/api/locations-reverse";
import { handleExplain } from "./src/api/explain";
import { handleLebenslage } from "./src/api/lebenslage";

// Vite-Middleware fuer /api/*. Keine separate Express-App noetig —
// die Keys (OPENROUTER/MISTRAL) landen nicht im Client-Bundle.
function apiPlugin() {
  return {
    name: "webcli-api",
    configureServer(server: { middlewares: { use: (path: string, fn: (req: IncomingMessage, res: ServerResponse, next: () => void) => void) => void } }) {
      server.middlewares.use("/api/ask", (req, res, next) => {
        if (req.method !== "POST") return next();
        void handleAsk(req, res);
      });
      server.middlewares.use("/api/locations/reverse", (req, res, next) => {
        if (req.method !== "GET") return next();
        void handleLocationsReverse(req, res);
      });
      server.middlewares.use("/api/locations", (req, res, next) => {
        if (req.method !== "GET") return next();
        void handleLocations(req, res);
      });
      server.middlewares.use("/api/explain", (req, res, next) => {
        if (req.method !== "POST") return next();
        void handleExplain(req, res);
      });
      server.middlewares.use("/api/lebenslage", (req, res, next) => {
        if (req.method !== "GET") return next();
        void handleLebenslage(req, res);
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), apiPlugin()],
  server: { port: 4324, host: true },
});
