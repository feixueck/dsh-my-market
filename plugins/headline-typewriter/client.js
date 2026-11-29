window.__ModuleLoader__.load({
  id: "@local/headline-typewriter",
  factory(require) {
    const React = require("react");
    const h = React.createElement;

    const API = "/headline-typewriter/api";
    const DEFAULT_GROUPS = [
      ["如切如磋，如琢如磨"],
      ["不诱于誉，不恐于诽", "率道而行，端然正己"],
    ];
    const HEADLINE_SELECTOR = "[data-phase='hero'] [class*='titleGroup'] > span:not([class*='previewBadge'])";
    const TYPE_DELAY_MS = 105;
    const DELETE_DELAY_MS = 55;
    const OPEN_DELAY_MS = 320;
    const SEGMENT_GAP_MS = 420;
    const GROUP_GAP_MS = 640;
    const GROUP_HOLD_MS = 20000;

    let cfg = { enabled: true, extraGroups: [] };
    const toGroups = (raw) => (raw || []).map((g) => Array.isArray(g) ? g : String(g).split("|").map((s) => s.trim()).filter(Boolean)).filter((g) => g.length > 0);
    const allGroups = () => DEFAULT_GROUPS.concat(toGroups(cfg.extraGroups));

    function splitGraphemes(value) {
      if (typeof Intl.Segmenter === "function") {
        const seg = new Intl.Segmenter(undefined, { granularity: "grapheme" });
        return Array.from(seg.segment(value), (x) => x.segment);
      }
      return Array.from(value);
    }
    function shuffled(previous, count) {
      const order = Array.from({ length: count }, (_, i) => i);
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
      if (order.length > 1 && order[0] === previous) [order[0], order[1]] = [order[1], order[0]];
      return order;
    }

    function installTypewriter() {
      const timers = new Set();
      // 打字机是本插件的核心效果，忽略系统的“减少动态效果”偏好，始终逐字播放
      const reduced = false;
      let headline = null;
      let originalText = "";
      let renderedText = "";
      let generation = 0;
      let groups = allGroups();
      let order = [];
      let previous = -1;

      const clearTimers = () => { timers.forEach(clearTimeout); timers.clear(); };
      const schedule = (fn, delay, token = generation) => {
        const t = setTimeout(() => { timers.delete(t); if (token === generation && headline && headline.isConnected) fn(); }, delay);
        timers.add(t);
      };
      const render = (v) => { renderedText = v; if (headline) headline.textContent = v; };
      const typeText = (value, done) => {
        if (reduced) { render(value); done(); return; }
        const g = splitGraphemes(value);
        let i = 0;
        const next = () => { i += 1; render(g.slice(0, i).join("")); if (i < g.length) schedule(next, TYPE_DELAY_MS); else done(); };
        next();
      };
      const deleteText = (done) => {
        if (reduced) { render(""); done(); return; }
        const g = splitGraphemes(renderedText);
        let i = g.length;
        const next = () => { i -= 1; render(g.slice(0, i).join("")); if (i > 0) schedule(next, DELETE_DELAY_MS); else done(); };
        schedule(next, DELETE_DELAY_MS);
      };
      const nextGroup = () => {
        if (order.length === 0) order = shuffled(previous, groups.length);
        return order.shift() ?? 0;
      };
      const playGroup = () => {
        const gi = nextGroup();
        const group = groups[gi] || [""];
        const hold = GROUP_HOLD_MS / group.length;
        const playSegment = (si) => {
          typeText(group[si], () => {
            schedule(() => {
              deleteText(() => {
                if (si + 1 < group.length) { schedule(() => playSegment(si + 1), SEGMENT_GAP_MS); return; }
                previous = gi;
                schedule(playGroup, GROUP_GAP_MS);
              });
            }, hold);
          });
        };
        playSegment(0);
      };
      const start = (el) => {
        clearTimers(); generation += 1;
        headline = el;
        originalText = el.textContent || "";
        groups = allGroups();
        order = []; previous = -1;
        el.setAttribute("data-headline-typewriter", "");
        render("");
        schedule(playGroup, OPEN_DELAY_MS);
      };
      const stop = (restore) => {
        clearTimers(); generation += 1;
        if (headline) {
          headline.removeAttribute("data-headline-typewriter");
          if (restore && headline.isConnected) headline.textContent = originalText;
        }
        headline = null; renderedText = "";
      };
      const sync = () => {
        if (!cfg.enabled) { stop(true); return; }
        const found = document.body.querySelector(HEADLINE_SELECTOR);
        if (found !== headline) { stop(true); if (found) start(found); return; }
        if (headline && headline.textContent !== renderedText) {
          clearTimers(); generation += 1; render(""); schedule(playGroup, OPEN_DELAY_MS);
        }
      };
      const observer = new MutationObserver(() => sync());
      observer.observe(document.body, { attributes: true, childList: true, characterData: true, subtree: true });
      sync();
      return {
        update(next) { cfg = next; groups = allGroups(); order = []; previous = -1; sync(); },
        dispose() { observer.disconnect(); stop(true); },
      };
    }

    function ConfigCard() {
      const [config, setConfig] = React.useState(null);
      const [text, setText] = React.useState("");
      const [saved, setSaved] = React.useState(false);

      React.useEffect(() => {
        let alive = true;
        fetch(API).then((r) => r.json()).then((d) => {
          if (!alive || !d.ok) return;
          setConfig(d.config);
          setText((d.config.extraGroups || []).map((g) => g.join("|")).join("\n"));
        }).catch(() => {});
        return () => { alive = false; };
      }, []);

      const save = async (next) => {
        const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(next) });
        const d = await r.json();
        if (d.ok) {
          setConfig(d.config); setSaved(true); setTimeout(() => setSaved(false), 2000);
          window.dispatchEvent(new CustomEvent("headline-typewriter-config", { detail: d.config }));
        }
      };

      if (!config) return null;
      return h("div", { style: { marginTop: "16px", padding: "16px 18px", border: "0.5px solid var(--dsw-alias-border-l3, rgba(255,255,255,0.1))", borderRadius: "12px", display: "flex", flexDirection: "column", gap: "10px", boxSizing: "border-box" } },
        h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between" } },
          h("strong", { style: { fontSize: "14px" } }, "⌨ 首页标题打字机"),
          h("label", { style: { display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", cursor: "pointer" } },
            h("input", { type: "checkbox", checked: config.enabled, onChange: (e) => save({ ...config, enabled: e.target.checked }) }),
            "启用"
          )
        ),
        h("p", { style: { margin: 0, fontSize: "12px", lineHeight: "18px", color: "var(--dsw-alias-label-tertiary, #888)" } },
          "内置标题：如切如磋，如琢如磨 / 不诱于誉，不恐于诽 · 率道而行，端然正己（固定参与随机）。下面可追加你自己的标题，每行一组，组内用 | 分隔多句。"
        ),
        h("textarea", { value: text, onChange: (e) => setText(e.target.value), rows: 4, placeholder: "例如：路漫漫其修远兮|吾将上下而求索",
          style: { width: "100%", padding: "8px", fontFamily: "monospace", fontSize: "12px", boxSizing: "border-box", background: "var(--dsw-alias-input-bg, rgba(0,0,0,0.2))", color: "inherit", border: "0.5px solid var(--dsw-alias-border-l3, rgba(255,255,255,0.2))", borderRadius: "8px" } }),
        h("div", { style: { display: "flex", alignItems: "center", gap: "10px" } },
          h("button", { onClick: () => {
            const extraGroups = text.split("\n").map((line) => line.split("|").map((s) => s.trim()).filter(Boolean)).filter((g) => g.length);
            save({ ...config, extraGroups });
          }, style: { padding: "6px 14px", cursor: "pointer" } }, "保存额外标题"),
          saved && h("span", { style: { fontSize: "12px" } }, "✓ 已保存")
        )
      );
    }

    return {
      inject: ["slots"],
      apply(ctx) {
        let engine = null;
        const boot = () => {
          fetch(API).then((r) => r.json()).then((d) => {
            if (!d.ok) return;
            if (!engine) engine = installTypewriter();
            else engine.update(d.config);
          }).catch(() => {});
        };
        boot();
        window.addEventListener("headline-typewriter-config", (e) => { if (engine) engine.update(e.detail); });
        ctx.slots.inject("settings.models.footer", () => ctx.slots.register({
          name: "settings.models.footer", id: "headline-typewriter-card", order: 21,
        }, ConfigCard));
        // 轮询配置：详情页改动 config.json 后无需刷新即可生效
        const poll = setInterval(() => {
          fetch(API, { cache: "no-store" }).then((r) => r.json()).then((d) => {
            if (d.ok && engine) engine.update(d.config);
          }).catch(() => {});
        }, 3000);
        ctx.effect(() => () => { clearInterval(poll); if (engine) engine.dispose(); }, "headline-typewriter: dispose");
      },
    };
  },
});
