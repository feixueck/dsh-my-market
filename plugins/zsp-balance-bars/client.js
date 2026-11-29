/**
 * ZSP Balance Bars — Start Plan 账号额度进度条（伴生插件，纯客户端）。
 *
 * 数据源：dsh-zcode-startplan 已有的 loopback 管理路由（lib/manage-routes.js）：
 *   GET /api/zcode-start-plan/summary      账号表（毫秒级，balance=null 待懒加载）
 *   GET /api/zcode-start-plan/balance?id=  单账号余额（宿主 60s 缓存 + 后台刷新）
 *   GET /api/zcode-start-plan/routing      当前选号 / 风控 / 准入状态
 *
 * 显隐：会话当前模型 provider 以 zcode-start-plan 开头（统一栏位与每账号
 * 独立栏位同前缀，见 zcode-startplan client.js 的 PROVIDER_PREFIX 注释）时渲染
 * chip；切到其它模型自动消失。判定读 composer 模型座同一份投影
 * （modelSelection），与 dsh-our-free-model-balance-zxp 的做法一致。
 *
 * 挂载点：conversation.input.left（输入框左侧，balance-zxp 的 chip 同座位；
 * list 槽支持多个占用者，order 排在其后）。
 *
 * 实现约束（与宿主/balance-zxp 一致）：
 * - React 来自浏览器模块表 require('react')，不自带；
 * - 样式用宿主主题 token（--dsw-alias-*）+ 组件局部 <style>，卸载即移除；
 * - 工厂无副作用；slot 注册与渲染全程包裹错误边界，绝不拖垮 composer。
 */
