import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

process.env.XDG_CONFIG_HOME = resolve(".wrangler/demo/config");
process.env.WRANGLER_SEND_METRICS = "false";

// Only the local Wrangler process uses this entry. Leave the hosted worker intact.
const config = "dist/server/demo.json";
const worker = JSON.parse(readFileSync("dist/server/wrangler.json", "utf8"));
const db = worker.d1_databases.find(d => d.binding === "DB");
db.database_name = "hari-hara-local-demo";
db.migrations_dir = "../../drizzle";
worker.main = "demo.js";
writeFileSync(config, JSON.stringify(worker));
writeFileSync("dist/server/demo.js", `
import app from "./index.js";
export default {
  fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = request.headers.get("origin");
    if (url.hostname !== "127.0.0.1" || (origin && origin !== url.origin) ||
        request.headers.get("sec-fetch-site") === "cross-site") {
      return new Response("Local demo only", { status: 403 });
    }
    const local = new Request(request);
    local.headers.set("oai-authenticated-user-id", "local-demo");
    local.headers.set("oai-authenticated-user-email", "demo@example.invalid");
    return app.fetch(local, env, ctx);
  }
};
`);

function wrangler(...args) {
  const result = spawnSync(process.execPath, [
    "--import", "./scripts/sites-env.mjs", "./node_modules/wrangler/bin/wrangler.js",
    ...args, "--config", config, "--local", "--persist-to", ".wrangler/demo"
  ], { stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
wrangler("d1", "migrations", "apply", "DB");
wrangler("dev", "--ip", "127.0.0.1", "--port", process.env.DEMO_PORT || "8787", "--inspector-port", "0");
