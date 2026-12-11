// Independent activation + behavior verification for this plugin copy.
//
// Deliberately loads ./client.js from THIS directory (the market artifact),
// never the profile's node_modules copy, so a broken published artifact cannot
// hide behind a working local one. Path-free: it verifies whatever copy it sits
// next to. Run: node verify-market-copy.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const TARGETS = [{ label: 'THIS COPY', path: join(here, 'client.js') }];

let pass = 0, fail = 0;
const check = (name, cond, detail) => {
  if (cond) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + (detail !== undefined ? '  ' + detail : '')); }
};

// ── Stateful React stub ────────────────────────────────────────────────────
function makeHarness() {
  let hooks = [];
  let hookIndex = 0;
  let pendingEffects = [];
  const React = {
    createElement(type, props, ...children) {
      const merged = Object.assign({}, props);
      if (children.length > 0) merged.children = children.length === 1 ? children[0] : children;
      return { type, props: merged };
    },
    useState(initial) {
      const i = hookIndex++;
      if (!(i in hooks)) hooks[i] = typeof initial === 'function' ? initial() : initial;
      return [hooks[i], (next) => { hooks[i] = typeof next === 'function' ? next(hooks[i]) : next; }];
    },
    useEffect(fn) { pendingEffects.push(fn); },
    useMemo(fn) { return fn(); },
  };
  let store = null;
  const localStorage = { getItem: () => store, setItem: (k, v) => { store = v; } };
  const documentStub = {
    querySelector: () => ({}),
    querySelectorAll: () => [],
    createElement: () => ({ dataset: {}, textContent: '' }),
    head: { appendChild: () => {} },
  };
  return {
    React, localStorage, documentStub,
    resetHooks(seed) { hooks = []; hookIndex = 0; pendingEffects = []; store = seed === null ? null : JSON.stringify(seed); },
    flush() { const e = pendingEffects; pendingEffects = []; e.forEach((fn) => fn()); },
    setHookIndex(i) { hookIndex = i; },
    getStore() { return store; },
  };
}

function all(node, pred, out = []) {
  if (node === null || node === undefined || node === false) return out;
  if (Array.isArray(node)) { node.forEach((n) => all(n, pred, out)); return out; }
  if (typeof node === 'object' && node.type) {
    if (pred(node)) out.push(node);
    all(node.props && node.props.children, pred, out);
  }
  return out;
}
const find = (node, pred) => all(node, pred)[0];
function flatten(node) {
  if (node === null || node === undefined || node === false) return '';
  if (Array.isArray(node)) return node.map(flatten).join('');
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (typeof node === 'object' && node.props) return flatten(node.props.children);
  return '';
}

