# @local/session-search

按快捷键（默认 **Ctrl+Alt+K**，可在 设置 → 快捷键 中修改）弹出全局会话搜索面板：

- 关键词即时检索**会话标题 + 会话内容**（走宿主内置 `session/search` Remote，非 AI）
- 结果显示标题、时间与命中片段（关键词高亮）
- **回车 / 点击** 通过 `uiWorkspace.openSession` 跳转打开对应会话
- `↑↓` 选择，`Esc` 关闭；只读，不改任何会话数据

English | 中文

## Layout

- `index.js` — Host half (empty; client-only surface)
- `client.js` — palette UI + shortcut registration
- `cordis.patch.yml` — profile row insertion
