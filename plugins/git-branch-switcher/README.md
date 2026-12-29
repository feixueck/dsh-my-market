# Git 分支切换器（@local/git-branch-switcher）

在 DSH 输入框上方或输入框内显示当前项目的 Git 分支，点击即可查看并切换本地分支。
空白新会话和已有聊天会话都会显示（基于会话当前的 `workingDirectory`）。

## 功能

- 显示当前项目目录所在仓库的当前分支（游离 HEAD 时显示短 SHA 并带 `detached` 标记）。
- 点击分支胶囊打开分支面板：搜索过滤本地分支、查看当前分支、点击任意本地分支执行切换。
- 切换使用宿主侧 `git switch --no-guess <branch>`，不加 `--force`、不自动 stash；有冲突的未提交改动会被 git 拒绝，错误信息直接显示在面板里。
- 仅当会话目录是已注册工作区（或其子目录）且是 Git 仓库时显示；非 Git 项目自动隐藏。
- 每 20 秒轻量刷新一次当前分支（页面不可见或面板打开时暂停），窗口重新聚焦 / 切回标签页时也会刷新。

## 显示位置（插件设置）

在左侧栏「插件」→ 找到「Git 分支切换器」→ 打开详情页，在「显示位置」下拉框中选择（保存后浏览器端立即生效，无需重启）：

| 值 | 位置 | 所在插槽 |
| --- | --- | --- |
| `above-left`（默认） | 输入框卡片上方，左对齐 | `conversation.input.dock` |
| `above-right` | 输入框卡片上方，右对齐 | `conversation.input.dock` |
| `inside-left` | 输入框内底部工具栏左侧（`+` / 权限 / 模式之后） | `conversation.input.left` |
| `inside-right` | 输入框内底部工具栏右侧、模型选择器之前 | `conversation.input.right` |

该字段是 `volatile` 配置并由 DSH 同步到浏览器端，修改后无需重启即可切换位置。

### 与其他插件（zcode 余额条）的关系

- 现有的 Z.ai / zcode 余额条（如 `dsh-cost-meter` 的 `conversation.input.dock` 横条）位于输入框上方的同一个插槽，但它是独立的一行。本插件在 `above-left` / `above-right` 下也占独立一行（普通文档流，不绝对定位、不覆盖），两者上下排列，不会重叠。
- 选择 `inside-left` 时本插件挂在 `conversation.input.left`（order 60，排在 `zsp-balance-bars` 的 order 45 之后）；选择 `inside-right` 时挂在 `conversation.input.right`（order 30，排在 zcode-start-plan 路由徽标 order 10 之后、模型选择器之前）。都是列表插槽里的独立 flex 子项，不修改其他插件的 DOM / 样式。
- 分支名过长会省略号截断，不把工具栏撑爆；默认推荐 `above-left`，不占用输入框工具栏空间。

## 宿主接口（仅本机、需登录 Cookie）

DSH `webServer` 的默认路由准入策略是 `required`（需要有效的已登录 Peer），并带同源检查。

- `GET /api/git-branch/status?path=<会话工作目录>`
- `GET /api/git-branch/branches?path=<会话工作目录>`
- `POST /api/git-branch/switch`，JSON `{ "path": "...", "branch": "..." }`

目录必须通过 `workspaceRegistry` 已注册工作区的 realpath 包含校验；分支名必须存在于 `refs/heads` 中。git 以参数数组方式启动，不经过 shell。

## 限制

- 只列出并切换**本地分支**（不包含远端分支；不会自动创建跟踪分支）。
- 不提供强制切换、stash、丢弃改动、合并、变基、删除分支等操作。
- 切换的是该工作目录对应仓库的工作树，等同于在该目录执行 `git switch`；同一仓库的其他会话会看到新分支。
- 需要本机可执行 `git`（默认使用 PATH 中的 git，找不到时回退到常见的 Windows Git 安装路径，也可用环境变量 `DSH_GIT_BIN` 指定）。
- 仅支持 DSH 0.3.0-rc.2 及以上（`engines.dsh: >=0.3.0-rc.2 <0.5.0-0`），兼容 0.3.x 与 0.4.x。

## 文件

- `index.js` — Host 半：`Config`（`position`）、`/api/git-branch/*` 路由、目录校验与 git 调用。
- `client.js` — 浏览器半：三个插槽注册、分支胶囊与切换面板。
- `cordis.patch.yml` — bundle patch，插入插件行。
- `locale/zh.json`、`locale/en.json` — 插件页标题/描述。
- `docs/DETAIL.md` — 插件详情页文档。
- `icon.svg` — 插件图标。