window.__ModuleLoader__.load({
  id: '@local/zsp-balance-bars',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState } = React

    const API = '/api/zcode-start-plan'
    const PROVIDER_PREFIX = 'zcode-start-plan'
    const SLOT = 'conversation.input.left'
    const SUMMARY_POLL_MS = 60000
    const ROUTING_POLL_MS = 8000
    const CHIP_MAX_BARS = 4
    const STYLE_ID = 'zsp-bars-styles'

    const CSS = '.zsp-wrap{position:relative;display:inline-flex}.zsp-chip{display:inline-flex;align-items:center;gap:6px;height:22px;padding:0 9px 0 8px;border-radius:11px;border:1px solid var(--dsw-alias-border-l2,rgba(128,132,140,.38));background:transparent;color:inherit;font:inherit;font-size:11px;line-height:1;white-space:nowrap;cursor:default;opacity:.85;transition:opacity .12s ease-out}.zsp-chip:hover{opacity:1}.zsp-mark{width:6px;height:6px;border-radius:2px;background:#12B76A;flex:0 0 auto}.zsp-chip-label{font-weight:600}.zsp-mini{display:inline-flex;align-items:center;gap:4px}.zsp-mini-track{width:34px;height:5px;border-radius:3px;background:var(--dsw-alias-bg-layer-3,rgba(128,132,140,.25));overflow:hidden;flex:0 0 auto}.zsp-mini-fill{display:block;height:100%;border-radius:3px;transition:width .3s ease-out}.zsp-mini-pct{font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary)}.zsp-panel{position:absolute;bottom:calc(100% + 8px);left:0;z-index:40;box-sizing:border-box;width:360px;max-width:min(360px,calc(100vw - 28px));border-radius:12px;border:1px solid var(--dsw-alias-border-l2,rgba(128,132,140,.34));background-color:Canvas;background-image:linear-gradient(var(--dsw-alias-bg-layer-1,Canvas),var(--dsw-alias-bg-layer-1,Canvas));color:var(--dsw-alias-label-primary,CanvasText);box-shadow:0 12px 28px -10px rgba(0,0,0,.3),0 2px 6px rgba(0,0,0,.1);font-size:12px;text-align:left}.zsp-head{display:flex;align-items:center;gap:8px;padding:9px 8px 8px 13px;border-bottom:1px solid rgba(128,132,140,.2)}.zsp-title{flex:1;min-width:0;font-size:11.5px;font-weight:600}.zsp-stamp{font-size:10px;opacity:.5;font-variant-numeric:tabular-nums;flex:0 0 auto}.zsp-refresh{flex:0 0 auto;width:20px;height:20px;padding:0;display:inline-flex;align-items:center;justify-content:center;border:none;border-radius:6px;background:transparent;color:inherit;cursor:pointer;font-size:13px;line-height:1;opacity:.7}.zsp-refresh:hover{opacity:1;background:rgba(128,132,140,.14)}.zsp-refresh[data-busy="true"]{opacity:1;animation:zsp-spin .9s linear infinite}@keyframes zsp-spin{to{transform:rotate(360deg)}}@media (prefers-reduced-motion:reduce){.zsp-refresh[data-busy="true"]{animation:none;opacity:.45}}.zsp-rows{max-height:320px;overflow-y:auto}.zsp-row{padding:8px 13px;display:flex;flex-direction:column;gap:5px}.zsp-row+.zsp-row{border-top:1px solid rgba(128,132,140,.14)}.zsp-row-top{display:flex;align-items:center;gap:6px;font-size:11.5px}.zsp-name{font-weight:600}.zsp-cur{font-size:10px;font-weight:600;padding:1px 5px;border-radius:4px;background:var(--dsw-alias-state-business-primary,#4c7dff);color:#fff;flex:0 0 auto}.zsp-tag{font-size:10px;font-weight:700;padding:2px 5px;border-radius:5px;color:#fff;flex:0 0 auto}.zsp-tag-amber{background:#b54708}.zsp-tag-red{background:#d92d33}.zsp-track{height:6px;border-radius:3px;background:var(--dsw-alias-bg-layer-3,rgba(128,132,140,.25));overflow:hidden}.zsp-fill{display:block;height:100%;border-radius:3px;transition:width .3s ease-out}.zsp-bucket{display:flex;flex-direction:column;gap:3px}.zsp-meta{font-size:10.5px;line-height:1.5;color:var(--dsw-alias-label-tertiary);word-break:break-word;font-variant-numeric:tabular-nums}.zsp-meta[data-danger="true"]{color:var(--dsw-alias-label-danger,#d92d33)}.zsp-note{padding:7px 13px 9px;font-size:10.5px;line-height:1.5;opacity:.7;border-top:1px solid rgba(128,132,140,.2)}.zsp-note[data-danger="true"]{opacity:1;color:var(--dsw-alias-label-danger,#d92d33)}.zsp-empty{padding:14px 13px;font-size:11px;opacity:.7}'

    function injectStyles() {
      if (document.getElementById(STYLE_ID) !== null) return function () {}
      const el = document.createElement('style')
      el.id = STYLE_ID
      el.textContent = CSS
      document.head.appendChild(el)
      return function () { el.remove() }
    }

    /** 渲染错误边界：插槽占用者抛错绝不能把 composer 拖垮（balance-zxp 同款）。 */
    class Boundary extends React.Component {
      constructor(props) { super(props); this.state = { err: '' } }
      static getDerivedStateFromError(error) { return { err: String((error && error.message) || error) } }
      render() { return this.state.err === '' ? this.props.children : null }
    }

    function fmtGroup(n) {
      if (typeof n !== 'number' || !Number.isFinite(n)) return '—'
      return Math.round(n).toLocaleString('en-US')
    }

    function pad2(x) { return String(x).padStart(2, '0') }

    function fmtClock(ms) {
      const d = new Date(ms)
      return String(d.getMonth() + 1) + '/' + String(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes())
    }

    /** 还多久到期，如「1 天 13 小时后」；无到期时间返回 null。 */
    function fmtWhen(expiresAt, now) {
      if (typeof expiresAt !== 'number' || !(expiresAt > 0)) return null
      const diff = expiresAt - now
      if (diff <= 0) return '已过期'
      const day = Math.floor(diff / 86400000)
      const hr = Math.floor((diff % 86400000) / 3600000)
      const min = Math.floor((diff % 3600000) / 60000)
      if (day >= 1) return day + ' 天 ' + hr + ' 小时后'
      if (hr >= 1) return hr + ' 小时 ' + min + ' 分钟后'
      return Math.max(1, min) + ' 分钟后'
    }

    /** 占比配色：<60% 绿、60–85% 琥珀、≥85% 红；未知灰。 */
    function fillColor(ratio) {
      if (ratio === null || ratio === undefined) return 'var(--dsw-alias-border-l2,rgba(128,132,140,.4))'
      if (ratio >= 0.85) return '#D92D33'
      if (ratio >= 0.6) return '#F79009'
      return '#12B76A'
    }

    /**
     * 读会话当前模型选择 —— 与 balance-zxp 的 readSelection 相同：
     * 投影键 modelSelection，next 是下一次请求用的选择，lastUsed 是上一个。
     * 不是 agent.options（建会话时捕获）也不是 agentDefaultModel。
     */
    function readSelection(projection) {
      if (projection === undefined || projection === null) return null
      const selection = projection.next ?? projection.lastUsed
      if (selection === undefined || selection === null) return null
      return typeof selection.provider === 'string' && selection.provider !== '' ? selection : null
    }

    function Bars(props) {
      const useProjection = props.useProjection
      const projection = typeof useProjection === 'function' ? useProjection('modelSelection') : undefined
      const selection = readSelection(projection)
      const provider = selection === null ? null : selection.provider
      const active = typeof provider === 'string' && provider.startsWith(PROVIDER_PREFIX)

      const [summary, setSummary] = useState(null)
      const [summaryErr, setSummaryErr] = useState('')
      const [balances, setBalances] = useState({})
      const [routing, setRouting] = useState(null)
      const [stamp, setStamp] = useState(0)
      const [busy, setBusy] = useState(false)
      const [open, setOpen] = useState(false)
      const mounted = useRef(true)
      const inFlight = useRef(new Set())

      useEffect(function () {
        mounted.current = true
        return function () { mounted.current = false }
      }, [])

      /** 单账号余额懒加载：并发去重；失败也写入状态（带错误文案），下一轮刷新覆盖。 */
      const fetchBalance = useCallback(async function (id) {
        if (inFlight.current.has(id)) return
        inFlight.current.add(id)
        try {
          const r = await fetch(API + '/balance?id=' + encodeURIComponent(id))
          const v = await r.json()
          if (!mounted.current) return
          setBalances(function (prev) {
            const next = Object.assign({}, prev)
            next[id] = (v && v.balance) ? v.balance : { error: (v && v.error) || '余额不可用' }
            return next
          })
        } catch (e) {
          if (!mounted.current) return
          setBalances(function (prev) {
            const next = Object.assign({}, prev)
            next[id] = { error: String((e && e.message) || e) }
            return next
          })
        } finally {
          inFlight.current.delete(id)
        }
      }, [])

      /** 全量刷新：summary（毫秒级）+ routing；对启用账号逐个错峰懒加载余额。 */
      const loadAll = useCallback(async function () {
        setBusy(true)
        try {
          const results = await Promise.all([
            fetch(API + '/summary').then(function (r) { return r.json() }),
            fetch(API + '/routing').then(function (r) { return r.json() }).catch(function () { return null }),
          ])
          if (!mounted.current) return
          const s = results[0]
          const r = results[1]
          if (s && s.ok === true) {
            setSummary(s)
            setSummaryErr('')
            setStamp(Date.now())
            const list = Array.isArray(s.accounts) ? s.accounts : []
            list.forEach(function (a, i) {
              if (a.enabled === false) return
              setTimeout(function () { fetchBalance(a.id) }, i * 200)
            })
          } else {
            setSummaryErr((s && s.error) || 'summary 响应异常')
          }
          if (r && r.ok === true) setRouting(r)
        } catch (e) {
          if (mounted.current) setSummaryErr(String((e && e.message) || e))
        } finally {
          if (mounted.current) setBusy(false)
        }
      }, [fetchBalance])

      useEffect(function () {
        loadAll()
        const t = setInterval(loadAll, SUMMARY_POLL_MS)
        return function () { clearInterval(t) }
      }, [loadAll])

      /** routing 单独高频轮询：当前选号变化要尽快反映到「当前」标记上。 */
      useEffect(function () {
        let stopped = false
        const tick = async function () {
          try {
            const r = await fetch(API + '/routing')
            const v = await r.json()
            if (!stopped && v && v.ok === true) setRouting(v)
          } catch (e) { /* 下一轮再试 */ }
        }
        tick()
        const t = setInterval(tick, ROUTING_POLL_MS)
        return function () { stopped = true; clearInterval(t) }
      }, [])

      const accounts = useMemo(function () {
        const list = summary && Array.isArray(summary.accounts) ? summary.accounts : []
        const rmap = new Map()
        if (routing && Array.isArray(routing.accounts)) {
          routing.accounts.forEach(function (a) { rmap.set(a.accountId, a) })
        }
        return list.map(function (a) {
          const bal = balances[a.id] || null
          const rq = rmap.has(a.id) ? rmap.get(a.id).quota : null
          let ratio = null
          if (bal && typeof bal.remaining === 'number' && typeof bal.total === 'number' && bal.total > 0) {
            ratio = Math.min(1, Math.max(0, (bal.total - bal.remaining) / bal.total))
          }
          return {
            id: a.id,
            nickname: a.nickname,
            enabled: a.enabled !== false,
            lastError: typeof a.lastError === 'string' ? a.lastError : '',
            risk: a.riskBlocked === true || (rq !== null && rq !== undefined && rq.riskBlocked === true),
            limited: !!(rq && rq.limited === true),
            bal: bal,
            ratio: ratio,
          }
        })
      }, [summary, balances, routing])

      const enabled = accounts.filter(function (a) { return a.enabled })
      const currentId = routing && routing.lastRouted ? routing.lastRouted.accountId : null
      const modelShort = (function () {
        const raw = selection && (selection.model || selection.modelId) ? String(selection.model || selection.modelId) : ''
        if (raw === '') return ''
        return raw.indexOf('/') >= 0 ? raw.slice(raw.lastIndexOf('/') + 1) : raw
      })()

      function Bar(props2) {
        const ratio = props2.ratio
        const w = ratio === null || ratio === undefined ? 0 : Math.round(ratio * 100)
        return h('div', { className: 'zsp-track' },
          h('div', { className: 'zsp-fill', style: { width: (w <= 0 ? 0 : Math.max(4, w)) + '%', background: fillColor(ratio) } }))
      }

      function expireBits(exp) {
        const when = fmtWhen(exp, Date.now())
        if (when === null) return ''
        return ' · ' + fmtClock(exp) + ' 到期（' + when + '）'
      }

      function Row(props2) {
        const a = props2.a
        const bal = a.bal
        /** 多额度桶逐个画条（与 zcode-startplan 面板同口径）；单桶只画一条。 */
        const buckets = bal && Array.isArray(bal.buckets) && bal.buckets.length > 1 ? bal.buckets : null
        let meta = null
        if (!bal) meta = h('div', { className: 'zsp-meta' }, '余额拉取中…')
        else if (bal.error) meta = h('div', { className: 'zsp-meta', 'data-danger': 'true' }, '余额获取失败：' + bal.error)
        else if (bal.enterprise === true) meta = h('div', { className: 'zsp-meta' }, '企业版计划：无个人额度数字')
        else {
          const line = '剩余 ' + fmtGroup(bal.remaining) + ' / ' + fmtGroup(bal.total) + ' tokens（已用 ' + (a.ratio === null ? '—' : Math.round(a.ratio * 100) + '%') + '）'
          const exp = typeof bal.expiresAt === 'number' ? bal.expiresAt : null
          meta = h('div', { className: 'zsp-meta' }, line + (exp ? expireBits(exp) : ''))
        }
        const bucketRows = buckets ? buckets.map(function (b, i) {
          const br = (typeof b.total === 'number' && b.total > 0 && typeof b.remaining === 'number')
            ? Math.min(1, Math.max(0, (b.total - b.remaining) / b.total))
            : null
          const when = typeof b.expiresAt === 'number' ? expireBits(b.expiresAt) : ''
          return h('div', { key: 'b' + i, className: 'zsp-bucket' },
            h('div', { className: 'zsp-meta' }, (b.showName || '桶 ' + (i + 1)) + '：剩余 ' + fmtGroup(b.remaining) + ' / ' + fmtGroup(b.total) + when),
            h(Bar, { ratio: br }))
        }) : null
        const exhausted = bal && bal.enterprise !== true && typeof bal.remaining === 'number' && bal.remaining <= 0
        return h('div', { className: 'zsp-row' },
          h('div', { className: 'zsp-row-top' },
            h('span', { className: 'zsp-name' }, a.nickname),
            currentId === a.id ? h('span', { className: 'zsp-cur' }, '当前') : null,
            exhausted ? h('span', { className: 'zsp-tag zsp-tag-red' }, '已用尽') : null,
            a.limited ? h('span', { className: 'zsp-tag zsp-tag-red' }, '已限流') : null,
            a.risk ? h('span', { className: 'zsp-tag zsp-tag-amber' }, '⚠ 风控') : null),
          buckets ? null : h(Bar, { ratio: a.ratio }),
          bucketRows,
          meta,
          a.lastError !== ''
            ? h('div', { className: 'zsp-meta', 'data-danger': 'true' }, a.lastError.length > 100 ? a.lastError.slice(0, 100) + '…' : a.lastError)
            : null)
      }

      const disabledCount = accounts.length - enabled.length
      const panel = h('div', { className: 'zsp-panel', onClick: function (e) { e.stopPropagation() } },
        h('div', { className: 'zsp-head' },
          h('span', { className: 'zsp-title' }, 'ZCode Start Plan · ' + enabled.length + ' 个账号' + (modelShort !== '' ? ' · ' + modelShort : '')),
          h('span', { className: 'zsp-stamp' }, stamp > 0 ? new Date(stamp).toLocaleTimeString('zh-CN', { hour12: false }) : ''),
          h('button', {
            className: 'zsp-refresh',
            'data-busy': busy ? 'true' : 'false',
            title: '立即刷新',
            onClick: function (e) { e.stopPropagation(); loadAll() },
          }, '⟳')),
        summaryErr !== '' ? h('div', { className: 'zsp-note', 'data-danger': 'true' }, '接口异常：' + summaryErr) : null,
        enabled.length === 0
          ? h('div', { className: 'zsp-empty' }, summaryErr === '' ? '没有启用中的账号：到插件面板添加或启用' : '')
          : h('div', { className: 'zsp-rows' }, enabled.map(function (a) { return h(Row, { key: a.id, a: a }) })),
        h('div', { className: 'zsp-note' },
          '每 60 秒自动刷新 · 数据来自 zcode-start-plan 本地接口（仅本机）' + (disabledCount > 0 ? ' · 另有 ' + disabledCount + ' 个已停用账号' : '')))

      /** 不在 starter plan 模型上 → 什么都不渲染（需求：切换时自动出现/消失）。 */
      if (!active) return null

      return h('div', {
        className: 'zsp-wrap',
        onMouseEnter: function () { setOpen(true) },
        onMouseLeave: function () { setOpen(false) },
      },
      h('div', { className: 'zsp-chip', title: 'ZCode Start Plan 账号额度（悬停查看各账号进度条）' },
        h('span', { className: 'zsp-mark' }),
        h('span', { className: 'zsp-chip-label' }, 'Start Plan'),
        enabled.length === 0
          ? h('span', { className: 'zsp-mini-pct' }, summaryErr !== '' ? '接口异常' : '无账号')
          : enabled.slice(0, CHIP_MAX_BARS).map(function (a) {
              return h('span', { key: a.id, className: 'zsp-mini', title: a.nickname },
                h('span', { className: 'zsp-mini-track' },
                  h('span', {
                    className: 'zsp-mini-fill',
                    style: {
                      width: (a.ratio === null ? 0 : Math.max(4, Math.round(a.ratio * 100))) + '%',
                      background: fillColor(a.ratio),
                    },
                  })),
                h('span', { className: 'zsp-mini-pct' }, a.ratio === null ? '…' : Math.round(a.ratio * 100) + '%'))
            }),
        enabled.length > CHIP_MAX_BARS ? h('span', { className: 'zsp-mini-pct' }, '+' + (enabled.length - CHIP_MAX_BARS)) : null),
      open ? panel : null)
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        /** 样式注入包 ctx.effect：宿主负责卸载时机（balance-zxp 同款）。 */
        const disposeStyles = ctx.effect(injectStyles, 'zsp-balance-bars: styles')
        try {
          ctx.slots.inject(SLOT, function () {
            return ctx.slots.register(
              { name: SLOT, id: 'zsp-balance-bars', order: 45 },
              function (props) { return h(Boundary, null, h(Bars, props)) },
            )
          })
        } catch (error) {
          console.error('[zsp-balance-bars] slot registration failed:', error)
        }
        return disposeStyles
      },
    }
  },
})