for (const target of TARGETS) {
  const label = target.label;
  console.log('\n── ' + label + ': ' + target.path + ' ──');

  const h = makeHarness();
  let captured = null;
  globalThis.window = { __ModuleLoader__: { load: (s) => { captured = s; } }, localStorage: h.localStorage };
  globalThis.document = h.documentStub;

  let threw = null;
  try {
    new Function('window', 'document', 'navigator', readFileSync(target.path, 'utf8'))(
      globalThis.window, globalThis.document, { language: 'zh-CN' }
    );
  } catch (error) { threw = error; }

  check(label + ' loads without throwing', threw === null, threw && threw.message);
  if (threw) continue;

  check(label + ' registers module id', captured && captured.id === '@local/yield-calc', captured && captured.id);

  let plugin = null;
  try { plugin = captured.factory((n) => { if (n === 'react') return h.React; throw new Error('unexpected ' + n); }); }
  catch (error) { check(label + ' factory runs', false, error.message); continue; }
  check(label + ' factory runs', !!plugin);
  check(label + ' exports apply', typeof plugin.apply === 'function');

  const dicts = [];
  const regs = [];
  const ctx = {
    effect: (fn) => fn(),
    locale: { register: (ns, d) => { dicts.push(d); return () => {}; }, bind: () => (k) => (dicts[0].zh[k] || k) },
    slots: { inject: (k, f) => f(), register: (o, c) => { regs.push({ o, c }); return () => {}; } },
  };
  let dispose;
  try { dispose = plugin.apply(ctx); check(label + ' apply runs', true); }
  catch (error) { check(label + ' apply runs', false, error.message); continue; }

  check(label + ' registers two slots', regs.length === 2, regs.length);
  const side = regs.find((r) => r.o.name === 'sidebar.panellist');
  const main = regs.find((r) => r.o.name === 'main');
  check(label + ' sidebar slot id', side && side.o.id === 'yield-calc');
  check(label + ' main slot key', main && main.o.key === 'yield-calc');
  check(label + ' sidebar order after exchange-rate', side && side.o.order > 12, side && side.o.order);
  check(label + ' label resolves to 收益计算', side && side.o.label() === '收益计算', side && side.o.label());
  check(label + ' all 8 dictionaries', dicts.length === 1 && Object.keys(dicts[0]).length === 8, dicts[0] && Object.keys(dicts[0]).length);
  check(label + ' zh dict has unreadable key', !!dicts[0].zh.unreadable);
  check(label + ' en dict has unreadable key', !!dicts[0].en.unreadable);
  check(label + ' disposer returned', typeof dispose === 'function');
  check(label + ' glyph renders', side.c({ size: 18, active: false }).type === 'svg');

  // ── Behavior through the real component ────────────────────────────────
  const Panel = main.c;
  const t = (k) => dicts[0].zh[k] || k;
  function mount(seed) {
    h.resetHooks(seed);
    const api = {
      render() {
        h.setHookIndex(0);
        const tree = Panel({ t });
        h.flush();
        return tree;
      },
      type(lab, text) {
        const tree = api.render();
        const input = find(tree, (n) => n.type === 'input' && n.props['aria-label'] === lab);
        input.props.onChange({ target: { value: text } });
        return api.render();
      },
      click(text) {
        const tree = api.render();
        const btn = find(tree, (n) => n.type === 'button' && flatten(n) === text);
        btn.props.onClick();
        return api.render();
      },
      value(lab) {
        return find(api.render(), (n) => n.type === 'input' && n.props['aria-label'] === lab).props.value;
      },
      status() { return flatten(find(api.render(), (n) => n.props.className === 'yc-status')); },
      autos() {
        return all(api.render(), (n) => n.type === 'input')
          .filter((n) => String(n.props.className).includes('yc-input-auto'))
          .map((n) => n.props['aria-label']);
      },
      stats() {
        return all(api.render(), (n) => typeof n.props.className === 'string' && n.props.className.includes('yc-stat-value')).map(flatten);
      },
      stored() { return h.getStore() === null ? null : JSON.parse(h.getStore()); },
    };
    return api;
  }

  const p = mount(null);
  p.type('年化收益率', '3'); p.type('本金', '100000'); p.type('存入天数', '30');
  check(label + ' forward: interest 246.58', p.value('收益') === '246.58', p.value('收益'));
  check(label + ' forward: stats', JSON.stringify(p.stats()) === JSON.stringify(['246.58', '100,246.58', '8.22']), JSON.stringify(p.stats()));
  check(label + ' forward: auto tag on interest', p.autos().join() === '收益', p.autos().join());

  p.type('收益', '250');
  check(label + ' displacement keeps typed value', p.value('收益') === '250');
  check(label + ' displacement does not corrupt rate', p.stored().inputs.rate === '3', JSON.stringify(p.stored().inputs));

  const q = mount(null);
  q.type('年化收益率', '3%'); q.type('本金', '¥100,000'); q.type('存入天数', '30');
  check(label + ' tolerant parse: 3% + ¥100,000', q.value('收益') === '246.58', q.value('收益'));

  const r = mount(null);
  r.type('年化收益率', '3'); r.type('本金', '100000'); r.type('存入天数', '30');
  r.click('360 天');
  check(label + ' basis 360 -> 250', r.value('收益') === '250', r.value('收益'));

  const z = mount(null);
  z.type('本金', '0'); z.type('收益', '5'); z.type('存入天数', '30');
  check(label + ' div-by-zero not tagged auto', z.autos().length === 0, z.autos().join());
  check(label + ' div-by-zero explains itself', /无法计算/.test(z.status()), z.status());
}

console.log('\nRESULT: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail === 0 ? 0 : 1);
