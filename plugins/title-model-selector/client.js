window.__ModuleLoader__.load({
  id: '@local/title-model-selector',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    function TitleModelSection(props) {
      const [groups, setGroups] = React.useState([]);
      const [current, setCurrent] = React.useState({ provider: '', model: '' });
      const [loading, setLoading] = React.useState(true);
      const [saving, setSaving] = React.useState(false);
      const [savedNotice, setSavedNotice] = React.useState(false);

      // 加载所有可用模型目录与当前配置
      React.useEffect(() => {
        let mounted = true;
        async function init() {
          let loadedGroups = [];

          // 1. 优先从后端直接返回的 API 中获取模型列表与配置（最稳定）
          try {
            const res = await fetch('/title-model/api');
            const data = await res.json();
            if (data?.ok) {
              if (data.config && mounted) setCurrent(data.config);
              if (data.groups && Array.isArray(data.groups) && data.groups.length > 0) {
                loadedGroups = data.groups;
                if (mounted) setGroups(data.groups);
              }
            }
          } catch (e) {
            console.warn('[title-model-selector] load config/groups via api error:', e);
          }

          // 2. 若 API 尚未返回 groups，尝试通过客户端 remote.session RPC 获取
          if (loadedGroups.length === 0) {
            try {
              const catalogRes = await props.remote?.session?.modelCatalog();
              if (catalogRes?.ok && catalogRes.value?.groups) {
                if (mounted) setGroups(catalogRes.value.groups);
              }
            } catch (e) {
              console.warn('[title-model-selector] load catalog error:', e);
            }
          }

          if (mounted) setLoading(false);
        }
        init();
        return () => { mounted = false; };
      }, [props.remote]);

      // 处理模型选择变更
      const handleChange = async (e) => {
        const val = e.target.value;
        let provider = '';
        let model = '';
        if (val && val.includes('::')) {
          const parts = val.split('::');
          provider = parts[0];
          model = parts.slice(1).join('::');
        }

        const next = { provider, model };
        setCurrent(next);
        setSaving(true);
        setSavedNotice(false);

        try {
          await fetch('/title-model/api', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(next)
          });
          setSavedNotice(true);
          setTimeout(() => setSavedNotice(false), 3000);
        } catch (err) {
          console.error('[title-model-selector] save error:', err);
        } finally {
          setSaving(false);
        }
      };

      const selectVal = (current.provider && current.model) ? `${current.provider}::${current.model}` : '';

      return h('div', {
        style: {
          marginTop: '16px',
          padding: '16px 18px',
          background: 'var(--dsw-alias-settings-card-fill, rgba(255, 255, 255, 0.04))',
          border: '0.5px solid var(--dsw-alias-settings-card-stroke, rgba(255, 255, 255, 0.1))',
          borderRadius: 'var(--dsw-radius-xl, 12px)',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
          boxSizing: 'border-box'
        }
      },
        h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' } },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
            h('span', {
              style: {
                fontSize: '14px',
                fontWeight: 600,
                color: 'var(--dsw-alias-label-primary, inherit)'
              }
            }, '📌 标题生成专用模型 (Session Title Model)'),
            h('span', {
              style: {
                fontSize: '11px',
                padding: '1px 6px',
                borderRadius: '4px',
                border: '0.5px solid var(--dsw-alias-border-l3, rgba(255, 255, 255, 0.15))',
                color: 'var(--dsw-alias-label-secondary, #888)'
              }
            }, selectVal ? '专属模型' : '跟随会话')
          ),
          savedNotice && h('span', {
            style: {
              fontSize: '12px',
              color: 'var(--dsw-alias-state-success-primary, #4caf50)',
              fontWeight: 500
            }
          }, '✓ 配置已保存生效')
        ),
        h('p', {
          style: {
            margin: 0,
            fontSize: '12px',
            lineHeight: '18px',
            color: 'var(--dsw-alias-label-tertiary, #888)'
          }
        }, '为自动提炼会话简短标题指定专用模型。配置后，无论主对话窗口切换为何种渠道（如 Antigravity CLI / Gemini），后台总结标题均由本模型独立生成，避免受主模型格式或并发限制影响。'),
        h('div', { style: { display: 'flex', alignItems: 'center', gap: '12px', marginTop: '4px' } },
          h('select', {
            value: selectVal,
            onChange: handleChange,
            disabled: loading || saving,
            style: {
              flex: 1,
              maxWidth: '480px',
              height: '36px',
              padding: '0 12px',
              fontSize: '13px',
              borderRadius: 'var(--dsw-radius-md, 8px)',
              background: 'var(--dsw-alias-input-bg, rgba(0, 0, 0, 0.2))',
              color: 'var(--dsw-alias-label-primary, inherit)',
              border: '0.5px solid var(--dsw-alias-border-l3, rgba(255, 255, 255, 0.2))',
              outline: 'none',
              cursor: 'pointer'
            }
          },
            h('option', { value: '' }, '⚡ 默认（跟随宿主标题模型策略，旧版跟随主会话模型，Antigravity 自动保底）'),
            groups.map(group =>
              h('optgroup', { key: group.id, label: `${group.name || group.id} (${group.models?.length || 0} 个模型)` },
                (group.models || []).map(m =>
                  h('option', {
                    key: `${group.id}::${m.id}`,
                    value: `${group.id}::${m.id}`
                  }, `${m.name || m.id} [${group.name || group.id}]`)
                )
              )
            )
          )
        )
      );
    }

    return {
      inject: ['slots', 'remote', 'remote.session'],
      apply(ctx) {
        ctx.slots.inject('settings.models.footer', () => ctx.slots.register({
          name: 'settings.models.footer',
          id: 'title-model-selector-footer-card',
          order: 20
        }, function InjectedTitleModelCard() {
          return h(TitleModelSection, { remote: ctx.remote });
        }));
      }
    };
  }
});
