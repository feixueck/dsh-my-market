# dsh-my-market

个人 DSH 插件市场：DeepSeek Harness「发现」页的私人索引源。

**索引 URL（各设备添加这一个即可）**：
`https://raw.githubusercontent.com/feixueck/dsh-my-market/main/index.json`

## 结构
- `index.json` — format-1 索引（DSH 发现页直接消费）
- `plugins/<name>/` — 插件源码（Git 源安装 = 克隆本仓库钉 commit + path 子目录）
- `icons/` — 插件图标
- `build-index.mjs` — 重新生成索引：`node build-index.mjs`

## 发版流程
1. 改 `plugins/<name>/` 里的代码，`package.json` 版本 +0.0.1
2. `git add -A && git commit` 后拿到新 commit SHA：`git rev-parse HEAD`
3. `node build-index.mjs --push-sha <SHA>` 重新生成索引
4. 第二次 commit（只含 index.json）并 `git push`，各设备发现页刷新即见新版

## 安装语义
- npm 源（dsh-super-kanban）：pnpm 经 npmmirror 安装，国内快
- Git 源（本仓库插件）：`git+https://github.com/feixueck/dsh-my-market.git#<commit>&path:/plugins/<name>`

> 包名说明：本地已装的 6 个插件保留原 `@local/*` 包名，确保 DSH 发现页能正确识别为「已安装」，并在多设备间保持同名同步。
