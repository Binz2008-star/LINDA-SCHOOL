import express from "express";
import { createServer } from "http";
import path from "path";
import { fileURLToPath } from "url";
import tutorHandler from "./tutor-handler.js";
import { familyRouterFromEnv } from "./family/runtime.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const server = createServer(app);

  // Keep AI calls server-side on both Vercel and the standalone Node runtime.
  app.all("/api/tutor", express.json({ limit: "16kb" }), (req, res, next) => {
    tutorHandler(req, res).catch(next);
  });

  // Optional, isolated family-account pilot. Never auto-migrate a database.
  app.use("/api/family", familyRouterFromEnv());

  // Serve static files from dist/public in production
  const staticPath =
    process.env.NODE_ENV === "production"
      ? path.resolve(__dirname, "public")
      : path.resolve(__dirname, "..", "dist", "public");

  app.use(express.static(staticPath));

  // Handle client-side routing - serve index.html for all routes
  app.get("*", (_req, res) => {
    res.sendFile(path.join(staticPath, "index.html"));
  });

  const port = process.env.PORT || 3000;

  server.listen(port, () => {
    console.log(`Server running on http://localhost:${port}/`);
  });
}

startServer().catch(console.error);
