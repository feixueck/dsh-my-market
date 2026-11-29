// Session-search popup (client half of @local/session-search).
//
// Contributes:
//   * a global shortcut (default Ctrl+Shift+K; rebindable in Settings > shortcuts)
//     toggling a floating search palette over the app shell;
//   * the palette: one input, live keyword search over session titles and
//     message content via the Host session/search Remote, Enter or click
//     opens the picked session through uiWorkspace.openSession.
//
// Read-only by design: the palette never mutates sessions. The factory stays
// side-effect-free; every registration lives inside apply and is disposed
// with the owning context.

window.__ModuleLoader__.load({
  id: '@local/session-search',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const NS = 'session-search-popup';

    const zh = {
      openLabel: '全局搜索会话',
      placeholder: '搜索会话标题与内容…',
      emptyQuery: '输入关键字，搜索所有会话的标题与正文',
      noMatch: '没有匹配的会话',
      searching: '搜索中…',
      loadFailed: '搜索失败',
      results: '{n} 条结果',
      hasMore: '还有更多结果，试试更具体的关键字',
      hint: '↵ 打开 · ↑↓ 选择 · Esc 关闭',
      untitled: '（无标题会话）',
    };
    const en = {
      openLabel: 'Search sessions',
      placeholder: 'Search session titles and content…',
      emptyQuery: 'Type a keyword to search all session titles and messages',
      noMatch: 'No matching sessions',
      searching: 'Searching…',
      loadFailed: 'Search failed',
      results: '{n} results',
      hasMore: 'More results may exist; try a more specific keyword',
      hint: '↵ open · ↑↓ select · Esc close',
      untitled: '(untitled session)',
    };

    // ─── Styles ───────────────────────────────────────────────────────────
    // Surfaces and controls use host theme tokens; layering matches the
    // cost-meter overlay convention (top of the z stack).
    const STYLE_CSS = `
.ssp-backdrop {
  position: fixed;
  inset: 0;
  z-index: 2147483646;
  background: transparent;
}
.ssp-panel {
  position: fixed;
  top: 12vh;
  left: 50%;
  transform: translateX(-50%);
  z-index: 2147483647;
  width: min(680px, 92vw);
  max-height: 62vh;
  display: flex;
  flex-direction: column;
  background: var(--dsw-alias-bg-base, #fff);
  color: var(--dsw-alias-label-primary);
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 12px;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.25);
  overflow: hidden;
  font-size: 13px;
}
.ssp-input {
  box-sizing: border-box;
  width: 100%;
  border: none;
  outline: none;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  padding: 14px 16px;
  font: inherit;
  font-size: 15px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
}
.ssp-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 6px;
}
.ssp-row {
  padding: 8px 12px;
  border-radius: 8px;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.ssp-row.selected,
.ssp-row:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, 0.12));
}
.ssp-row-top {
  display: flex;
  align-items: baseline;
  gap: 8px;
}
.ssp-title {
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex: 1;
  min-width: 0;
}
.ssp-time {
  font-size: 11px;
  color: var(--dsw-alias-label-tertiary);
  white-space: nowrap;
}
.ssp-snippet {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 1.5;
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.ssp-row mark {
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 30%, transparent);
  color: inherit;
  border-radius: 2px;
  padding: 0 1px;
}
.ssp-foot {
  padding: 6px 12px;
  border-top: 1px solid var(--dsw-alias-border-l1);
  color: var(--dsw-alias-label-tertiary);
  font-size: 11px;
  display: flex;
  justify-content: space-between;
  gap: 12px;
}
.ssp-status,
.ssp-empty {
  padding: 28px 16px;
  text-align: center;
  color: var(--dsw-alias-label-secondary);
}
.ssp-error {
  color: #e5484d;
  word-break: break-word;
}
    `;

    function ensureStylesheet() {
      if (typeof document === 'undefined') return;
      if (document.querySelector('style[data-plugin="@local/session-search"]') !== null) return;
      const tag = document.createElement('style');
      tag.dataset.plugin = '@local/session-search';
      tag.textContent = STYLE_CSS;
      document.head.appendChild(tag);
    }

    function removeStylesheet() {
      if (typeof document === 'undefined') return;
      document.querySelectorAll('style[data-plugin="@local/session-search"]').forEach((tag) => tag.remove());
    }

    // ─── Open-state store (module closure; zero dependencies) ─────────────
    let open = false;
    const listeners = new Set();
    function setOpen(value) {
      const next = Boolean(value);
      if (next === open) return;
      open = next;
      for (const listener of listeners) listener(open);
    }
    function toggleOpen() { setOpen(!open); }
    function subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }

    function flatten(text) {
      return String(text === null || text === undefined ? '' : text).replace(/\s+/g, ' ').trim();
    }

    function formatTime(at) {
      if (typeof at !== 'number' || !Number.isFinite(at) || at <= 0) return '';
      try {
        const date = new Date(at);
        const today = new Date();
        const sameDay = date.toDateString() === today.toDateString();
        if (sameDay) return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
        return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      } catch (error) {
        return '';
      }
    }

    // ─── Snippet highlighter ──────────────────────────────────────────────
    function Highlighted(props) {
      const text = props.text;
      const query = props.query;
      const parts = [];
      if (!query) {
        parts.push({ text: text, mark: false });
      } else {
        const lower = text.toLowerCase();
        const needle = query.toLowerCase();
        let cursor = 0;
        while (cursor <= text.length) {
          const at = lower.indexOf(needle, cursor);
          if (at < 0) {
            if (cursor < text.length) parts.push({ text: text.slice(cursor), mark: false });
            break;
          }
          if (at > cursor) parts.push({ text: text.slice(cursor, at), mark: false });
          parts.push({ text: text.slice(at, at + needle.length), mark: true });
          cursor = at + needle.length;
        }
      }
      return h('span', null, parts.map(function (part, index) {
        return part.mark
          ? h('mark', { key: index }, part.text)
          : h(React.Fragment, { key: index }, part.text);
      }));
    }

    // ─── One result row ───────────────────────────────────────────────────
    function Row(props) {
      const row = props.row;
      const selected = props.selected;
      const query = props.query;
      return h('div', {
        className: 'ssp-row' + (selected ? ' selected' : ''),
        onMouseEnter: props.onHover,
        onClick: props.onPick,
        'data-session-id': row.sessionId,
      },
        h('div', { className: 'ssp-row-top' },
          h('span', { className: 'ssp-title' }, row.title || props.t('untitled')),
          h('span', { className: 'ssp-time' }, formatTime(row.at))
        ),
        h('div', { className: 'ssp-snippet' },
          h(Highlighted, { text: row.snippet || '', query: query })
        )
      );
    }

    // ─── The palette ──────────────────────────────────────────────────────
    function Popup(props) {
      const t = props.t;
      const search = props.search;
      const listSessions = props.listSessions;
      const openSession = props.openSession;

      const [visible, setVisible] = React.useState(open);
      React.useEffect(function () { return subscribe(setVisible); }, []);

      const [query, setQuery] = React.useState('');
      const [rows, setRows] = React.useState([]);
      const [status, setStatus] = React.useState('idle'); // idle | searching | ready | error
      const [errorText, setErrorText] = React.useState('');
      const [hasMore, setHasMore] = React.useState(false);
      const [selected, setSelected] = React.useState(0);

      const metaRef = React.useRef(new Map());
      const seqRef = React.useRef(0);
      const inputRef = React.useRef(null);
      const listRef = React.useRef(null);

      // On open: reset, focus, and fetch session meta (titles/times) once.
      React.useEffect(function () {
        if (!visible) return;
        setQuery(''); setRows([]); setStatus('idle'); setSelected(0); setHasMore(false); setErrorText('');
        const focusTimer = setTimeout(function () {
          if (inputRef.current) inputRef.current.focus();
        }, 30);
        let alive = true;
        listSessions().then(function (list) {
          if (!alive) return;
          const map = new Map();
          for (const session of list) {
            const id = String(session.sessionId !== undefined && session.sessionId !== null ? session.sessionId : (session.id || ''));
            if (!id) continue;
            map.set(id, {
              title: typeof session.title === 'string' ? session.title : '',
              at: session.updatedAt !== undefined && session.updatedAt !== null ? session.updatedAt
                : (session.lastActivityAt !== undefined && session.lastActivityAt !== null ? session.lastActivityAt
                  : (session.at !== undefined && session.at !== null ? session.at : null)),
            });
          }
          metaRef.current = map;
        }).catch(function () {});
        return function () { alive = false; clearTimeout(focusTimer); };
      }, [visible]);

      // Debounced live search.
      React.useEffect(function () {
        const trimmed = query.trim();
        if (!trimmed) {
          seqRef.current += 1;
          setRows([]); setStatus('idle'); setHasMore(false); setErrorText('');
          return;
        }
        const seq = ++seqRef.current;
        let alive = true;
        setStatus('searching'); setErrorText('');
        const timer = setTimeout(function () {
          search(trimmed).then(function (value) {
            if (!alive || seqRef.current !== seq) return;
            const hits = [];
            const items = value && Array.isArray(value.items) ? value.items : [];
            for (const item of items) {
              const id = String(item.sessionId);
              const meta = metaRef.current.get(id) || {};
              hits.push({
                sessionId: id,
                snippet: flatten(item.snippet),
                title: (typeof item.title === 'string' && item.title) || meta.title || '',
                at: meta.at !== undefined && meta.at !== null ? meta.at : (item.at !== undefined ? item.at : null),
              });
            }
            setRows(hits);
            setHasMore(Boolean(value && value.hasMore === true));
            setStatus('ready');
            setSelected(0);
          }).catch(function (error) {
            if (!alive || seqRef.current !== seq) return;
            setStatus('error');
            setErrorText(error && typeof error.message === 'string' ? error.message : String(error));
          });
        }, 250);
        return function () { alive = false; clearTimeout(timer); };
      }, [query]);

      // Keep the selection visible.
      React.useEffect(function () {
        const list = listRef.current;
        if (!list) return;
        const node = list.children[selected];
        if (node && node.scrollIntoView) node.scrollIntoView({ block: 'nearest' });
      }, [selected, rows]);

      // Esc closes while visible.
      React.useEffect(function () {
        if (!visible) return;
        const onKey = function (event) {
          if (event.key === 'Escape') { event.preventDefault(); setOpen(false); }
        };
        document.addEventListener('keydown', onKey, true);
        return function () { document.removeEventListener('keydown', onKey, true); };
      }, [visible]);

      if (!visible) return null;

      const pick = function (row) {
        if (!row) return;
        const opened = openSession(row.sessionId);
        if (opened) setOpen(false);
      };

      const onInputKeyDown = function (event) {
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          setRows(function (current) { setSelected(Math.min(current.length - 1, selected + 1)); return current; });
        } else if (event.key === 'ArrowUp') {
          event.preventDefault();
          setSelected(Math.max(0, selected - 1));
        } else if (event.key === 'Enter') {
          event.preventDefault();
          pick(rows[selected]);
        }
      };

      let body;
      if (status === 'error') {
        body = h('div', { className: 'ssp-status' }, h('span', { className: 'ssp-error' }, t('loadFailed') + ': ' + errorText));
      } else if (status === 'searching' && rows.length === 0) {
        body = h('div', { className: 'ssp-status' }, t('searching'));
      } else if (!query.trim()) {
        body = h('div', { className: 'ssp-empty' }, t('emptyQuery'));
      } else if (rows.length === 0 && status === 'ready') {
        body = h('div', { className: 'ssp-empty' }, t('noMatch'));
      } else {
        body = h('div', { className: 'ssp-list', ref: listRef }, rows.map(function (row, index) {
          return h(Row, {
            key: row.sessionId + ':' + index,
            row: row,
            selected: index === selected,
            query: query.trim(),
            t: t,
            onHover: function () { setSelected(index); },
            onPick: function () { pick(row); },
          });
        }));
      }

      return h('div', null,
        h('div', { className: 'ssp-backdrop', onMouseDown: function () { setOpen(false); } }),
        h('div', { className: 'ssp-panel', role: 'dialog', 'aria-label': t('openLabel') },
          h('input', {
            ref: inputRef,
            className: 'ssp-input',
            type: 'text',
            value: query,
            placeholder: t('placeholder'),
            onChange: function (event) { setQuery(event.target.value); },
            onKeyDown: onInputKeyDown,
            spellCheck: false,
          }),
          body,
          h('div', { className: 'ssp-foot' },
            h('span', null,
              rows.length > 0 ? t('results', { n: rows.length }) + (hasMore ? ' · ' + t('hasMore') : '') : ''
            ),
            h('span', null, t('hint'))
          )
        )
      );
    }

    return {
      inject: ['slots', 'locale', 'shortcuts', 'remote', 'remote.session'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'session-search: dictionary');
        const t = ctx.locale.bind(NS);
        ensureStylesheet();

        // Remote callers: unwrap RemoteResult envelopes when present, so both
        // gateway-style values and manager-style envelopes work.
        const unwrap = function (answer) {
          if (answer && typeof answer === 'object' && 'ok' in answer) {
            if (answer.ok) return answer.value;
            const detail = answer.error && (answer.error.diagnostic || answer.error.message || answer.error.code);
            throw new Error(detail || 'session remote call failed');
          }
          return answer;
        };

        const search = async function (query) {
          return unwrap(await ctx.remote.session.search({ query: query }));
        };

        const listSessions = async function () {
          const value = unwrap(await ctx.remote.session.list({}));
          if (value && Array.isArray(value.items)) return value.items;
          if (Array.isArray(value)) return value;
          return [];
        };

        const openSession = function (sessionId) {
          const uiWorkspace = ctx.get('uiWorkspace');
          if (uiWorkspace && typeof uiWorkspace.openSession === 'function') {
            uiWorkspace.openSession(sessionId);
            return true;
          }
          console.error('[session-search] uiWorkspace.openSession unavailable');
          return false;
        };

        ctx.slots.inject('shell.overlay', () => {
          // Global shortcut. Default Ctrl+Shift+K on every platform; users
          // can rebind it in Settings > shortcuts like any other command.
          const defaults = {};
          for (const runtime of ['desktop', 'web']) {
            for (const platform of ['macos', 'windows', 'linux']) {
              defaults[runtime + ':' + platform] = { code: 'KeyK', modifiers: ['primary', 'alt'] };
            }
          }
          let disposeCommand = function () {};
          try {
            disposeCommand = ctx.shortcuts.register({
              id: 'sessionSearch.open',
              label: () => t('openLabel'),
              aliases: ['session search', '会话搜索', '全局搜索'],
              defaults: defaults,
              regions: ['page', 'editable'],
              resolve: function (frame) {
                const modal = frame && frame.modal;
                if (modal !== null && modal !== undefined) return { status: 'blocked', reason: 'modal' };
                return { status: 'handled', run: toggleOpen };
              },
            });
          } catch (error) {
            console.error('[session-search] shortcut registration failed', error);
          }

          const disposeSlot = ctx.slots.register({
            name: 'shell.overlay',
            id: 'session-search',
            locale: NS,
            inject: () => ({ t, search, listSessions, openSession }),
          }, Popup);

          return function () {
            disposeCommand();
            disposeSlot();
          };
        });

        return function () {
          removeStylesheet();
        };
      },
    };
  },
});
