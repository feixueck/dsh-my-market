/**
 * Git branch switcher — browser half.
 *
 * Registers one compact branch chip in three declared composer slots:
 *   - conversation.input.dock  (above the composer card, left or right aligned)
 *   - conversation.input.left  (inside the composer toolbar, left group)
 *   - conversation.input.right (inside the composer toolbar, before the model selector)
 *
 * The chip is only visible in the seat selected by the Host-synced `position`
 * config; the other two registrations render nothing. This keeps the switch
 * live without re-registering slots when the setting changes.
 *
 * All git facts come from this package's host /api/git-branch/* routes. The
 * component is a plain React function component; React and ReactDOM come from
 * the browser module table, no Harness Client package is imported.
 */
window.__ModuleLoader__.load({
  id: '@local/git-branch-switcher',
  factory(require) {
    const React = require('react')
    const { createPortal } = require('react-dom')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState } = React

    const API = '/api/git-branch'
    const POLL_MS = 20000
    const STYLE_ID = 'git-branch-switcher-styles'
    const FALLBACK_POSITION = 'above-left'

    const CSS = [
      '.dgb-dock{box-sizing:border-box;width:min(calc(var(--dsh-composer-card-max-width,912px) + 2 * var(--dsh-composer-side-clearance,16px)),100%);margin:0 auto;padding:0 var(--dsh-composer-side-clearance,16px);display:flex;align-items:center;min-width:0}',
      '.dgb-dock[data-align="left"]{justify-content:flex-start}',
      '.dgb-dock[data-align="right"]{justify-content:flex-end}',
      '.dgb-wrap{position:relative;display:inline-flex;align-items:center;flex:0 1 auto;min-width:0;max-width:100%}',
      '.dgb-chip{display:inline-flex;align-items:center;gap:5px;height:24px;max-width:100%;min-width:0;box-sizing:border-box;padding:0 8px 0 7px;border:1px solid var(--dsw-alias-border-l2,rgba(128,132,140,.35));border-radius:12px;background:var(--dsw-alias-bg-layer-1,transparent);color:var(--dsw-alias-label-secondary,inherit);font:inherit;font-size:12px;line-height:1;white-space:nowrap;cursor:pointer;transition:background-color .12s ease-out,color .12s ease-out,border-color .12s ease-out}',
      '.dgb-chip:hover:not(:disabled),.dgb-chip[data-open="true"]{background:var(--dsw-alias-interactive-bg-hover-solid,rgba(128,132,140,.14));color:var(--dsw-alias-label-primary,inherit)}',
      '.dgb-chip:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4c7dff);outline-offset:1px}',
      '.dgb-chip:disabled{opacity:.6;cursor:default}',
      '.dgb-icon{flex:0 0 auto;width:13px;height:13px;display:block;opacity:.9}',
      '.dgb-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:150px;font-weight:500;font-variant-numeric:tabular-nums}',
      '.dgb-dock .dgb-name{max-width:260px}',
      '.dgb-tag{flex:0 0 auto;font-size:10px;line-height:1;padding:2px 4px;border-radius:4px;background:var(--dsw-alias-interactive-bg-hover,rgba(128,132,140,.12));color:var(--dsw-alias-label-tertiary,inherit);font-weight:500}',
      '.dgb-caret{flex:0 0 auto;width:10px;height:10px;opacity:.55;display:block}',
      '.dgb-panel{position:fixed;z-index:3000;box-sizing:border-box;display:flex;flex-direction:column;max-width:calc(100vw - 16px);padding:6px;border-radius:12px;border:1px solid var(--dsw-alias-border-l2,rgba(128,132,140,.35));background-color:Canvas;background-image:linear-gradient(var(--dsw-alias-bg-layer-1,Canvas),var(--dsw-alias-bg-layer-1,Canvas));color:var(--dsw-alias-label-primary,CanvasText);box-shadow:0 12px 32px rgba(0,0,0,.18),0 2px 8px rgba(0,0,0,.08);font:inherit;font-size:12px;text-align:left}',
      '.dgb-panel-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:2px 2px 6px 8px}',
      '.dgb-panel-title{font-size:12px;font-weight:600;color:var(--dsw-alias-label-primary,CanvasText)}',
      '.dgb-iconbtn{width:22px;height:22px;padding:0;border:none;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary,inherit);cursor:pointer;font-size:13px;line-height:1;display:inline-flex;align-items:center;justify-content:center}',
      '.dgb-iconbtn:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(128,132,140,.14));color:var(--dsw-alias-label-primary,inherit)}',
      '.dgb-iconbtn:disabled{opacity:.45;cursor:default}',
      '.dgb-iconbtn:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4c7dff);outline-offset:-2px}',
      '.dgb-search{box-sizing:border-box;width:100%;height:28px;margin:0 0 6px;padding:0 8px;border:1px solid var(--dsw-alias-border-l2,rgba(128,132,140,.3));border-radius:7px;background:transparent;color:var(--dsw-alias-label-primary,CanvasText);font:inherit;font-size:12px;outline:none}',
      '.dgb-search:focus{border-color:var(--dsw-alias-state-business-primary,#4c7dff)}',
      '.dgb-search::placeholder{color:var(--dsw-alias-label-tertiary,inherit);opacity:.85}',
      '.dgb-list{display:flex;flex-direction:column;gap:1px;overflow-y:auto;min-height:0;flex:1 1 auto;overscroll-behavior:contain}',
      '.dgb-item{display:flex;flex-direction:column;align-items:flex-start;gap:2px;width:100%;box-sizing:border-box;padding:6px 8px;border:none;border-radius:7px;background:transparent;color:var(--dsw-alias-label-primary,CanvasText);font:inherit;font-size:12px;line-height:16px;text-align:left;cursor:pointer}',
      '.dgb-item:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(128,132,140,.12))}',
      '.dgb-item:disabled{cursor:default;opacity:.7}',
      '.dgb-item[data-current="true"]{cursor:default}',
      '.dgb-item:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4c7dff);outline-offset:-2px}',
      '.dgb-item-main{display:flex;align-items:center;gap:6px;width:100%;min-width:0}',
      '.dgb-item-name{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500}',
      '.dgb-badge{flex:0 0 auto;font-size:10px;line-height:14px;padding:0 5px;border-radius:5px;background:var(--dsw-alias-state-business-primary,#4c7dff);color:#fff;font-weight:600}',
      '.dgb-busy{flex:0 0 auto;font-size:10px;color:var(--dsw-alias-label-tertiary,inherit)}',
      '.dgb-item-sub{font-size:10.5px;line-height:14px;color:var(--dsw-alias-label-tertiary,inherit);max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dgb-empty{padding:10px 8px;font-size:11.5px;color:var(--dsw-alias-label-tertiary,inherit);line-height:1.5;word-break:break-word}',
      '.dgb-error{color:var(--dsw-alias-label-danger,#d92d33);font-size:11.5px;line-height:1.5;padding:4px 8px;word-break:break-word;white-space:pre-wrap}',
      '.dgb-empty.dgb-error{padding:10px 8px}',
      '.dgb-foot{padding:6px 8px 2px;margin-top:4px;border-top:1px solid var(--dsw-alias-border-l1,rgba(128,132,140,.18));font-size:10.5px;line-height:1.4;color:var(--dsw-alias-label-tertiary,inherit)}',
      '.dgb-set{display:flex;flex-direction:column;gap:10px;padding:4px 0 2px}',
      '.dgb-set-head{display:flex;flex-direction:column;gap:3px}',
      '.dgb-set-title{font-size:13px;font-weight:600;color:var(--dsw-alias-label-primary,CanvasText)}',
      '.dgb-set-desc{font-size:12px;line-height:1.5;color:var(--dsw-alias-label-tertiary,inherit)}',
      '.dgb-set-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap}',
      '.dgb-set-label{font-size:12px;font-weight:500;color:var(--dsw-alias-label-secondary,inherit);min-width:64px}',
      '.dgb-select{height:30px;min-width:260px;max-width:100%;box-sizing:border-box;padding:0 28px 0 10px;border:1px solid var(--dsw-alias-border-l2,rgba(128,132,140,.35));border-radius:8px;background:var(--dsw-alias-bg-layer-1,Canvas);color:var(--dsw-alias-label-primary,CanvasText);font:inherit;font-size:12px;cursor:pointer}',
      '.dgb-select:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4c7dff);outline-offset:1px}',
      '.dgb-select:disabled{opacity:.6;cursor:default}',
      '.dgb-set-note{font-size:11.5px;line-height:1.5;color:var(--dsw-alias-label-tertiary,inherit)}',
      '.dgb-set-ok{color:var(--dsw-alias-state-success-primary,#12b76a)}',
      '@media (prefers-reduced-motion: reduce){.dgb-chip{transition:none}}',
    ].join('')

    function injectStyles() {
      if (typeof document === 'undefined') return function () {}
      const existing = document.getElementById(STYLE_ID)
      if (existing !== null) return function () {}
      const el = document.createElement('style')
      el.id = STYLE_ID
      el.textContent = CSS
      document.head.appendChild(el)
      return function () { el.remove() }
    }

    /** Error boundary: a bug in the chip must never take the composer down. */
    class Boundary extends React.Component {
      constructor(props) { super(props); this.state = { failed: false } }
      static getDerivedStateFromError() { return { failed: true } }
      componentDidCatch(error) { console.error('[git-branch-switcher] chip crashed:', error) }
      render() { return this.state.failed ? null : this.props.children }
    }

    /** Read the Session's working directory from the sessions list snapshot (projection first, header cwd fallback). */
    function selectDirectory(state, sessionId) {
      if (state === undefined || state === null || sessionId === undefined) return undefined
      const projections = state.projectionsBySession
      const live = projections && projections[sessionId] && projections[sessionId].values
        ? projections[sessionId].values.workingDirectory
        : undefined
      if (typeof live === 'string' && live !== '') return live
      const byId = state.byId
      const row = byId ? byId[sessionId] : undefined
      if (row === undefined || row === null) return undefined
      const projected = row.projectionValues ? row.projectionValues.workingDirectory : undefined
      if (typeof projected === 'string' && projected !== '') return projected
      return typeof row.cwd === 'string' && row.cwd !== '' ? row.cwd : undefined
    }

    async function requestJson(url, options) {
      let response
      try {
        response = await fetch(url, Object.assign({
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { accept: 'application/json' },
        }, options || {}))
      } catch (error) {
        const wrapped = new Error('无法连接 DSH 本地服务：' + String(error && error.message || error))
        wrapped.status = 0
        throw wrapped
      }
      let body
      try { body = await response.json() } catch { body = undefined }
      if (!response.ok) {
        const message = body && body.error && body.error.message ? body.error.message : ('HTTP ' + response.status)
        const error = new Error(message)
        error.status = response.status
        throw error
      }
      if (body === undefined || body === null || body.ok !== true) {
        const message = body && body.error && body.error.message ? body.error.message : '接口返回异常'
        const error = new Error(message)
        error.status = response.status
        throw error
      }
      return body.value
    }

    function BranchIcon() {
      return h('svg', { className: 'dgb-icon', viewBox: '0 0 16 16', 'aria-hidden': 'true' },
        h('path', { d: 'M4.1 5.2v5.6M11.9 6.7c0 2.3-1.6 3.6-4.5 3.6H5.6', fill: 'none', stroke: 'currentColor', strokeWidth: '1.4', strokeLinecap: 'round' }),
        h('circle', { cx: '4', cy: '3.4', r: '1.55', fill: 'currentColor' }),
        h('circle', { cx: '4', cy: '12.6', r: '1.55', fill: 'currentColor' }),
        h('circle', { cx: '12', cy: '4.9', r: '1.55', fill: 'currentColor' }))
    }

    function CaretIcon() {
      return h('svg', { className: 'dgb-caret', viewBox: '0 0 12 12', 'aria-hidden': 'true' },
        h('path', { d: 'M3 4.5 6 7.5 9 4.5', fill: 'none', stroke: 'currentColor', strokeWidth: '1.4', strokeLinecap: 'round', strokeLinejoin: 'round' }))
    }

    function BranchChip(props) {
      const sessionId = props.sessionId
      const variant = props.variant === 'dock' ? 'dock' : 'inside'
      const align = props.align === 'right' ? 'right' : 'left'
      const cwd = typeof props.useSessions === 'function'
        ? props.useSessions(function (state) { return selectDirectory(state, sessionId) })
        : undefined

      /** undefined = loading/not fetched yet; null = not a repository; object = status (may carry `error`). */
      const [status, setStatus] = useState(undefined)
      const [open, setOpen] = useState(false)
      const [branches, setBranches] = useState(null)
      const [branchesError, setBranchesError] = useState('')
      const [query, setQuery] = useState('')
      const [switching, setSwitching] = useState('')
      const [switchError, setSwitchError] = useState('')
      const [coords, setCoords] = useState(null)

      const triggerRef = useRef(null)
      const panelRef = useRef(null)
      const searchRef = useRef(null)
      const aliveRef = useRef(true)
      const cwdRef = useRef(cwd)
      const openRef = useRef(false)
      const switchingRef = useRef('')
      const switchSeq = useRef(0)
      const statusSeq = useRef(0)
      const branchesSeq = useRef(0)
      cwdRef.current = cwd
      openRef.current = open

      useEffect(function () {
        aliveRef.current = true
        return function () { aliveRef.current = false }
      }, [])

      const refreshStatus = useCallback(async function () {
        const dir = cwdRef.current
        if (dir === undefined || dir === null || dir === '') {
          statusSeq.current += 1
          if (aliveRef.current) setStatus(null)
          return
        }
        const seq = ++statusSeq.current
        try {
          const value = await requestJson(API + '/status?path=' + encodeURIComponent(dir))
          if (!aliveRef.current || seq !== statusSeq.current || cwdRef.current !== dir) return
          setStatus(value && (value.isRepo === true || value.error) ? value : null)
        } catch (error) {
          // Transient poll failures keep the last known chip; an initial failure stays hidden.
          if (!aliveRef.current || seq !== statusSeq.current) return
        }
      }, [])

      const loadBranches = useCallback(async function () {
        const dir = cwdRef.current
        if (dir === undefined || dir === null || dir === '' || switchingRef.current !== '') return
        const seq = ++branchesSeq.current
        setBranches(null)
        setBranchesError('')
        try {
          const value = await requestJson(API + '/branches?path=' + encodeURIComponent(dir))
          if (!aliveRef.current || seq !== branchesSeq.current) return
          const list = value && Array.isArray(value.branches) ? value.branches : []
          setBranches(list)
        } catch (error) {
          if (!aliveRef.current || seq !== branchesSeq.current) return
          setBranches([])
          setBranchesError(String(error && error.message || error))
        }
      }, [])

      // Initial load, polling while visible, refresh on focus/visibility, reset on session/cwd change.
      useEffect(function () {
        statusSeq.current += 1
        branchesSeq.current += 1
        switchSeq.current += 1
        setStatus(undefined)
        setOpen(false)
        setBranches(null)
        setBranchesError('')
        setSwitchError('')
        setSwitching('')
        setQuery('')
        switchingRef.current = ''
        if (cwd === undefined || cwd === null || cwd === '') return undefined
        refreshStatus()
        const timer = setInterval(function () {
          if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
          if (openRef.current) return
          refreshStatus()
        }, POLL_MS)
        const onFocus = function () { refreshStatus() }
        const onVisibility = function () {
          if (typeof document !== 'undefined' && document.visibilityState === 'visible') refreshStatus()
        }
        window.addEventListener('focus', onFocus)
        document.addEventListener('visibilitychange', onVisibility)
        return function () {
          clearInterval(timer)
          window.removeEventListener('focus', onFocus)
          document.removeEventListener('visibilitychange', onVisibility)
        }
      }, [cwd, refreshStatus])

      const openPanel = useCallback(function () {
        setOpen(true)
        setQuery('')
        setSwitchError('')
        loadBranches()
      }, [loadBranches])

      const updateCoords = useCallback(function () {
        const el = triggerRef.current
        if (el === null || el === undefined) return
        const rect = el.getBoundingClientRect()
        const vw = window.innerWidth
        const vh = window.innerHeight
        const width = Math.min(300, Math.max(200, vw - 16))
        let left = rect.left
        if (left + width > vw - 8) left = rect.right - width
        left = Math.max(8, Math.min(left, vw - width - 8))
        const spaceAbove = Math.max(0, rect.top - 8)
        const spaceBelow = Math.max(0, vh - rect.bottom - 8)
        const preferAbove = spaceAbove >= 220 || spaceAbove >= spaceBelow
        const maxHeight = Math.max(120, Math.min(380, preferAbove ? spaceAbove : spaceBelow))
        if (preferAbove) {
          setCoords({ left, width, maxHeight, bottom: Math.max(8, vh - rect.top + 8) })
        } else {
          setCoords({ left, width, maxHeight, top: Math.min(vh - 8 - 120, rect.bottom + 8) })
        }
      }, [])

      useEffect(function () {
        if (!open) return undefined
        updateCoords()
        const onResize = function () { updateCoords() }
        window.addEventListener('resize', onResize)
        window.addEventListener('scroll', onResize, true)
        // Layout shifts that fire neither resize nor scroll (sidebar toggle, composer reflow).
        const reposition = setInterval(updateCoords, 500)
        const timer = setTimeout(function () {
          if (searchRef.current !== null && searchRef.current !== undefined) searchRef.current.focus()
        }, 0)
        return function () {
          clearTimeout(timer)
          clearInterval(reposition)
          window.removeEventListener('resize', onResize)
          window.removeEventListener('scroll', onResize, true)
        }
      }, [open, updateCoords])

      useEffect(function () {
        if (!open) return undefined
        const onPointerDown = function (event) {
          const target = event.target
          if (triggerRef.current && triggerRef.current.contains(target)) return
          if (panelRef.current && panelRef.current.contains(target)) return
          setOpen(false)
        }
        const onKeyDown = function (event) {
          if (event.key === 'Escape') {
            event.stopPropagation()
            setOpen(false)
            if (triggerRef.current) triggerRef.current.focus()
          }
        }
        document.addEventListener('pointerdown', onPointerDown, true)
        document.addEventListener('keydown', onKeyDown, true)
        return function () {
          document.removeEventListener('pointerdown', onPointerDown, true)
          document.removeEventListener('keydown', onKeyDown, true)
        }
      }, [open])

      const switchTo = useCallback(async function (branch) {
        const dir = cwdRef.current
        if (dir === undefined || dir === null || dir === '' || switchingRef.current !== '') return
        const seq = ++switchSeq.current
        switchingRef.current = branch
        setSwitching(branch)
        setSwitchError('')
        try {
          const value = await requestJson(API + '/switch', {
            method: 'POST',
            headers: { accept: 'application/json', 'content-type': 'application/json' },
            body: JSON.stringify({ path: dir, branch }),
          })
          if (!aliveRef.current || seq !== switchSeq.current || cwdRef.current !== dir) return
          const nextBranch = value && typeof value.branch === 'string' && value.branch !== '' ? value.branch : branch
          setStatus({ isRepo: true, branch: nextBranch, detached: false })
          setOpen(false)
        } catch (error) {
          if (!aliveRef.current || seq !== switchSeq.current || cwdRef.current !== dir) return
          setSwitchError(String(error && error.message || error))
          // A failed switch usually leaves HEAD untouched; re-read the real state quietly.
          refreshStatus()
          loadBranches()
        } finally {
          if (seq === switchSeq.current) {
            switchingRef.current = ''
            if (aliveRef.current) setSwitching('')
          }
        }
      }, [loadBranches, refreshStatus])

      const filtered = useMemo(function () {
        const list = Array.isArray(branches) ? branches : []
        const q = query.trim().toLowerCase()
        const sorted = list.slice().sort(function (a, b) {
          return (b.current ? 1 : 0) - (a.current ? 1 : 0) || (Number(b.committedAt) || 0) - (Number(a.committedAt) || 0)
        })
        if (q === '') return sorted
        return sorted.filter(function (item) { return String(item.name).toLowerCase().indexOf(q) >= 0 })
      }, [branches, query])

      if (status === undefined || status === null) return null
      const hasError = typeof status.error === 'string' && status.error !== ''
      const isRepo = status.isRepo === true && typeof status.branch === 'string' && status.branch !== ''
      if (!isRepo && !hasError) return null

      const label = isRepo ? status.branch : 'Git 不可用'
      const detached = isRepo && status.detached === true
      const chipTitle = isRepo
        ? (detached ? '当前为游离 HEAD ' + status.branch + '，点击切换本地分支' : '当前分支：' + status.branch + '，点击切换分支')
        : ('Git 状态不可用：' + status.error)

      let panel = null
      if (open && coords !== null) {
        const style = { left: coords.left + 'px', width: coords.width + 'px', maxHeight: coords.maxHeight + 'px' }
        if (coords.bottom !== undefined) style.bottom = coords.bottom + 'px'
        if (coords.top !== undefined) style.top = coords.top + 'px'
        panel = createPortal(
          h('div', { className: 'dgb-panel', ref: panelRef, role: 'dialog', 'aria-label': '切换 Git 分支', style },
            h('div', { className: 'dgb-panel-head' },
              h('span', { className: 'dgb-panel-title' }, '切换分支'),
              h('button', {
                type: 'button',
                className: 'dgb-iconbtn',
                title: '刷新分支列表',
                'aria-label': '刷新分支列表',
                disabled: switching !== '',
                onClick: function () { if (isRepo) loadBranches(); else refreshStatus() },
              }, '⟳')),
            isRepo
              ? h('input', {
                ref: searchRef,
                className: 'dgb-search',
                type: 'search',
                placeholder: '搜索分支…',
                'aria-label': '搜索分支',
                value: query,
                onChange: function (event) { setQuery(event.target.value) },
                onKeyDown: function (event) {
                  if (event.key !== 'Enter') return
                  if ((event.nativeEvent && event.nativeEvent.isComposing) || event.keyCode === 229) return
                  const first = filtered[0]
                  if (first !== undefined && first.current !== true && switchingRef.current === '') {
                    event.preventDefault()
                    switchTo(first.name)
                  }
                },
              })
              : null,
            hasError ? h('div', { className: 'dgb-error', role: 'alert' }, status.error) : null,
            switchError !== '' ? h('div', { className: 'dgb-error', role: 'alert' }, switchError) : null,
            isRepo
              ? h('div', { className: 'dgb-list', role: 'listbox', 'aria-label': '本地分支' },
                branches === null
                  ? h('div', { className: 'dgb-empty' }, '加载中…')
                  : branchesError !== ''
                    ? h('div', { className: 'dgb-empty dgb-error' }, branchesError)
                    : filtered.length === 0
                      ? h('div', { className: 'dgb-empty' }, query.trim() !== '' ? '没有匹配的分支' : '没有本地分支')
                      : filtered.map(function (item) {
                        const current = item.current === true
                        const busy = switching === item.name
                        return h('button', {
                          key: item.name,
                          type: 'button',
                          className: 'dgb-item',
                          role: 'option',
                          'aria-selected': current ? 'true' : 'false',
                          'data-current': current ? 'true' : 'false',
                          title: item.name + (item.upstream ? ' → ' + item.upstream : ''),
                          disabled: switching !== '',
                          onClick: function () {
                            if (current) { setOpen(false); return }
                            switchTo(item.name)
                          },
                        },
                        h('span', { className: 'dgb-item-main' },
                          h('span', { className: 'dgb-item-name' }, item.name),
                          current ? h('span', { className: 'dgb-badge' }, '当前') : null,
                          busy ? h('span', { className: 'dgb-busy' }, '切换中…') : null),
                        item.upstream ? h('span', { className: 'dgb-item-sub' }, '跟踪 ' + item.upstream) : null)
                      }))
              : null,
            h('div', { className: 'dgb-foot' },
              isRepo
                ? (detached ? '当前为游离 HEAD，选择一个本地分支即可切换' : '仅列出本地分支 · 不会强制覆盖未提交改动')
                : '请检查 git 是否可用，或仓库权限 / safe.directory 设置')),
          document.body,
        )
      }

      const chip = h('div', { className: 'dgb-wrap' },
        h('button', {
          type: 'button',
          ref: triggerRef,
          className: 'dgb-chip',
          'aria-haspopup': 'dialog',
          'aria-expanded': open ? 'true' : 'false',
          'data-open': open ? 'true' : 'false',
          title: chipTitle,
          onClick: function () {
            if (open) setOpen(false)
            else openPanel()
          },
        },
        h(BranchIcon, null),
        h('span', { className: 'dgb-name' }, label),
        detached ? h('span', { className: 'dgb-tag' }, 'detached') : null,
        h(CaretIcon, null)),
        panel)

      if (variant === 'dock') {
        return h('div', { className: 'dgb-dock', 'data-align': align }, chip)
      }
      return chip
    }

    function usePositionValue(props) {
      return typeof props.usePosition === 'function' ? props.usePosition(function (value) { return value }) : undefined
    }

    function DockSeat(props) {
      const position = usePositionValue(props)
      if (position === 'inside-left' || position === 'inside-right') return null
      return h(BranchChip, {
        sessionId: props.sessionId,
        useSessions: props.useSessions,
        variant: 'dock',
        align: position === 'above-right' ? 'right' : 'left',
      })
    }

    function LeftSeat(props) {
      const position = usePositionValue(props)
      if (position !== 'inside-left') return null
      return h(BranchChip, {
        sessionId: props.sessionId,
        useSessions: props.useSessions,
        variant: 'inside',
      })
    }

    function RightSeat(props) {
      const position = usePositionValue(props)
      if (position !== 'inside-right') return null
      return h(BranchChip, {
        sessionId: props.sessionId,
        useSessions: props.useSessions,
        variant: 'inside',
      })
    }

    const POSITION_ORDER = ['above-left', 'above-right', 'inside-left', 'inside-right']
    const POSITION_LABELS = {
      'above-left': '输入框上方 · 左侧（默认）',
      'above-right': '输入框上方 · 右侧',
      'inside-left': '输入框内部工具栏 · 左侧（+ / 权限之后）',
      'inside-right': '输入框内部工具栏 · 右侧（模型选择器之前）',
    }

    /** Plugin-page form: chooses the seat and persists it through the host configEditor (volatile, live). */
    function SettingsForm(props) {
      const live = typeof props.usePosition === 'function' ? props.usePosition(function (value) { return value }) : undefined
      const current = typeof live === 'string' && POSITION_LABELS[live] !== undefined ? live : FALLBACK_POSITION
      const [pending, setPending] = useState(null)
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState('')
      const [savedAt, setSavedAt] = useState(0)
      const aliveRef = useRef(true)
      const busyRef = useRef(false)
      busyRef.current = busy

      useEffect(function () {
        aliveRef.current = true
        return function () { aliveRef.current = false }
      }, [])

      useEffect(function () {
        if (savedAt === 0) return undefined
        const timer = setTimeout(function () { setSavedAt(0) }, 2500)
        return function () { clearTimeout(timer) }
      }, [savedAt])

      const save = useCallback(async function (next) {
        if (busyRef.current || next === current) return
        busyRef.current = true
        setBusy(true)
        setPending(next)
        setError('')
        setSavedAt(0)
        try {
          await requestJson(API + '/config', {
            method: 'POST',
            headers: { accept: 'application/json', 'content-type': 'application/json' },
            body: JSON.stringify({ position: next }),
          })
          if (!aliveRef.current) return
          setPending(null)
          setSavedAt(Date.now())
        } catch (err) {
          if (!aliveRef.current) return
          setPending(null)
          setError(String(err && err.message || err))
        } finally {
          busyRef.current = false
          if (aliveRef.current) setBusy(false)
        }
      }, [current])

      const value = pending !== null ? pending : current
      return h('div', { className: 'dgb-set' },
        h('div', { className: 'dgb-set-head' },
          h('span', { className: 'dgb-set-title' }, '显示位置'),
          h('span', { className: 'dgb-set-desc' }, '选择分支胶囊在输入框附近的位置。保存后立即生效，无需重启。')),
        h('div', { className: 'dgb-set-row' },
          h('label', { className: 'dgb-set-label', htmlFor: 'dgb-position-select' }, '位置'),
          h('select', {
            id: 'dgb-position-select',
            className: 'dgb-select',
            value,
            disabled: busy,
            onChange: function (event) { save(event.target.value) },
          }, POSITION_ORDER.map(function (key) {
            return h('option', { key, value: key }, POSITION_LABELS[key])
          }))),
        error !== '' ? h('div', { className: 'dgb-error', role: 'alert', style: { padding: 0 } }, '保存失败：' + error) : null,
        savedAt !== 0 ? h('div', { className: 'dgb-set-note dgb-set-ok', role: 'status' }, '已保存，立即生效') : null,
        h('div', { className: 'dgb-set-note' },
          '当前生效位置：' + POSITION_LABELS[current] + '。与 zcode 余额条互不遮挡：above-* 为独立一行，inside-* 与输入框底部工具栏同行。'))
    }

    function guard(Component) {
      return function Guarded(props) {
        return h(Boundary, null, h(Component, props))
      }
    }

    return {
      inject: ['slots'],
      apply(ctx, config) {
        const disposeStyles = ctx.effect(injectStyles, 'git-branch-switcher: styles')
        const rawPosition = config && config.position ? config.position : undefined
        const positionRef = rawPosition !== undefined && typeof rawPosition.getSnapshot === 'function'
          ? rawPosition
          : { getSnapshot: function () { return FALLBACK_POSITION }, subscribe: function () { return function () {} } }
        const hooks = function () { return { hooks: { position: positionRef } } }

        function mount(name, id, order, Component) {
          try {
            ctx.slots.inject(name, function () {
              try {
                return ctx.slots.register({
                  name,
                  id,
                  order,
                  inject: hooks,
                }, guard(Component)) || function () {}
              } catch (error) {
                console.error('[git-branch-switcher] register failed for ' + name + ':', error)
                return function () {}
              }
            })
          } catch (error) {
            console.error('[git-branch-switcher] slot inject failed for ' + name + ':', error)
          }
        }

        // Dock: above the composer card. Inside seats: composer toolbar row.
        // Orders keep the chip after the zcode balance occupants in the same row.
        mount('conversation.input.dock', 'git-branch-switcher-dock', 110, DockSeat)
        mount('conversation.input.left', 'git-branch-switcher-left', 60, LeftSeat)
        mount('conversation.input.right', 'git-branch-switcher-right', 30, RightSeat)
        try {
          ctx.slots.inject('plugins.bundle.config', function () {
            try {
              return ctx.slots.register({
                name: 'plugins.bundle.config',
                key: '@local/git-branch-switcher',
                inject: hooks,
              }, guard(SettingsForm)) || function () {}
            } catch (error) {
              console.error('[git-branch-switcher] register failed for plugins.bundle.config:', error)
              return function () {}
            }
          })
        } catch (error) {
          console.error('[git-branch-switcher] slot inject failed for plugins.bundle.config:', error)
        }
        return disposeStyles
      },
    }
  },
})
