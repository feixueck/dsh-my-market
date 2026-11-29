import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

function getResolver() {
  const home = process.env.USERPROFILE || process.env.HOME || "C:/Users/kai";
  const candidates = [
    path.join(home, ".dsh", "profiles", "desktop", "package.json"),
    path.join(home, ".dsh", "profiles", "default", "package.json"),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return createRequire(c);
  }
  return createRequire(import.meta.url);
}

const req = getResolver();
const z = (await import(pathToFileURL(req.resolve("@deepseek-ai/schemastery")).href)).default;

const name = "headline-typewriter";
const inject = ["webServer"];
const CONFIG_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), "config.json");

const Config = z.object({
  enabled: z.boolean().default(true).description("启用首页标题打字机"),
  extraGroups: z.array(z.string().max(200)).default([]).description("额外标题，每行一条，多句用 | 分隔"),
});

function normalize(data) {
  const enabled = !data || typeof data.enabled !== "boolean" ? true : data.enabled;
  const split = (g) => Array.isArray(g)
    ? g.map((s) => String(s).trim()).filter(Boolean)
    : String(g).split("|").map((s) => s.trim()).filter(Boolean);
  let extraGroups = [];
  if (data && Array.isArray(data.extraGroups)) {
    extraGroups = data.extraGroups.map(split).filter((g) => g.length > 0);
  }
  return { enabled, extraGroups };
}

function readConfig() {
  try {
    if (fs.existsSync(CONFIG_FILE)) return normalize(JSON.parse(fs.readFileSync(CONFIG_FILE, "utf-8")));
  } catch (e) {}
  return { enabled: true, extraGroups: [] };
}

function writeConfig(data) {
  const out = normalize(data);
  out.updatedAt = Date.now();
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(out, null, 2), "utf-8");
  return out;
}

// DSH 配置（详情页表单）变更时，同步写入 config.json 供客户端读取
function syncFromDshConfig(config) {
  if (!config) return;
  const next = normalize(config);
  const cur = readConfig();
  if (cur.enabled !== next.enabled || JSON.stringify(cur.extraGroups) !== JSON.stringify(next.extraGroups)) {
    writeConfig(next);
  }
}

function apply(ctx, config) {
  syncFromDshConfig(config);
  ctx.effect(() => {
    return ctx.webServer.register({
      kind: "exact",
      path: "/headline-typewriter/api",
      handler: async (req, res) => {
        try {
          if (req.method === "GET") {
            res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-cache" });
            res.end(JSON.stringify({ ok: true, config: readConfig() }));
            return;
          }
          if (req.method === "POST") {
            let body = "";
            req.on("data", (c) => { body += c; });
            req.on("end", () => {
              try {
                const config = writeConfig(JSON.parse(body || "{}"));
                res.writeHead(200, { "Content-Type": "application/json" });
                res.end(JSON.stringify({ ok: true, config }));
              } catch (err) {
                res.writeHead(400, { "Content-Type": "application/json" });
                res.end(JSON.stringify({ ok: false, error: String(err) }));
              }
            });
            return;
          }
          res.writeHead(405, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: "Method not allowed" }));
        } catch (e) {
          res.writeHead(500, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: String(e) }));
        }
      },
    });
  }, "headline-typewriter: config API");
}

export { Config, name, inject, apply };
