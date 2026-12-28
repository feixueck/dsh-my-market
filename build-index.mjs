#!/usr/bin/env node
/** Regenerate index.json from plugins/ manifests + git facts. Usage: node build-index.mjs [--push-sha <40-hex>] */
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs"
import { execFileSync } from "node:child_process"

const REPO_URL = "https://github.com/feixueck/dsh-my-market.git"
const NPM_PLUGINS = { "dsh-super-kanban": "0.11.1" }
const COMMIT = process.argv.includes("--push-sha") ? process.argv[process.argv.indexOf("--push-sha") + 1] : null
const now = Math.floor(Date.now() / 1000)

/**
 * Git 索引源（git+https://...）不允许相对图标路径：dsh-plugin-market-index 的解析器要求
 * 绝对 HTTPS 或内联 data URL，否则整份索引被判为「格式无效」。图标都只有几百字节，
 * 直接内联成 data URL：任何索引源下都能显示，也不依赖 raw.githubusercontent / CDN 是否可达。
 */
function inlineIcon(dir) {
  const iconPath = `icons/${dir}.svg`
  if (!existsSync(iconPath)) return undefined
  return `data:image/svg+xml;base64,${readFileSync(iconPath).toString("base64")}`
}

const plugins = []
for (const dir of readdirSync("plugins")) {
  const pjPath = `plugins/${dir}/package.json`
  if (!existsSync(pjPath)) continue
  const pj = JSON.parse(readFileSync(pjPath, "utf8"))
  if (!/^\d+\.\d+\.\d+$/.test(pj.version)) throw new Error(`${pjPath}: version must be exact semver`)
  const ts = Number(execFileSync("git", ["log", "-1", "--format=%ct", "--", `plugins/${dir}`], { encoding: "utf8" }).trim())
  const icon = inlineIcon(dir)
  plugins.push({
    name: pj.name,
    ...(pj.description ? { description: pj.description.slice(0, 120) } : {}),
    ...(icon ? { icon } : {}),
    repository: { url: REPO_URL, directory: `plugins/${dir}` },
    metadata: { category: "productivity", keywords: pj.keywords ?? [] },
    versions: [{ version: pj.version, publishTimestamp: ts || now,
      source: COMMIT ? { type: "git", url: REPO_URL, commit: COMMIT, path: `plugins/${dir}` }
                     : { type: "git", url: REPO_URL, commit: "0".repeat(40), path: `plugins/${dir}` } }],
  })
}
for (const [name, version] of Object.entries(NPM_PLUGINS)) {
  plugins.push({ name, metadata: { category: "ai" }, versions: [{ version, publishTimestamp: now, source: { type: "npm", registry: "https://registry.npmmirror.com" } }] })
}
plugins.sort((a, b) => a.name.localeCompare(b.name))
const index = {
  format: 1,
  title: "Feixueck 的常用 DSH 插件市场",
  description: "个人常用插件统一分发：npm 源走 npmmirror 加速，Git 源钉 commit 子目录安装",
  metadata: { categories: { productivity: { title: "效率" }, ai: { title: "AI 增强" } } },
  plugins,
}
writeFileSync("index.json", JSON.stringify(index, null, 2) + "\n")
console.log(`index.json: ${plugins.length} plugins, commit ${COMMIT ?? "(placeholder)"}`)
