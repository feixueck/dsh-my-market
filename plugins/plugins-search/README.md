# @local/plugins-search

在 DSH 插件页新增一个「搜索」标签页：实时按包名 / 标题 / 描述过滤已安装的
bundle 与插件入口，并支持直接在搜索视图中启用、禁用与卸载。

- 本地目录安装：`插件管理 → 安装`，spec 填本目录的绝对路径。
- 客户端半 `client.js` 通过 `remote.pluginManager` 的 `listBundles({})` / `listPlugins()` /
  `setBundleEnabled()` / `setPluginEnabled()` / `removeBundle()` 管理插件，并通过
  `plugins.tab` Slot 注册标签页。
