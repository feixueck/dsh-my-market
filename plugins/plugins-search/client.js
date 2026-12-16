// Plugins-search (Client half).
//
// Contributes one slot entry:
//   `plugins.tab` -> a "搜索" tab on the Plugins page, listing every bundle and
//   plugin row the Host reports through the `pluginManager` Remote, filtered by
//   a live search box (name, localized title, and description match), with
//   inline enable / disable and uninstall controls.
//
// The factory stays side-effect-free: every registration, dictionary, and
// stylesheet lives inside `apply` and is disposed with the owning context.

window.__ModuleLoader__.load({
  id: '@local/plugins-search',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const NS = 'plugins-search';
    const TAB_ID = 'plugins-search';

    const zh = {
      tab: '搜索',
      placeholder: '搜索已安装的插件（名称 / 描述）…',
      hint: '输入关键字即时过滤，支持包名、标题与描述',
      count: '共 {total} 个 · 命中 {hits} 个',
      emptyQuery: '输入关键字开始搜索',
      noMatch: '没有匹配的插件',
      loading: '正在读取已安装插件…',
      loadFailed: '读取插件列表失败，请稍后重试',
      retry: '重试',
      enabled: '已启用',
      disabled: '已停用',
      official: '官方',
      local: '本地',
      version: 'v{v}',
      uninstall: '卸载',
      uninstallConfirm: '确定卸载 {name} 吗？该插件将从配置中移除。',
      removing: '正在卸载…',
      removeOk: '已卸载',
      removeRestart: '已卸载，重启 DSH 后完全生效',
      removeFailed: '卸载失败：{reason}',
      enable: '启用',
      disable: '禁用',
      enabling: '正在启用…',
      disabling: '正在禁用…',
      enableOk: '已启用',
      disableOk: '已禁用',
      enableRestart: '已启用，重启 DSH 后生效',
      disableRestart: '已禁用，重启 DSH 后生效',
      toggleOverridden: '操作已被更高优先级配置覆盖',
      toggleCancelled: '操作已取消',
      toggleFailed: '操作失败：{reason}',
      readOnlyTip: '该插件为只读，无法切换状态',
    };

    const en = {
      tab: 'Search',
      placeholder: 'Search installed plugins (name / description)…',
      hint: 'Filter live by package name, title, or description',
      count: '{total} total · {hits} matched',
      emptyQuery: 'Type to start searching',
      noMatch: 'No matching plugins',
      loading: 'Loading installed plugins…',
      loadFailed: 'Failed to load the plugin list; try again later',
      retry: 'Retry',
      enabled: 'Enabled',
      disabled: 'Disabled',
      official: 'Official',
      local: 'Local',
      version: 'v{v}',
      uninstall: 'Uninstall',
      uninstallConfirm: 'Uninstall {name}? The plugin will be removed from the profile.',
      removing: 'Removing…',
      removeOk: 'Uninstalled',
      removeRestart: 'Uninstalled; restart DSH to fully apply',
      removeFailed: 'Uninstall failed: {reason}',
      enable: 'Enable',
      disable: 'Disable',
      enabling: 'Enabling…',
      disabling: 'Disabling…',
      enableOk: 'Enabled',
      disableOk: 'Disabled',
      enableRestart: 'Enabled; restart DSH to apply',
      disableRestart: 'Disabled; restart DSH to apply',
      toggleOverridden: 'Overridden by a higher-priority configuration',
      toggleCancelled: 'Cancelled',
      toggleFailed: 'Action failed: {reason}',
      readOnlyTip: 'Read-only; cannot toggle',
    };

    // ─── Styles ─────────────────────────────────────────────────────────────
    // Surfaces and controls use host theme tokens.
    const STYLE_CSS = `
.ps-root {
  display: flex;
  flex-direction: column;
  min-height: 0;
  height: 100%;
  color: var(--dsw-alias-label-primary);
}
.ps-toolbar {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 4px 0 14px;
}
.ps-search {
  width: 100%;
  box-sizing: border-box;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 8px;
  padding: 10px 12px;
  font: inherit;
  font-size: 14px;
}
.ps-search:focus {
  outline: none;
  border-color: var(--dsw-alias-brand-primary);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary) 25%, transparent);
}
.ps-meta {
  display: flex;
  align-items: baseline;
  gap: 10px;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
}
.ps-count { font-weight: 600; }
.ps-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-bottom: 24px;
}
.ps-row {
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1);
  padding: 10px 14px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.ps-row-top {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.ps-title {
  font-size: 14px;
  font-weight: 600;
}
.ps-name {
  font-family: var(--dsw-alias-font-mono, ui-monospace, monospace);
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
}
.ps-badge {
  margin-left: auto;
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 11px;
  white-space: nowrap;
}
.ps-badge-on {
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, transparent);
  color: var(--dsw-alias-brand-primary);
}
.ps-badge-off {
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
}
.ps-tag {
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 11px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
  white-space: nowrap;
}
.ps-desc {
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--dsw-alias-label-secondary);
}
.ps-empty {
  padding: 40px 16px;
  text-align: center;
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
}
.ps-toggle {
  margin-left: 8px;
  padding: 2px 10px;
  border-radius: 6px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
  white-space: nowrap;
}
.ps-toggle:hover:not(:disabled) {
  background: var(--dsw-alias-bg-layer-2);
}
.ps-toggle-enable {
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 50%, transparent);
  color: var(--dsw-alias-brand-primary);
}
.ps-toggle-enable:hover:not(:disabled) {
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent);
}
.ps-toggle:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.ps-uninstall {
  margin-left: 8px;
  padding: 2px 10px;
  border-radius: 6px;
  border: 1px solid color-mix(in srgb, #e5484d 45%, transparent);
  background: transparent;
  color: #e5484d;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ps-uninstall:hover:not(:disabled) {
  background: color-mix(in srgb, #e5484d 12%, transparent);
}
.ps-uninstall:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.ps-note {
  font-size: 12px;
  line-height: 1.4;
}
.ps-note-ok {
  color: #30a46c;
}
.ps-note-restart {
  color: var(--dsw-alias-label-secondary);
}
.ps-note-error {
  color: #e5484d;
  word-break: break-word;
}
.ps-row-error {
  border-color: color-mix(in srgb, #e5484d 40%, transparent);
}
.ps-status {
  padding: 40px 16px;
  text-align: center;
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}
.ps-retry {
  padding: 6px 14px;
  border-radius: 6px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}
`;

    function ensureStylesheet() {
      if (typeof document === 'undefined') return;
      if (document.querySelector('style[data-plugin="@local/plugins-search"]') !== null) return;
      const tag = document.createElement('style');
      tag.dataset.plugin = '@local/plugins-search';
      tag.textContent = STYLE_CSS;
      document.head.appendChild(tag);
    }

    function removeStylesheet() {
      if (typeof document === 'undefined') return;
      document.querySelectorAll('style[data-plugin="@local/plugins-search"]').forEach((tag) => tag.remove());
    }

    // ─── Localized meta helpers ────────────────────────────────────────────
    // PluginLocalizedMeta.{title,description} is LocalizedText: a plain string
    // or a map of language -> text. Pick by navigator languages with a
    // first-available fallback.
    function preferredLanguages() {
      const langs = [];
      if (typeof navigator !== 'undefined' && Array.isArray(navigator.languages)) langs.push(...navigator.languages);
      if (typeof navigator !== 'undefined' && typeof navigator.language === 'string') langs.push(navigator.language);
      langs.push('zh-CN', 'zh', 'en');
      const out = [];
      for (const lang of langs) {
        const lower = String(lang).toLowerCase();
        if (!out.includes(lower)) out.push(lower);
        const base = lower.split('-')[0];
        if (!out.includes(base)) out.push(base);
      }
      return out;
    }

    function resolveLocalized(value, languages) {
      if (typeof value === 'string') return value;
      if (value && typeof value === 'object') {
        for (const lang of languages) {
          const hit = value[lang];
          if (typeof hit === 'string' && hit.length > 0) return hit;
        }
        for (const hit of Object.values(value)) {
          if (typeof hit === 'string' && hit.length > 0) return hit;
        }
      }
      return '';
    }

    // ─── One searchable row ────────────────────────────────────────────────
    function PluginRow(props) {
      const { item, t, onToggle, onUninstall, onChanged, onRemoved } = props;
      const [busy, setBusy] = React.useState(false); // false | 'toggling' | 'removing'
      const [note, setNote] = React.useState(null); // { kind: 'ok'|'restart'|'error', text }

      const toggle = () => {
        if (busy || item.readOnlyReason) return;
        const nextEnabled = !item.enabled;
        setBusy('toggling');
        setNote(null);
        Promise.resolve(onToggle(item, nextEnabled))
          .then((result) => {
            setBusy(false);
            const app = result && result.application;
            if (app === 'cancelled') {
              setNote({ kind: 'restart', text: t('toggleCancelled') });
            } else if (app === 'overridden') {
              setNote({ kind: 'restart', text: t('toggleOverridden') });
            } else if (app === 'restart-required' || (result && result.restartRequired === true)) {
              setNote({ kind: 'restart', text: t(nextEnabled ? 'enableRestart' : 'disableRestart') });
            } else {
              setNote({ kind: 'ok', text: t(nextEnabled ? 'enableOk' : 'disableOk') });
            }
            if (typeof onChanged === 'function') onChanged();
          })
          .catch((error) => {
            setBusy(false);
            const reason = error && typeof error.message === 'string' ? error.message : String(error);
            setNote({ kind: 'error', text: t('toggleFailed', { reason }) });
          });
      };

      const uninstall = () => {
        if (busy) return;
        if (!window.confirm(t('uninstallConfirm', { name: item.title || item.name }))) return;
        setBusy('removing');
        setNote(null);
        Promise.resolve(onUninstall(item))
          .then((result) => {
            setBusy(false);
            const restart = result && (result.restartRequired === true || result.application === 'restart-required');
            setNote({ kind: 'restart', text: restart ? t('removeRestart') : t('removeOk') });
            if (!restart) setNote({ kind: 'ok', text: t('removeOk') });
            if (typeof onRemoved === 'function') onRemoved();
          })
          .catch((error) => {
            setBusy(false);
            const reason = error && typeof error.message === 'string' ? error.message : String(error);
            setNote({ kind: 'error', text: t('removeFailed', { reason }) });
          });
      };

      const badges = [];
      badges.push(
        item.enabled
          ? h('span', { className: 'ps-badge ps-badge-on', key: 'state' }, t('enabled'))
          : h('span', { className: 'ps-badge ps-badge-off', key: 'state' }, t('disabled'))
      );

      const toggleLabel = busy === 'toggling'
        ? t(item.enabled ? 'disabling' : 'enabling')
        : t(item.enabled ? 'disable' : 'enable');

      return h(
        'div',
        { className: 'ps-row' + (note && note.kind === 'error' ? ' ps-row-error' : '') },
        h(
          'div',
          { className: 'ps-row-top' },
          h('span', { className: 'ps-title' }, item.title),
          item.version ? h('span', { className: 'ps-tag' }, t('version', { v: item.version })) : null,
          item.kind === 'official' ? h('span', { className: 'ps-tag' }, t('official')) : null,
          item.kind === 'local' ? h('span', { className: 'ps-tag' }, t('local')) : null,
          badges,
          h(
            'button',
            {
              type: 'button',
              className: 'ps-toggle' + (item.enabled ? '' : ' ps-toggle-enable'),
              onClick: toggle,
              disabled: Boolean(busy) || Boolean(item.readOnlyReason),
              title: item.readOnlyReason ? t('readOnlyTip') : item.name,
            },
            toggleLabel
          ),
          item.removable
            ? h(
                'button',
                {
                  type: 'button',
                  className: 'ps-uninstall',
                  onClick: uninstall,
                  disabled: Boolean(busy),
                  title: item.name,
                },
                busy === 'removing' ? t('removing') : t('uninstall')
              )
            : null
        ),
        h('div', { className: 'ps-name' }, item.name),
        item.description ? h('div', { className: 'ps-desc' }, item.description) : null,
        note ? h('div', { className: 'ps-note ps-note-' + note.kind }, note.text) : null
      );
    }

    // ─── The search tab ────────────────────────────────────────────────────
    function SearchTab(props) {
      const { t, loadAll, toggleEnabled, uninstallBundle } = props;
      const [query, setQuery] = React.useState('');
      const [items, setItems] = React.useState(null); // null = not loaded yet
      const [status, setStatus] = React.useState('loading'); // loading | ready | error
      const languages = React.useMemo(preferredLanguages, []);

      const load = React.useCallback(() => {
        let alive = true;
        setStatus('loading');
        Promise.resolve(loadAll())
          .then((rows) => {
            if (!alive) return;
            setItems(rows);
            setStatus('ready');
          })
          .catch((error) => {
            console.error('[plugins-search] failed to load plugins', error);
            if (alive) setStatus('error');
          });
        return () => { alive = false; };
      }, [loadAll]);

      React.useEffect(load, [load]);

      const normalized = query.trim().toLowerCase();
      const hits = items
        ? items.filter((item) => {
            if (normalized.length === 0) return true;
            return (
              item.name.toLowerCase().includes(normalized) ||
              item.title.toLowerCase().includes(normalized) ||
              item.description.toLowerCase().includes(normalized)
            );
          })
        : [];

      let body;
      if (status === 'error') {
        body = h(
          'div',
          { className: 'ps-status' },
          t('loadFailed'),
          h('button', { type: 'button', className: 'ps-retry', onClick: load }, t('retry'))
        );
      } else if (status === 'loading' && items === null) {
        body = h('div', { className: 'ps-status' }, t('loading'));
      } else if (hits.length === 0) {
        body = h(
          'div',
          { className: 'ps-empty' },
          normalized.length === 0 ? t('emptyQuery') : t('noMatch')
        );
      } else {
        body = h(
          'div',
          { className: 'ps-list' },
          hits.map((item) =>
            h(PluginRow, {
              key: item.key,
              item,
              t,
              onToggle: toggleEnabled,
              onUninstall: uninstallBundle,
              onChanged: () => {
                setTimeout(load, 150);
              },
              onRemoved: () => {
                // Refresh the list after a short delay so the removed plugin
                // disappears (the Host change event may take a moment).
                setTimeout(load, 300);
              },
            })
          )
        );
      }

      return h(
        'div',
        { className: 'ps-root' },
        h(
          'div',
          { className: 'ps-toolbar' },
          h('input', {
            className: 'ps-search',
            type: 'search',
            value: query,
            placeholder: t('placeholder'),
            onChange: (event) => setQuery(event.target.value),
            autoFocus: true,
          }),
          items !== null && status === 'ready'
            ? h(
                'div',
                { className: 'ps-meta' },
                h('span', { className: 'ps-count' }, t('count', { total: items.length, hits: hits.length })),
                h('span', null, t('hint'))
              )
            : null
        ),
        body
      );
    }

    return {
      inject: ['slots', 'locale', 'remote', 'remote.pluginManager'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'plugins-search: dictionary');
        const t = ctx.locale.bind(NS);
        ensureStylesheet();

        // One read per tab mount: bundles plus the live plugin rows, flattened
        // into searchable entries. Read-only; never mutates the profile.
        const loadAll = async () => {
          // The manager Remote answers RemoteResult envelopes (`{ ok, value }`),
          // matching the official Plugins page's own read path; unwrap them.
          const [bundlesAnswer, pluginsAnswer] = await Promise.all([
            ctx.remote.pluginManager.listBundles({}),
            ctx.remote.pluginManager.listPlugins().catch(() => null),
          ]);
          if (bundlesAnswer && bundlesAnswer.ok === false) {
            throw new Error('plugin-manager/list-bundles-failed');
          }
          const bundles = bundlesAnswer && Array.isArray(bundlesAnswer.value)
            ? bundlesAnswer.value
            : Array.isArray(bundlesAnswer) ? bundlesAnswer : [];
          const plugins = pluginsAnswer && Array.isArray(pluginsAnswer.value)
            ? pluginsAnswer.value
            : Array.isArray(pluginsAnswer) ? pluginsAnswer : [];
          const languages = preferredLanguages();
          const rows = [];
          const seenBundleNames = new Set();

          for (const bundle of bundles) {
            // Only installed bundles: catalog entries the profile has not
            // installed are noise for an installed-plugins search.
            if (bundle.installed !== true) continue;
            const bundleKey = bundle.name;
            if (seenBundleNames.has(bundleKey)) continue;
            seenBundleNames.add(bundleKey);
            const title = resolveLocalized(bundle.meta && bundle.meta.title, languages)
              || bundle.description
              || bundle.name;
            const description = resolveLocalized(bundle.meta && bundle.meta.description, languages)
              || (typeof bundle.description === 'string' ? bundle.description : '')
              || '';
            rows.push({
              key: `bundle:${bundle.name}`,
              type: 'bundle',
              name: bundle.name,
              title,
              description,
              version: typeof bundle.version === 'string' ? bundle.version : null,
              enabled: bundle.enabled === true,
              kind: bundle.official === true ? 'official' : 'local',
              removable: bundle.removable === true,
              readOnlyReason: bundle.readOnlyReason || null,
            });
          }

          // Dedupe: listPlugins() reports every live Loader entry, including
          // the rows bundles declare; the official page treats bundles as the
          // primary record, so a plugin whose module belongs to an (already
          // listed) bundle is skipped.
          const bundleNames = new Set(bundles.map((bundle) => bundle.name));
          const bundleRowModules = new Set(
            bundles.flatMap((bundle) => (Array.isArray(bundle.rows) ? bundle.rows : []).map((row) => row.moduleName))
          );

          for (const plugin of plugins) {
            const moduleName = plugin.moduleName || plugin.entryId || '';
            if (!moduleName) continue;
            if (bundleNames.has(moduleName) || bundleRowModules.has(moduleName)) continue;
            const name = plugin.entryId || plugin.moduleName || '';
            if (!name) continue;
            const title = resolveLocalized(plugin.meta && plugin.meta.title, languages) || name;
            const description = resolveLocalized(plugin.meta && plugin.meta.description, languages) || '';
            rows.push({
              key: `plugin:${name}`,
              type: 'plugin',
              entryId: plugin.entryId || name,
              name: plugin.moduleName || name,
              title,
              description,
              version: null,
              enabled: plugin.enabled === true,
              kind: 'official',
              removable: false,
              readOnlyReason: plugin.readOnlyReason || null,
            });
          }

          rows.sort((a, b) => a.title.localeCompare(b.title));
          return rows;
        };

        // Enable or disable one bundle or standalone plugin through the manager Remote.
        const toggleEnabled = async (item, nextEnabled) => {
          const answer = item.type === 'plugin'
            ? await ctx.remote.pluginManager.setPluginEnabled(item.entryId, nextEnabled)
            : await ctx.remote.pluginManager.setBundleEnabled(item.name, nextEnabled);
          if (answer && answer.ok === false) {
            const detail = answer.error && (answer.error.message || answer.error.diagnostic || answer.error.code);
            throw new Error(detail || 'toggle-failed');
          }
          const value = answer && answer.value ? answer.value : answer;
          if (value && value.application === 'failed') {
            const detail = value.error && (value.error.diagnostic || value.error.code);
            throw new Error(detail || 'toggle-failed');
          }
          return value;
        };

        // Uninstall one installed bundle through the manager Remote. The
        // RemoteResult envelope is unwrapped; failures reject with a message.
        const uninstallBundle = async (item) => {
          const answer = await ctx.remote.pluginManager.removeBundle(item.name);
          if (answer && answer.ok === false) {
            const detail = answer.error && (answer.error.diagnostic || answer.error.code);
            throw new Error(detail || 'remove-bundle-failed');
          }
          const value = answer && answer.value ? answer.value : answer;
          if (value && value.application === 'failed') {
            const detail = value.error && (value.error.diagnostic || value.error.code);
            throw new Error(detail || 'remove-bundle-failed');
          }
          return value;
        };

        ctx.slots.inject('plugins.tab', () =>
          ctx.slots.register(
            {
              name: 'plugins.tab',
              id: TAB_ID,
              label: () => t('tab'),
              locale: NS,
              inject: () => ({ t, loadAll, toggleEnabled, uninstallBundle }),
            },
            SearchTab
          )
        );

        return () => {
          removeStylesheet();
        };
      },
    };
  },
});
