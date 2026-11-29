// Exchange-rate calculator plugin (Client half).
//
// Contributes two slot entries:
//   1. `sidebar.panellist` -> the left-sidebar glyph + label (the entry)
//   2. `main` (keyed)      -> the calculator panel content
//
// Enter an amount in any one currency and all the other currencies update
// immediately. Rates are fetched from a free public endpoint and cached in
// localStorage; built-in fallback rates keep the tool usable offline.
//
// The factory stays side-effect-free: every registration, dictionary, and
// stylesheet lives inside `apply` and is disposed with the owning context.

window.__ModuleLoader__.load({
  id: '@local/exchange-rate',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const NS = 'exchange-rate';
    const PANEL_ID = 'exchange-rate';
    const STORAGE_KEY = 'dsh-exchange-rate/v1';
    const RATE_API = 'https://open.er-api.com/v6/latest/CNY';

    // Fallback rates: units of each currency per 1 CNY.
    const FALLBACK = {
      CNY: 1,
      JPY: 23.87,
      MYR: 0.62,
      PHP: 7.9,
      SGD: 0.185,
      THB: 4.8,
      VND: 3550,
    };

    const CURRENCIES = [
      { code: 'CNY', flag: '🇨🇳', symbol: '¥', digits: 2 },
      { code: 'JPY', flag: '🇯🇵', symbol: '¥', digits: 0 },
      { code: 'MYR', flag: '🇲🇾', symbol: 'RM', digits: 2 },
      { code: 'PHP', flag: '🇵🇭', symbol: '₱', digits: 2 },
      { code: 'SGD', flag: '🇸🇬', symbol: 'S$', digits: 2 },
      { code: 'THB', flag: '🇹🇭', symbol: '฿', digits: 2 },
      { code: 'VND', flag: '🇻🇳', symbol: '₫', digits: 0 },
    ];

    const zh = {
      panel: '汇率换算',
      title: '汇率换算',
      subtitle: '人民币 · 日元 · 东南亚五国',
      hint: '在任意一种货币里输入金额，其他货币会自动换算。',
      active: '输入中',
      refresh: '刷新汇率',
      refreshing: '更新中…',
      live: '实时汇率',
      offline: '内置汇率',
      updated: '更新于',
      never: '尚未联网更新',
      note: '汇率为参考值，实际成交以银行或兑换点为准。',
      loadError: '实时汇率获取失败，已使用缓存或内置汇率。',
      clear: '清空',
      rateLine: '1 人民币 ≈',
    };

    const en = {
      panel: 'Exchange rates',
      title: 'Exchange rates',
      subtitle: 'CNY · Japanese yen · Southeast Asia',
      hint: 'Type an amount in any currency; the others convert automatically.',
      active: 'Editing',
      refresh: 'Refresh rates',
      refreshing: 'Updating…',
      live: 'Live rates',
      offline: 'Built-in rates',
      updated: 'Updated',
      never: 'Not updated online yet',
      note: 'Rates are indicative; actual exchange may differ at banks or counters.',
      loadError: 'Could not fetch live rates; using cached or built-in rates.',
      clear: 'Clear',
      rateLine: '1 CNY ≈',
    };

    const ja = {
      panel: '為替レート',
      title: '為替レート',
      subtitle: '人民元 · 日本円 · 東南アジア5か国',
      hint: 'いずれかの通貨に金額を入力すると、他の通貨が自動換算されます。',
      active: '入力中',
      refresh: 'レート更新',
      refreshing: '更新中…',
      live: 'リアルタイム',
      offline: '内蔵レート',
      updated: '更新',
      never: 'まだオンライン更新なし',
      note: 'レートは参考値です。実際のレートは銀行等で異なります。',
      loadError: 'レートを取得できませんでした。キャッシュまたは内蔵レートを使用中。',
      clear: 'クリア',
      rateLine: '1 元 ≈',
    };

    const es = {
      panel: 'Tipos de cambio',
      title: 'Tipos de cambio',
      subtitle: 'Yuan chino · Yen japonés · Sudeste asiático',
      hint: 'Escribe un importe en cualquier moneda; las demás se convierten automáticamente.',
      active: 'Editando',
      refresh: 'Actualizar tipos',
      refreshing: 'Actualizando…',
      live: 'Tipos en vivo',
      offline: 'Tipos integrados',
      updated: 'Actualizado',
      never: 'Aún sin actualización en línea',
      note: 'Los tipos son orientativos; el cambio real puede variar en bancos.',
      loadError: 'No se pudieron obtener los tipos; se usan los cached o integrados.',
      clear: 'Borrar',
      rateLine: '1 CNY ≈',
    };

    const fr = {
      panel: 'Taux de change',
      title: 'Taux de change',
      subtitle: 'Yuan chinois · Yen japonais · Asie du Sud-Est',
      hint: 'Saisissez un montant dans une devise ; les autres se convertissent automatiquement.',
      active: 'Saisie',
      refresh: 'Actualiser les taux',
      refreshing: 'Mise à jour…',
      live: 'Taux en direct',
      offline: 'Taux intégrés',
      updated: 'Mis à jour',
      never: 'Pas encore mis à jour en ligne',
      note: 'Les taux sont indicatifs ; le taux réel peut varier en banque.',
      loadError: 'Impossible de récupérer les taux ; utilisation du cache ou des taux intégrés.',
      clear: 'Effacer',
      rateLine: '1 CNY ≈',
    };

    const de = {
      panel: 'Wechselkurse',
      title: 'Wechselkurse',
      subtitle: 'Chinesischer Yuan · Japanischer Yen · Südostasien',
      hint: 'Betrag in einer Währung eingeben; die anderen werden automatisch umgerechnet.',
      active: 'Eingabe',
      refresh: 'Kurse aktualisieren',
      refreshing: 'Aktualisierung…',
      live: 'Live-Kurse',
      offline: 'Integrierte Kurse',
      updated: 'Aktualisiert',
      never: 'Noch nicht online aktualisiert',
      note: 'Kurse sind Richtwerte; der tatsächliche Kurs kann in Banken abweichen.',
      loadError: 'Kurse konnten nicht geladen werden; zwischengespeicherte oder integrierte Kurse werden verwendet.',
      clear: 'Leeren',
      rateLine: '1 CNY ≈',
    };

    const ru = {
      panel: 'Курсы валют',
      title: 'Курсы валют',
      subtitle: 'Китайский юань · Японская иена · Юго-Восточная Азия',
      hint: 'Введите сумму в любой валюте — остальные пересчитаются автоматически.',
      active: 'Ввод',
      refresh: 'Обновить курсы',
      refreshing: 'Обновление…',
      live: 'Актуальные курсы',
      offline: 'Встроенные курсы',
      updated: 'Обновлено',
      never: 'Ещё не обновлялось онлайн',
      note: 'Курсы ориентировочные; реальный курс в банке может отличаться.',
      loadError: 'Не удалось получить курсы; используются кэшированные или встроенные.',
      clear: 'Очистить',
      rateLine: '1 CNY ≈',
    };

    const pt = {
      panel: 'Taxas de câmbio',
      title: 'Taxas de câmbio',
      subtitle: 'Yuan chinês · Iene japonês · Sudeste Asiático',
      hint: 'Digite um valor em qualquer moeda; as demais são convertidas automaticamente.',
      active: 'Editando',
      refresh: 'Atualizar taxas',
      refreshing: 'Atualizando…',
      live: 'Taxas ao vivo',
      offline: 'Taxas integradas',
      updated: 'Atualizado',
      never: 'Ainda não atualizado online',
      note: 'As taxas são indicativas; a taxa real pode variar em bancos.',
      loadError: 'Não foi possível obter as taxas; usando as em cache ou integradas.',
      clear: 'Limpar',
      rateLine: '1 CNY ≈',
    };

    function nameOf(code, t) {
      const key = 'cur_' + code;
      return typeof t(key) === 'string' ? t(key) : code;
    }

    // Names are supplied as extra dictionary keys below via the locale service.
    const names = {
      zh: { CNY: '人民币', JPY: '日元', MYR: '马来西亚林吉特', PHP: '菲律宾比索', SGD: '新加坡元', THB: '泰铢', VND: '越南盾' },
      en: { CNY: 'Chinese yuan', JPY: 'Japanese yen', MYR: 'Malaysian ringgit', PHP: 'Philippine peso', SGD: 'Singapore dollar', THB: 'Thai baht', VND: 'Vietnamese dong' },
      ja: { CNY: '人民元', JPY: '日本円', MYR: 'マレーシア・リンギット', PHP: 'フィリピン・ペソ', SGD: 'シンガポール・ドル', THB: 'タイ・バーツ', VND: 'ベトナム・ドン' },
      es: { CNY: 'Yuan chino', JPY: 'Yen japonés', MYR: 'Ringgit malasio', PHP: 'Peso filipino', SGD: 'Dólar singapurense', THB: 'Baht tailandés', VND: 'Dong vietnamita' },
      fr: { CNY: 'Yuan chinois', JPY: 'Yen japonais', MYR: 'Ringgit malaisien', PHP: 'Peso philippin', SGD: 'Dollar singapourien', THB: 'Baht thaïlandais', VND: 'Dong vietnamien' },
      de: { CNY: 'Chinesischer Yuan', JPY: 'Japanischer Yen', MYR: 'Malaysischer Ringgit', PHP: 'Philippinischer Peso', SGD: 'Singapur-Dollar', THB: 'Thailändischer Baht', VND: 'Vietnamesischer Dong' },
      ru: { CNY: 'Китайский юань', JPY: 'Японская иена', MYR: 'Малайзийский ринггит', PHP: 'Филиппинское песо', SGD: 'Сингапурский доллар', THB: 'Тайский бат', VND: 'Вьетнамский донг' },
      pt: { CNY: 'Yuan chinês', JPY: 'Iene japonês', MYR: 'Ringgit malaio', PHP: 'Peso filipino', SGD: 'Dólar singapurense', THB: 'Baht tailandês', VND: 'Dong vietnamita' },
    };

    const DICTS = { zh, en, ja, es, fr, de, ru, pt };
    // Merge currency names into each dictionary so t('cur_XXX') resolves.
    Object.keys(DICTS).forEach(function (lang) {
      Object.keys(names[lang]).forEach(function (code) {
        DICTS[lang]['cur_' + code] = names[lang][code];
      });
    });

    function currentLang() {
      try {
        var lang = (navigator.language || 'en').toLowerCase();
        if (lang.indexOf('zh') === 0) return 'zh';
        if (lang.indexOf('ja') === 0) return 'ja';
        if (lang.indexOf('es') === 0) return 'es';
        if (lang.indexOf('fr') === 0) return 'fr';
        if (lang.indexOf('de') === 0) return 'de';
        if (lang.indexOf('ru') === 0) return 'ru';
        if (lang.indexOf('pt') === 0) return 'pt';
      } catch (error) {
        /* keep en */
      }
      return 'en';
    }

    function readCached() {
      try {
        var cached = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || 'null');
        if (cached && cached.rates && typeof cached.rates === 'object') {
          return { rates: Object.assign({}, FALLBACK, cached.rates), updatedAt: cached.updatedAt || null };
        }
      } catch (error) {
        /* ignore corrupt cache */
      }
      return { rates: Object.assign({}, FALLBACK), updatedAt: null };
    }

    function writeCached(rates, updatedAt) {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ rates: rates, updatedAt: updatedAt }));
      } catch (error) {
        /* storage may be unavailable */
      }
    }

    // Format a plain, editable numeric string (no grouping, so it can be typed into).
    function plain(value, digits) {
      if (!Number.isFinite(value)) return '';
      var rounded = Number(value.toFixed(digits));
      return String(rounded);
    }

    // Grouped, human-friendly display string for the summary lines.
    function grouped(value, digits) {
      if (!Number.isFinite(value)) return '—';
      try {
        return value.toLocaleString('en-US', {
          minimumFractionDigits: digits,
          maximumFractionDigits: digits,
        });
      } catch (error) {
        return value.toFixed(digits);
      }
    }

    // ─── Styles ────────────────────────────────────────────────────────────
    // Surfaces and controls use host theme tokens; flag emojis are content.
    const STYLE_CSS = `
.xr-root {
  display: flex;
  flex-direction: column;
  min-height: 0;
  height: 100%;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font: inherit;
}
.xr-header {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 16px 20px 8px;
}
.xr-heading {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
}
.xr-title {
  font-size: 16px;
  font-weight: 650;
}
.xr-subtitle {
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
}
.xr-refresh {
  flex: none;
  padding: 5px 10px;
  border-radius: 6px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.xr-refresh:hover { background: var(--dsw-alias-bg-overlay); }
.xr-refresh:disabled { opacity: 0.5; cursor: default; }
.xr-hint {
  padding: 0 20px 12px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--dsw-alias-label-secondary);
}
.xr-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 0 16px 8px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.xr-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1);
  transition: border-color 120ms ease, box-shadow 120ms ease;
}
.xr-row-active {
  border-color: var(--dsw-alias-brand-primary);
  box-shadow: 0 0 0 1px var(--dsw-alias-brand-primary);
}
.xr-flag { font-size: 20px; line-height: 1; flex: none; }
.xr-meta {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
  width: 104px;
  flex: none;
}
.xr-name {
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.xr-code {
  font-size: 13px;
  font-weight: 650;
  letter-spacing: 0.02em;
}
.xr-input-wrap {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 1;
  min-width: 0;
}
.xr-input {
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  border: 1px solid transparent;
  border-radius: 7px;
  padding: 8px 10px;
  font: inherit;
  font-size: 15px;
  text-align: right;
}
.xr-input:focus {
  outline: none;
  border-color: var(--dsw-alias-brand-primary);
}
.xr-symbol {
  flex: none;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
  min-width: 26px;
  text-align: right;
}
.xr-tag {
  flex: none;
  font-size: 10px;
  padding: 2px 6px;
  border-radius: 999px;
  background: var(--dsw-alias-brand-primary);
  color: #ffffff;
}
.xr-base {
  margin: 4px 20px 0;
  font-size: 11px;
  color: var(--dsw-alias-label-secondary);
}
.xr-foot {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px 20px 20px;
  border-top: 1px solid var(--dsw-alias-border-l1);
  margin-top: 8px;
}
.xr-status {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: var(--dsw-alias-label-secondary);
}
.xr-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--dsw-alias-state-idle-primary);
  flex: none;
}
.xr-dot-live { background: var(--dsw-alias-state-success-primary); }
.xr-dot-offline { background: var(--dsw-alias-state-warn-primary); }
.xr-note {
  font-size: 11px;
  line-height: 1.5;
  color: var(--dsw-alias-label-secondary);
}
.xr-error {
  color: var(--dsw-alias-state-error-primary);
}
`;

    function ensureStylesheet() {
      if (typeof document === 'undefined') return;
      if (document.querySelector('style[data-plugin="@local/exchange-rate"]') !== null) return;
      const tag = document.createElement('style');
      tag.dataset.plugin = '@local/exchange-rate';
      tag.textContent = STYLE_CSS;
      document.head.appendChild(tag);
    }

    function removeStylesheet() {
      if (typeof document === 'undefined') return;
      document.querySelectorAll('style[data-plugin="@local/exchange-rate"]').forEach(function (tag) {
        tag.remove();
      });
    }

    // ─── Sidebar glyph ─────────────────────────────────────────────────────
    function ExchangeGlyph(props) {
      const size = props.size ?? 18;
      return h(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 24 24',
          role: 'img',
          'aria-hidden': true,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.8,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        },
        h('path', {
          d: 'M4 8h13.2m0 0-3.2-3.2M17.2 8 14 11.2',
        }),
        h('path', {
          d: 'M20 16H6.8m0 0 3.2-3.2M6.8 16 10 19.2',
        })
      );
    }

    // ─── Panel ─────────────────────────────────────────────────────────────
    function ExchangePanel(props) {
      const t = props.t;

      const cached = React.useMemo(function () {
        return readCached();
      }, []);

      const [rates, setRates] = React.useState(cached.rates);
      const [source, setSource] = React.useState('CNY');
      const [raw, setRaw] = React.useState('');
      const [updatedAt, setUpdatedAt] = React.useState(cached.updatedAt);
      const [kind, setKind] = React.useState('offline');
      const [refreshing, setRefreshing] = React.useState(false);
      const [refreshKey, setRefreshKey] = React.useState(0);
      const [error, setError] = React.useState('');

      React.useEffect(function () {
        let cancelled = false;
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        setRefreshing(true);

        fetch(RATE_API, { signal: ctrl ? ctrl.signal : undefined })
          .then(function (response) {
            if (!response.ok) throw new Error('HTTP ' + response.status);
            return response.json();
          })
          .then(function (data) {
            if (cancelled) return;
            if (!data || data.result !== 'success' || !data.rates) throw new Error('bad payload');
            const next = Object.assign({}, FALLBACK);
            CURRENCIES.forEach(function (c) {
              const r = data.rates[c.code];
              if (typeof r === 'number' && Number.isFinite(r) && r > 0) next[c.code] = r;
            });
            const now = Date.now();
            setRates(next);
            setUpdatedAt(now);
            setKind('live');
            setError('');
            writeCached(next, now);
          })
          .catch(function (err) {
            if (cancelled) return;
            setKind('offline');
            setError(t('loadError'));
          })
          .then(function () {
            if (!cancelled) setRefreshing(false);
          });

        return function () {
          cancelled = true;
          if (ctrl) ctrl.abort();
        };
      }, [refreshKey]);

      const numeric = parseFloat(raw);
      const hasValue = raw.trim() !== '' && Number.isFinite(numeric);
      const value = hasValue ? numeric : 0;
      const sourceRate = rates[source] || FALLBACK[source] || 1;
      const cnyAmount = value / sourceRate;

      const converted = {};
      CURRENCIES.forEach(function (c) {
        converted[c.code] = cnyAmount * (rates[c.code] || FALLBACK[c.code] || 1);
      });

      const onInput = function (code, text) {
        setSource(code);
        setRaw(text);
      };

      const statusText =
        kind === 'live'
          ? t('live') + (updatedAt ? ' · ' + t('updated') + ' ' + new Date(updatedAt).toLocaleString() : '')
          : t('offline') + (updatedAt ? ' · ' + t('updated') + ' ' + new Date(updatedAt).toLocaleString() : ' · ' + t('never'));

      return h(
        'div',
        { className: 'xr-root' },
        h(
          'header',
          { className: 'xr-header' },
          h(
            'div',
            { className: 'xr-heading' },
            h('span', { className: 'xr-title' }, t('title')),
            h('span', { className: 'xr-subtitle' }, t('subtitle'))
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'xr-refresh',
              onClick: function () {
                setRefreshKey(function (k) {
                  return k + 1;
                });
              },
              disabled: refreshing,
              title: t('refresh'),
            },
            refreshing ? t('refreshing') : t('refresh')
          )
        ),
        h('div', { className: 'xr-hint' }, t('hint')),
        h(
          'div',
          { className: 'xr-list' },
          CURRENCIES.map(function (c) {
            const active = c.code === source;
            return h(
              'div',
              { className: 'xr-row' + (active ? ' xr-row-active' : ''), key: c.code },
              h('span', { className: 'xr-flag' }, c.flag),
              h(
                'span',
                { className: 'xr-meta' },
                h('span', { className: 'xr-name', title: t('cur_' + c.code) }, nameOf(c.code, t)),
                h('span', { className: 'xr-code' }, c.code)
              ),
              h(
                'span',
                { className: 'xr-input-wrap' },
                h('input', {
                  className: 'xr-input',
                  type: 'text',
                  inputMode: 'decimal',
                  value: active ? raw : hasValue ? plain(converted[c.code], c.digits) : '',
                  placeholder: active ? '0' : '—',
                  onChange: function (event) {
                    onInput(c.code, event.target.value);
                  },
                  'aria-label': t('cur_' + c.code),
                }),
                h('span', { className: 'xr-symbol' }, c.symbol)
              ),
              active ? h('span', { className: 'xr-tag' }, t('active')) : null
            );
          })
        ),
        h(
          'div',
          { className: 'xr-base' },
          t('rateLine') + ' ' + grouped(rates[source] || FALLBACK[source] || 1, source === 'VND' ? 0 : 4) + ' ' + t('cur_' + source)
        ),
        h(
          'div',
          { className: 'xr-foot' },
          h(
            'div',
            { className: 'xr-status' },
            h('span', { className: 'xr-dot ' + (kind === 'live' ? 'xr-dot-live' : 'xr-dot-offline') }),
            h('span', null, statusText)
          ),
          error ? h('div', { className: 'xr-note xr-error' }, error) : null,
          h('div', { className: 'xr-note' }, t('note'))
        )
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(function () {
          return ctx.locale.register(NS, DICTS);
        }, 'exchange-rate: dictionary');
        const t = ctx.locale.bind(NS);
        ensureStylesheet();

        const panelEntry = function () {
          return ctx.slots.register(
            {
              name: 'main',
              key: PANEL_ID,
              locale: NS,
              inject: function () {
                return { t: t };
              },
            },
            ExchangePanel
          );
        };

        const sidebarEntry = function () {
          return ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 12,
              label: function () {
                return t('panel');
              },
              locale: NS,
            },
            ExchangeGlyph
          );
        };

        const disposeMain = ctx.slots.inject('main', panelEntry);
        const disposeSidebar = ctx.slots.inject('sidebar.panellist', sidebarEntry);

        return function () {
          disposeMain();
          disposeSidebar();
          removeStylesheet();
        };
      },
    };
  },
});
