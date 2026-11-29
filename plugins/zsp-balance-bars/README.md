# ZSP Balance Bars

ZCode Start Plan 账号额度进度条（DSH 伴生本地插件，纯客户端）。

- 切到 provider 前缀为 zcode-start-plan 的模型（统一栏位或每账号栏位）时，
  composer 左下自动出现 chip；切走自动消失。
- chip 上每个启用账号一条迷你进度条 + 已用百分比；悬停展开详情面板：
  每账号进度条、剩余/总额 tokens、到期时间、风控 / 限流 / 用尽标记。
- 数据源：dsh-zcode-startplan 的 /api/zcode-start-plan/{summary,balance,routing}，
  每 60 秒自动刷新，余额由宿主侧缓存（60s TTL）兜底。
- 卸载：从 profile 的 package.json 依赖与 dsh.profile.bundles 删除
  "@local/zsp-balance-bars"，删除 node_modules/@local/zsp-balance-bars 链接与本目录。
