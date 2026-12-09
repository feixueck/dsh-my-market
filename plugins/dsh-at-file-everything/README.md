# dsh-at-file-everything（HTTP 直连增强版）

> 本分支基于 [backkom/dsh-at-file-everything](https://github.com/backkom/dsh-at-file-everything) v0.1.3 深度改造。
> 原版文档见 [README.zh.md](./README.zh.md)。

## 为什么要改造

原版每次 `@` 查询都要**冷启动一个 `es.exe` 子进程 + 写临时 CSV**，叠加 Windows Defender 实时扫描后，
在 1147 万条索引的机器上单次查询实测 **1.4–3.3 秒**；中文输入法逐键触发时 6 个请求并发排队，
端到端可达 **7–10 秒**。

本分支把整条链路换成 **Everything 本机 HTTP 服务 + 进程内内存索引**：

| 环节 | 原版 | 本分支 |
|---|---|---|
| 查询通道 | 每次 spawn `es.exe` | keep-alive HTTP 长连接 |
| 结果传递 | `%TEMP%` 临时 CSV + 读回解析 | JSON 直接进内存 |
| 工作目录解析 | 每次跨进程 `workingDirectory.ensure`（3.2 s） | 30 秒缓存（0 ms） |
| 连续打字 | 每键一次查询，无防抖无取消 | 拼音中间态直接跳过；内存索引 0 网络请求 |
| 单次查询 | 1,400–3,300 ms | **2–7 ms** |

## 改造点

1. **HTTP 直连通道**（`tryHttpQuery` + `httpGetJson`）
   - 走 `http://127.0.0.1:18080/?search=...&json=1&path_column=1`，**复用单一 keep-alive TCP 连接**
   - 完整支持 `-path` / `-parent` / `-n` / `excludeInQuery` / `excludeFilePatterns` / `/ad` / `/a-d`
   - HTTP 不可达时**自动回退** `es.exe`，功能不降级

2. **进程内工作区内存索引**（`WS_INDEX`）
   - 首次 `@` 时一次拉全工作区有效文件（上限 30,000 条），之后所有查询纯内存匹配、**0 网络请求**
   - 60 秒后先返回旧缓存（0 ms），同时后台静默刷新
   - 超出上限时自动退回实时查询，不会给错误结果
   - 内置子串 + **模糊子序列**匹配（`sq` → `sql.py`），保留原版 `fuzzyFallback` 语义

3. **工作目录 30 秒缓存**（`STATE_TS`）
   - 原版每次查询都跨进程解析 agent 工作目录（实测 1.4–3.2 s），现在 0 ms

4. **中文输入法友好**
   - 含 `'`（拼音预编辑分词符）的中间态直接跳过，不向 Everything 发任何请求

5. **全链路耗时埋点**
   - 每次查询写一行到 `~/.dsh/at-file-perf.log`（`HTTP_OK` / `MEM_LIST` / `WS_INDEX_BUILT` / `ES_FALLBACK`）
   - 排查性能问题不用再猜

## 前置条件（重要）

1. **Everything 必须后台常驻运行**（系统托盘有图标）
   - 工具 → 选项 → 常规 → 勾选「随系统自启动」
   - **关闭时点右上角 `X` 缩到托盘，不要右键「退出」**

2. **开启 Everything HTTP 服务**（工具 → 选项 → HTTP 服务器）：
   - 勾选「启用 HTTP 服务器」
   - 绑定到接口：`127.0.0.1`（仅本机可访问）
   - 端口：`18080`
   - 建议**取消**「启用 HTTP 服务器日志功能」

3. **（推荐）把 Everything 加入 Windows Defender 排除**，否则新连接仍会被扫描拖慢：
   ```powershell
   # 管理员 PowerShell
   Add-MpPreference -ExclusionProcess "C:\Program Files\Everything\Everything.exe"
   ```

> 端口或地址不同时，用环境变量 `DSH_EVERYTHING_HTTP_URL` 覆盖，
> 例如 `DSH_EVERYTHING_HTTP_URL=http://127.0.0.1:8080`。

## 配置

设置 → 插件 → `dsh-at-file-everything`，或写进 profile 的 `cordis.patch.yml`：

```yaml
- id: file-reference-everything
  name: dsh-at-file-everything
  config:
    esCommand: es.exe
    maxResults: 20
    maxCandidates: 150
    timeoutMs: 10000
    deadlineMs: 25000
    fuzzyFallback: true
    installPrompt: true
    excludeInQuery:        # 查询内剪枝（Everything 侧）
      - build_venv
      - build
      - target
      - node_modules
      - dist_root
      - dist
      - backup
      - .git
    excludeFilePatterns:   # 文件名排除（Everything 侧）
      - '*.pyc'
      - '*.pyd'
      - '*.exe'
      - '*.dll'
    excludedDirectories:   # 结果内过滤（JS 侧，0 成本）
      - __pycache__
      - .git
      - dist_root
      - backup
```

## 实测数据

工作区 `D:\ai\my_pc_wechat`（12,225 条有效文件）：

```
索引构建   : 715 ms（仅一次）
"付费"         -> 2.6 ms,  10 条
"main.py"      -> 2.7 ms,  13 条
"sq"（模糊）    -> 2.7 ms,  18 条   sqlite_vec / sql.py / gsql.py
"search_query" -> 2.4 ms,   3 条
"wechat_exp"   -> 2.5 ms, 457 条
```

## 已知限制

- **仅 Windows**，且效果取决于 Everything 的索引范围。
- **Everything 未运行时会明显变慢**：HTTP 通道不可用，自动回退 `es.exe`（冷启动 + Defender 扫描）。
- `excludedDirectories` 里的条目**不能**含 `~` 等 Everything 元字符做查询内排除，
  本分支已把它放在 JS 侧过滤（纯字符串比较，不受元字符影响）。
- 内存索引上限 30,000 条，超大仓库会自动退回实时查询。

## 许可

- 插件本体：MIT（原版 Copyright © leaf）
- `bin/es.exe`：voidtools ES，MIT，见 [bin/LICENSE-ES.txt](./bin/LICENSE-ES.txt)
- 图标：voidtools Everything，MIT，见 [assets/ICON-LICENSE.txt](./assets/ICON-LICENSE.txt)
