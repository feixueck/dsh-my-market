/**
 * ZSP Balance Bars — 宿主侧无逻辑。
 *
 * 数据全部来自 dsh-zcode-startplan 已有的 loopback 管理路由
 * （/api/zcode-start-plan/*，仅本机可访问），浏览器端直接 fetch，
 * 不经本文件。这里只提供一个可实例化的空服务，满足 bundle insert
 * 的装载契约（与 dsh-our-free-model-balance-zxp 的 name/apply 形状一致）。
 */
export const name = '@local/zsp-balance-bars'

export function apply() {}
