// Yield calculator plugin (Client half).
//
// Contributes two slot entries:
//   1. `sidebar.panellist` -> the left-sidebar glyph + label (the entry)
//   2. `main` (keyed)      -> the calculator panel content
//
// The tool is a four-variable simple-interest solver:
//
//     interest = principal * (rate / 100) * (days / basis)
//
// Exactly one of the four is derived. Filling three fields derives the fourth;
// typing into a fourth field makes the least-recently-edited field give way and
// be recomputed instead. That recency rule is what keeps a fourth edit from
// producing an inconsistent set of four numbers.
//
// The factory stays side-effect-free: every registration, dictionary, and
// stylesheet lives inside `apply` and is disposed with the owning context.

window.__ModuleLoader__.load({
  id: '@local/yield-calc',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const NS = 'yield-calc';
    const PANEL_ID = 'yield-calc';
    const STORAGE_KEY = 'dsh-yield-calc/v1';

    const FIELDS = ['rate', 'principal', 'days', 'interest'];

    // Digits kept when a field is derived. Values are trimmed afterwards, so
    // 3.0000 renders as "3" and 246.5753 as "246.58".
    const DIGITS = { rate: 4, principal: 2, days: 2, interest: 2 };

    const QUICK_DAYS = [7, 30, 90, 180, 365];

    const zh = {
      panel: '收益计算',
      title: '收益计算',
      subtitle: '年化 · 本金 · 天数 · 收益',
      hint: '填写任意三项，第四项自动算出。再填第四项时，最早填写的那项会让位重算。',
      rate: '年化收益率',
      principal: '本金',
      days: '存入天数',
      interest: '收益',
      unitPct: '%',
      unitYuan: '元',
      unitDay: '天',
      auto: '自动',
      summaryTitle: '结果',
      total: '本息合计',
      daily: '日均收益',
      basis: '计息基准',
      basis365: '365 天',
      basis360: '360 天',
      reset: '重置',
      quick: '常用',
      filledLabel: '已填',
      autoLabel: '自动算出',
      unreadable: '无法计算：请检查非数字内容',
      zero: '无法计算：除数为 0',
      note: '按单利计算，未计入复利、税费与产品实际条款。',
    };

    const en = {
      panel: 'Yield calculator',
      title: 'Yield calculator',
      subtitle: 'Rate · principal · days · interest',
      hint: 'Fill in any three fields and the fourth is computed. Typing a fourth makes the earliest-entered field give way.',
      rate: 'Annual rate',
      principal: 'Principal',
      days: 'Days',
      interest: 'Interest',
      unitPct: '%',
      unitYuan: 'CNY',
      unitDay: 'days',
      auto: 'auto',
      summaryTitle: 'Result',
      total: 'Principal + interest',
      daily: 'Per day',
      basis: 'Day basis',
      basis365: '365 days',
      basis360: '360 days',
      reset: 'Reset',
      quick: 'Common',
      filledLabel: 'Filled',
      autoLabel: 'Computed',
      unreadable: 'Cannot compute: check the non-numeric field',
      zero: 'Cannot compute: division by zero',
      note: 'Simple interest only; compounding, tax and product terms are not included.',
    };

    const ja = {
      panel: '利回り計算',
      title: '利回り計算',
      subtitle: '年率 · 元本 · 日数 · 利息',
      hint: '任意の3項目を入力すると、残り1項目が自動計算されます。4項目目を入力すると、最初に入力した項目が再計算されます。',
      rate: '年率',
      principal: '元本',
      days: '預入日数',
      interest: '利息',
      unitPct: '%',
      unitYuan: '元',
      unitDay: '日',
      auto: '自動',
      summaryTitle: '結果',
      total: '元利合計',
      daily: '1日あたり',
      basis: '計息基準',
      basis365: '365日',
      basis360: '360日',
      reset: 'リセット',
      quick: 'よく使う',
      filledLabel: '入力済み',
      autoLabel: '自動計算',
      unreadable: '計算できません：数値でない項目を確認してください',
      zero: '計算できません：除数が 0 です',
      note: '単利計算です。複利・税金・実際の商品条件は含みません。',
    };

    const es = {
      panel: 'Calculadora de rendimiento',
      title: 'Calculadora de rendimiento',
      subtitle: 'Tasa · capital · días · interés',
      hint: 'Rellene tres campos cualesquiera y el cuarto se calcula solo. Al escribir un cuarto, cede el campo introducido primero.',
      rate: 'Tasa anual',
      principal: 'Capital',
      days: 'Días',
      interest: 'Interés',
      unitPct: '%',
      unitYuan: 'CNY',
      unitDay: 'días',
      auto: 'auto',
      summaryTitle: 'Resultado',
      total: 'Capital + interés',
      daily: 'Por día',
      basis: 'Base de días',
      basis365: '365 días',
      basis360: '360 días',
      reset: 'Restablecer',
      quick: 'Comunes',
      filledLabel: 'Rellenos',
      autoLabel: 'Calculado',
      unreadable: 'No se puede calcular: revise el campo no numérico',
      zero: 'No se puede calcular: división por cero',
      note: 'Solo interés simple; no incluye capitalización, impuestos ni condiciones del producto.',
    };

    const fr = {
      panel: 'Calcul de rendement',
      title: 'Calcul de rendement',
      subtitle: 'Taux · capital · jours · intérêts',
      hint: 'Remplissez trois champs, le quatrième est calculé. En saisir un quatrième fait recalculer le premier saisi.',
      rate: 'Taux annuel',
      principal: 'Capital',
      days: 'Jours',
      interest: 'Intérêts',
      unitPct: '%',
      unitYuan: 'CNY',
      unitDay: 'jours',
      auto: 'auto',
      summaryTitle: 'Résultat',
      total: 'Capital + intérêts',
      daily: 'Par jour',
      basis: 'Base de jours',
      basis365: '365 jours',
      basis360: '360 jours',
      reset: 'Réinitialiser',
      quick: 'Courants',
      filledLabel: 'Remplis',
      autoLabel: 'Calculé',
      unreadable: 'Calcul impossible : vérifiez le champ non numérique',
      zero: 'Calcul impossible : division par zéro',
      note: 'Intérêts simples uniquement ; capitalisation, taxes et conditions du produit exclus.',
    };

    const de = {
      panel: 'Renditerechner',
      title: 'Renditerechner',
      subtitle: 'Zinssatz · Kapital · Tage · Zinsen',
      hint: 'Drei Felder ausfüllen, das vierte wird berechnet. Ein viertes Feld zu tippen lässt das zuerst eingegebene neu berechnen.',
      rate: 'Jahreszins',
      principal: 'Kapital',
      days: 'Tage',
      interest: 'Zinsen',
      unitPct: '%',
      unitYuan: 'CNY',
      unitDay: 'Tage',
      auto: 'auto',
      summaryTitle: 'Ergebnis',
      total: 'Kapital + Zinsen',
      daily: 'Pro Tag',
      basis: 'Tagesbasis',
      basis365: '365 Tage',
      basis360: '360 Tage',
      reset: 'Zurücksetzen',
      quick: 'Häufig',
      filledLabel: 'Ausgefüllt',
      autoLabel: 'Berechnet',
      unreadable: 'Nicht berechenbar: bitte das nicht-numerische Feld prüfen',
      zero: 'Nicht berechenbar: Division durch 0',
      note: 'Nur einfache Zinsen; Zinseszins, Steuern und Produktbedingungen nicht enthalten.',
    };

    const ru = {
      panel: 'Калькулятор доходности',
      title: 'Калькулятор доходности',
      subtitle: 'Ставка · сумма · дни · доход',
      hint: 'Заполните любые три поля — четвёртое рассчитается. При вводе четвёртого пересчитывается поле, заполненное первым.',
      rate: 'Годовая ставка',
      principal: 'Сумма',
      days: 'Дни',
      interest: 'Доход',
      unitPct: '%',
      unitYuan: 'CNY',
      unitDay: 'дн.',
      auto: 'авто',
      summaryTitle: 'Итог',
      total: 'Сумма + доход',
      daily: 'В день',
      basis: 'База дней',
      basis365: '365 дней',
      basis360: '360 дней',
      reset: 'Сброс',
      quick: 'Частые',
      filledLabel: 'Заполнено',
      autoLabel: 'Рассчитано',
      unreadable: 'Нельзя вычислить: проверьте нечисловое поле',
      zero: 'Нельзя вычислить: деление на 0',
      note: 'Только простые проценты; сложный процент, налоги и условия продукта не учтены.',
    };

    const pt = {
      panel: 'Calculadora de rendimento',
      title: 'Calculadora de rendimento',
      subtitle: 'Taxa · principal · dias · juros',
      hint: 'Preencha três campos e o quarto é calculado. Ao digitar um quarto, o campo preenchido primeiro é recalculado.',
      rate: 'Taxa anual',
      principal: 'Principal',
      days: 'Dias',
      interest: 'Juros',
      unitPct: '%',
      unitYuan: 'CNY',
      unitDay: 'dias',
      auto: 'auto',
      summaryTitle: 'Resultado',
      total: 'Principal + juros',
      daily: 'Por dia',
      basis: 'Base de dias',
      basis365: '365 dias',
      basis360: '360 dias',
      reset: 'Limpar',
      quick: 'Comuns',
      filledLabel: 'Preenchidos',
      autoLabel: 'Calculado',
      unreadable: 'Não é possível calcular: verifique o campo não numérico',
      zero: 'Não é possível calcular: divisão por zero',
      note: 'Apenas juros simples; capitalização, impostos e condições do produto não incluídos.',
    };

    const DICTS = { zh, en, ja, es, fr, de, ru, pt };

    // ─── Number helpers ────────────────────────────────────────────────────
    // Accept digits, one decimal separator, an optional sign, and the
    // decorations people actually type into a money/rate field: thousands
    // separators and currency or percent signs. A rate field labelled "%"
    // must accept "3%"; a principal field must accept "¥100,000".
    function parseNum(text) {
      if (typeof text !== 'string') return NaN;
      const cleaned = text.replace(/[\s,_，¥￥$€%]/g, '');
      if (cleaned === '' || cleaned === '-' || cleaned === '+' || cleaned === '.' || cleaned === '-.' || cleaned === '+.') {
        return NaN;
      }
      // Reject exponent notation: "1e308" parses as a finite Number, then the
      // product overflows to Infinity and every stat cell silently blanks out
      // while the status still claims a computed result. No one types an
      // exponent into a rate or principal field on purpose.
      if (/[eE]/.test(cleaned)) return NaN;
      const value = Number(cleaned);
      return Number.isFinite(value) ? value : NaN;
    }

    function isPresent(text) {
      return typeof text === 'string' && text.trim() !== '';
    }

    // Editable, ungrouped numeric string.
    function plain(value, digits) {
      if (!Number.isFinite(value)) return '';
      return String(Number(value.toFixed(digits)));
    }

    // Grouped, human-friendly string for the summary stats.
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

    // ─── Persistence ───────────────────────────────────────────────────────
    function readCached() {
      const fallback = { inputs: { rate: '', principal: '', days: '', interest: '' }, recency: [], basis: 365 };
      try {
        const cached = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || 'null');
        if (!cached || typeof cached !== 'object') return fallback;
        const inputs = Object.assign({}, fallback.inputs);
        FIELDS.forEach(function (key) {
          if (cached.inputs && typeof cached.inputs[key] === 'string') inputs[key] = cached.inputs[key];
        });
        const recency = Array.isArray(cached.recency)
          ? cached.recency.filter(function (key) {
              return FIELDS.indexOf(key) !== -1;
            })
          : FIELDS.filter(function (key) {
              return isPresent(inputs[key]);
            });
        return {
          inputs: inputs,
          recency: recency,
          basis: cached.basis === 360 ? 360 : 365,
        };
      } catch (error) {
        return fallback;
      }
    }

    function writeCached(inputs, recency, basis) {
      try {
        window.localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ inputs: inputs, recency: recency, basis: basis })
        );
      } catch (error) {
        /* storage may be unavailable */
      }
    }

    // ─── Styles ────────────────────────────────────────────────────────────
    // Surfaces and controls use host theme tokens only.
    const STYLE_CSS = `
.yc-root {
  display: flex;
  flex-direction: column;
  min-height: 0;
  height: 100%;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font: inherit;
}
.yc-header {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 16px 20px 8px;
}
.yc-heading {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
}
.yc-title { font-size: 16px; font-weight: 650; }
.yc-subtitle { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.yc-action {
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
.yc-action:hover { background: var(--dsw-alias-bg-overlay); }
.yc-hint {
  padding: 0 20px 12px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--dsw-alias-label-secondary);
}
.yc-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 0 16px 8px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.yc-rows { display: flex; flex-direction: column; gap: 8px; }
.yc-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1);
  transition: border-color 120ms ease, box-shadow 120ms ease;
}
.yc-row-auto {
  border-color: var(--dsw-alias-brand-primary);
  box-shadow: 0 0 0 1px var(--dsw-alias-brand-primary);
}
.yc-meta {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
  /* Wide enough for the longest label ("Годовая ставка", ~101px at 13px);
     the sibling exchange-rate panel uses 104px for the same reason. */
  width: 104px;
  flex: none;
}
.yc-name {
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.yc-unit { font-size: 11px; color: var(--dsw-alias-label-secondary); }
.yc-input {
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
  font-variant-numeric: tabular-nums;
}
.yc-input:focus { outline: none; border-color: var(--dsw-alias-brand-primary); }
.yc-input-auto { color: var(--dsw-alias-brand-primary); font-weight: 600; }
.yc-tag {
  flex: none;
  font-size: 10px;
  padding: 2px 6px;
  border-radius: 999px;
  background: var(--dsw-alias-brand-primary);
  color: #ffffff;
}
.yc-quick { display: flex; align-items: center; gap: 6px; padding: 0 2px; flex-wrap: wrap; }
.yc-quick-label { font-size: 11px; color: var(--dsw-alias-label-secondary); }
.yc-chip {
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 11px;
  cursor: pointer;
}
.yc-chip:hover { background: var(--dsw-alias-bg-overlay); color: var(--dsw-alias-label-primary); }
.yc-summary {
  display: grid;
  /* auto-fit with a 96px floor: a narrow panel drops to two or one column
     instead of ellipsising every label ("Principal + interest" needs ~120px). */
  grid-template-columns: repeat(auto-fit, minmax(96px, 1fr));
  gap: 8px;
}
.yc-stat {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1);
  min-width: 0;
}
.yc-stat-label {
  font-size: 11px;
  color: var(--dsw-alias-label-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.yc-stat-value {
  font-size: 15px;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.yc-stat-primary .yc-stat-value { color: var(--dsw-alias-brand-primary); }
.yc-foot {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 20px 20px;
  border-top: 1px solid var(--dsw-alias-border-l1);
  margin-top: 8px;
}
.yc-basis { display: flex; align-items: center; gap: 10px; }
.yc-basis-label { font-size: 11px; color: var(--dsw-alias-label-secondary); }
.yc-seg {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px;
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-2);
  border: 1px solid var(--dsw-alias-border-l1);
}
.yc-seg-btn {
  padding: 4px 10px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.yc-seg-btn-on {
  background: var(--dsw-alias-bg-overlay);
  color: var(--dsw-alias-label-primary);
  font-weight: 600;
}
.yc-status {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: var(--dsw-alias-label-secondary);
}
.yc-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--dsw-alias-state-idle-primary);
  flex: none;
}
.yc-dot-auto { background: var(--dsw-alias-state-success-primary); }
.yc-note { font-size: 11px; line-height: 1.5; color: var(--dsw-alias-label-secondary); }
.yc-error { color: var(--dsw-alias-state-error-primary); }
`;

    function ensureStylesheet() {
      if (typeof document === 'undefined') return;
      if (document.querySelector('style[data-plugin="@local/yield-calc"]') !== null) return;
      const tag = document.createElement('style');
      tag.dataset.plugin = '@local/yield-calc';
      tag.textContent = STYLE_CSS;
      document.head.appendChild(tag);
    }

    function removeStylesheet() {
      if (typeof document === 'undefined') return;
      document.querySelectorAll('style[data-plugin="@local/yield-calc"]').forEach(function (tag) {
        tag.remove();
      });
    }

    // ─── Sidebar glyph ─────────────────────────────────────────────────────
    function YieldGlyph(props) {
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
        h('path', { d: 'M3.5 17.5 9 12l3.5 3.5L20.5 7.5' }),
        h('path', { d: 'M15.5 7.5h5v5' }),
        h('path', { d: 'M3.5 21h17' })
      );
    }

    // ─── Panel ─────────────────────────────────────────────────────────────
    function YieldPanel(props) {
      const t = props.t;

      const cached = React.useMemo(function () {
        return readCached();
      }, []);

      const [inputs, setInputs] = React.useState(cached.inputs);
      const [recency, setRecency] = React.useState(cached.recency);
      const [basis, setBasis] = React.useState(cached.basis);

      React.useEffect(
        function () {
          writeCached(inputs, recency, basis);
        },
        [inputs, recency, basis]
      );

      const nums = {};
      FIELDS.forEach(function (key) {
        nums[key] = parseNum(inputs[key]);
      });

      const present = FIELDS.filter(function (key) {
        return isPresent(inputs[key]);
      });

      // Which field is derived right now.
      let derivedKey = null;
      if (present.length === 4) {
        // All four are filled: the earliest-entered one gives way.
        const ordered = recency.filter(function (key) {
          return present.indexOf(key) !== -1;
        });
        present.forEach(function (key) {
          if (ordered.indexOf(key) === -1) ordered.push(key);
        });
        derivedKey = ordered[ordered.length - 1] || null;
      } else if (present.length === 3) {
        derivedKey =
          FIELDS.filter(function (key) {
            return present.indexOf(key) === -1;
          })[0] || null;
      }

      // A derivation needs three usable numbers; otherwise keep the raw text.
      if (derivedKey !== null) {
        const usable = FIELDS.filter(function (key) {
          return key !== derivedKey;
        }).every(function (key) {
          return Number.isFinite(nums[key]);
        });
        if (!usable) derivedKey = null;
      }

      // Solve for the derived field.
      let derivedValue = NaN;
      let errorKey = '';
      if (derivedKey === 'interest') {
        derivedValue = nums.principal * (nums.rate / 100) * (nums.days / basis);
      } else if (derivedKey === 'rate') {
        if (nums.principal === 0 || nums.days === 0) errorKey = 'zero';
        else derivedValue = (nums.interest / nums.principal) * (basis / nums.days) * 100;
      } else if (derivedKey === 'principal') {
        if (nums.rate === 0 || nums.days === 0) errorKey = 'zero';
        else derivedValue = (nums.interest * basis) / ((nums.rate / 100) * nums.days);
      } else if (derivedKey === 'days') {
        if (nums.principal === 0 || nums.rate === 0) errorKey = 'zero';
        else derivedValue = (nums.interest * basis) / (nums.principal * (nums.rate / 100));
      }

      const effective = {};
      FIELDS.forEach(function (key) {
        effective[key] = key === derivedKey ? derivedValue : nums[key];
      });

      const ready = FIELDS.every(function (key) {
        return Number.isFinite(effective[key]);
      });

      const total = ready ? effective.principal + effective.interest : NaN;
      const daily = ready && effective.days !== 0 ? effective.interest / effective.days : NaN;

      function setField(key, text) {
        // All four fields stay editable: typing into the one that currently
        // shows a computed value makes it the user's own input, and the
        // earliest-entered of the remaining fields takes over as derived.
        //
        // What must NOT happen is committing `derivedValue` into `inputs` on
        // the way through. Doing that (an earlier version did) silently
        // overwrote real input: one Backspace on the derived field turned a
        // typed rate of 3 into 2.9991, and because the inputs are persisted,
        // the corruption survived reloads. Only the user's keystroke is
        // stored here; computed values are never written back.
        setInputs(function (previous) {
          const next = Object.assign({}, previous);
          next[key] = text;
          return next;
        });
        setRecency(function (previous) {
          const rest = previous.filter(function (item) {
            return item !== key;
          });
          return text.trim() === '' ? rest : [key].concat(rest);
        });
      }

      function resetAll() {
        setInputs({ rate: '', principal: '', days: '', interest: '' });
        setRecency([]);
      }

      function inputValueFor(key) {
        if (key === derivedKey) {
          return Number.isFinite(derivedValue) ? plain(derivedValue, DIGITS[key]) : '';
        }
        return inputs[key];
      }

      // A field only counts as "filled" for the status line when it parses.
      // Counting raw non-empty text let a panel with `abc` in a field claim
      // "3 / 3 filled" while computing nothing, which reads as success.
      const usableCount = FIELDS.filter(function (key) {
        return Number.isFinite(nums[key]);
      }).length;

      // Some field holds text that is not a number. That blocks every
      // derivation, so it deserves its own message rather than a count that
      // looks like progress.
      const unreadable = present.length > usableCount;

      // The derived row is only "auto" when there is an actual number to show.
      // With a division-by-zero the value is NaN, and labelling an empty box
      // "自动" presents a wrong answer instead of a missing one.
      const hasDerived = derivedKey !== null && Number.isFinite(derivedValue);

      const statusText =
        derivedKey !== null && errorKey
          ? t(errorKey)
          : unreadable
            ? t('unreadable')
            : hasDerived
              ? t('autoLabel') + ' · ' + t(derivedKey)
              : t('filledLabel') + ' ' + Math.min(usableCount, 3) + ' / 3';

      return h(
        'div',
        { className: 'yc-root' },
        h(
          'header',
          { className: 'yc-header' },
          h(
            'div',
            { className: 'yc-heading' },
            h('span', { className: 'yc-title' }, t('title')),
            h('span', { className: 'yc-subtitle' }, t('subtitle'))
          ),
          h(
            'button',
            { type: 'button', className: 'yc-action', onClick: resetAll, title: t('reset') },
            t('reset')
          )
        ),
        h('div', { className: 'yc-hint' }, t('hint')),
        h(
          'div',
          { className: 'yc-body' },
          h(
            'div',
            { className: 'yc-rows' },
            FIELDS.map(function (key) {
              // Only mark the row as auto when it really shows a computed
              // number; a failed derivation must not look like an answer.
              const isAuto = key === derivedKey && hasDerived;
              const unit = key === 'rate' ? t('unitPct') : key === 'days' ? t('unitDay') : t('unitYuan');
              return h(
                'div',
                { className: 'yc-row' + (isAuto ? ' yc-row-auto' : ''), key: key },
                h(
                  'span',
                  { className: 'yc-meta' },
                  h('span', { className: 'yc-name', title: t(key) }, t(key)),
                  h('span', { className: 'yc-unit' }, unit)
                ),
                h('input', {
                  className: 'yc-input' + (isAuto ? ' yc-input-auto' : ''),
                  type: 'text',
                  inputMode: 'decimal',
                  value: inputValueFor(key),
                  // A derived field shows "—" when it could not be computed,
                  // never a placeholder 0 that would read as the answer.
                  placeholder: key === derivedKey ? '—' : '0',
                  onChange: function (event) {
                    setField(key, event.target.value);
                  },
                  onFocus: function (event) {
                    event.target.select();
                  },
                  'aria-label': t(key),
                  'aria-describedby': isAuto ? 'yc-auto-' + key : undefined,
                }),
                isAuto
                  ? h('span', { className: 'yc-tag', id: 'yc-auto-' + key }, t('auto'))
                  : null
              );
            })
          ),
          h(
            'div',
            { className: 'yc-quick' },
            h('span', { className: 'yc-quick-label' }, t('quick')),
            QUICK_DAYS.map(function (value) {
              return h(
                'button',
                {
                  key: value,
                  type: 'button',
                  className: 'yc-chip',
                  'aria-label': value + ' ' + t('unitDay'),
                  onClick: function () {
                    setField('days', String(value));
                  },
                },
                String(value)
              );
            })
          ),
          h(
            'div',
            { className: 'yc-summary' },
            h(
              'div',
              { className: 'yc-stat yc-stat-primary' },
              h('span', { className: 'yc-stat-label' }, t('interest')),
              h('span', { className: 'yc-stat-value' }, ready ? grouped(effective.interest, 2) : '—')
            ),
            h(
              'div',
              { className: 'yc-stat' },
              h('span', { className: 'yc-stat-label' }, t('total')),
              h('span', { className: 'yc-stat-value' }, Number.isFinite(total) ? grouped(total, 2) : '—')
            ),
            h(
              'div',
              { className: 'yc-stat' },
              h('span', { className: 'yc-stat-label' }, t('daily')),
              h('span', { className: 'yc-stat-value' }, Number.isFinite(daily) ? grouped(daily, 2) : '—')
            )
          )
        ),
        h(
          'div',
          { className: 'yc-foot' },
          h(
            'div',
            { className: 'yc-basis' },
            h('span', { className: 'yc-basis-label' }, t('basis')),
            h(
              'span',
              { className: 'yc-seg', role: 'group', 'aria-label': t('basis') },
              h(
                'button',
                {
                  type: 'button',
                  className: 'yc-seg-btn' + (basis === 365 ? ' yc-seg-btn-on' : ''),
                  'aria-pressed': basis === 365,
                  onClick: function () {
                    setBasis(365);
                  },
                },
                t('basis365')
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'yc-seg-btn' + (basis === 360 ? ' yc-seg-btn-on' : ''),
                  'aria-pressed': basis === 360,
                  onClick: function () {
                    setBasis(360);
                  },
                },
                t('basis360')
              )
            )
          ),
          h(
            'div',
            { className: 'yc-status', role: 'status', 'aria-live': 'polite' },
            h('span', { className: 'yc-dot' + (hasDerived ? ' yc-dot-auto' : '') }),
            h('span', null, statusText)
          ),
          errorKey ? h('div', { className: 'yc-note yc-error', role: 'alert' }, t(errorKey)) : null,
          h('div', { className: 'yc-note' }, t('note'))
        )
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(function () {
          return ctx.locale.register(NS, DICTS);
        }, 'yield-calc: dictionary');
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
            YieldPanel
          );
        };

        const sidebarEntry = function () {
          return ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 13,
              label: function () {
                return t('panel');
              },
              locale: NS,
            },
            YieldGlyph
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
