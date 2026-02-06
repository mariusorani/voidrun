import { Hono } from "hono";
import { cors } from "hono/cors";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import path from "path";
import { getTopScores, insertScore } from "./db.js";

const app = new Hono();

// CORS for local dev
app.use("*", cors());

// API routes
app.get("/api/health", (c) => {
  return c.json({ status: "ok" });
});

app.get("/api/leaderboard", (c) => {
  const rows = getTopScores(20);
  const scores = rows.map((row, i) => ({
    rank: i + 1,
    name: row.name,
    score: row.score,
    wave: row.wave,
    multiplier: row.multiplier,
    date: row.date,
  }));
  return c.json({ scores });
});

app.post("/api/scores", async (c) => {
  const body = await c.req.json();
  const { name, score, wave, maxMultiplier } = body;

  // Validate name: exactly 3 uppercase alphanumeric characters
  if (typeof name !== "string" || !/^[A-Z0-9 ]{3}$/.test(name)) {
    return c.json({ error: "Name must be exactly 3 characters" }, 400);
  }

  // Validate score: positive integer
  if (typeof score !== "number" || !Number.isInteger(score) || score <= 0) {
    return c.json({ error: "Score must be a positive integer" }, 400);
  }

  // Validate wave
  if (typeof wave !== "number" || !Number.isInteger(wave) || wave <= 0) {
    return c.json({ error: "Wave must be a positive integer" }, 400);
  }

  // Validate maxMultiplier
  if (typeof maxMultiplier !== "number" || maxMultiplier < 0) {
    return c.json({ error: "maxMultiplier must be a non-negative number" }, 400);
  }

  const rank = insertScore(name, score, wave, maxMultiplier);
  return c.json({ rank });
});

// Redirect /play to /play/ so the static files resolve correctly
app.get("/play", (c) => {
  return c.redirect("/play/");
});

// No-cache middleware for HTML pages (prevents stale JS references)
app.use("/play/*", async (c, next) => {
  await next();
  const url = new URL(c.req.url);
  // HTML pages and the root /play/ path: no cache
  if (url.pathname === "/play/" || url.pathname.endsWith(".html")) {
    c.header("Cache-Control", "no-cache, no-store, must-revalidate");
    c.header("Pragma", "no-cache");
    c.header("Expires", "0");
  }
  // Hashed assets (e.g. /play/assets/index-abc123.js): cache long
  else if (url.pathname.includes("/assets/")) {
    c.header("Cache-Control", "public, max-age=31536000, immutable");
  }
});

// Serve web build at /play/
app.use(
  "/play/*",
  serveStatic({
    root: path.relative(process.cwd(), path.resolve(import.meta.dirname ?? ".", "../../web/dist")),
    rewriteRequestPath: (p) => p.replace(/^\/play/, ""),
  })
);

// Serve landing page at /
app.use(
  "/*",
  serveStatic({
    root: path.relative(process.cwd(), path.resolve(import.meta.dirname ?? ".", "../../landing/dist")),
  })
);

const port = Number(process.env.PORT) || 8080;
console.log(`VOIDRUN API listening on http://localhost:${port}`);

serve({
  fetch: app.fetch,
  port,
});

export default app;
