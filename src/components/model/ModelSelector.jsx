import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BadgePercent,
  Bot,
  Brain,
  Check,
  ChevronDown,
  Cpu,
  Eye,
  Plus,
  Settings2,
  Sparkles,
  Trash2,
  Wrench,
} from 'lucide-react';
import { useModelStore } from '../../stores/modelStore';
import { useUIStore } from '../../stores/uiStore';

const providerColors = {
  openai: '#11A37F',
  anthropic: '#D97757',
  google: '#4285F4',
  deepseek: '#5B7CFF',
  qwen: '#FF8A00',
  zhipu: '#7C3AED',
  moonshot: '#00C2FF',
};

function ModelIcon({ providerId, active }) {
  const color = providerColors[providerId] || '#9944FF';
  return (
    <div
      style={{
        width: '26px',
        height: '26px',
        borderRadius: '7px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: active ? `${color}22` : 'rgba(255,255,255,0.04)',
        border: `1px solid ${active ? `${color}66` : 'var(--border-subtle)'}`,
        color,
        flexShrink: 0,
      }}
    >
      <Bot size={14} />
    </div>
  );
}

function capabilityIcons(model) {
  const caps = model.capabilities || {};
  const icons = [];
  if (caps.reasoning || /reason|r1|o1|o3|thinking/i.test(model.id || model.name)) {
    icons.push({ key: 'reasoning', icon: Brain, label: '推理' });
  }
  if (caps.tools) icons.push({ key: 'tools', icon: Wrench, label: '工具' });
  if (caps.vision) icons.push({ key: 'vision', icon: Eye, label: '图片' });
  return icons.slice(0, 3);
}

function formatTokens(tokens) {
  const n = Number(tokens) || 0;
  if (n >= 1000000) return `${(n / 1000000).toFixed(0)}M`;
  if (n >= 1000) return `${Math.round(n / 1000)}K`;
  return String(n || '-');
}

export default function ModelSelector() {
  const {
    activeProvider,
    activeModel,
    autoMode,
    setAutoMode,
    selectModel: selectModelInStore,
    getModelApiKey,
    getAllProviders,
    removeCustomProvider,
    removeProviderModelOverride,
    toggleModelHidden,
    isModelHidden,
    restoreAllHiddenModels,
    hiddenModels,
  } = useModelStore();
  const { setProviderConfigOpen, setProviderConfigTarget } = useUIStore();

  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const handleClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const allProviders = getAllProviders();
  const builtInProviders = useMemo(
    () => allProviders.filter((provider) => !provider.id.startsWith('custom-')),
    [allProviders]
  );
  const customProviderList = useMemo(
    () => allProviders.filter((provider) => provider.id.startsWith('custom-')),
    [allProviders]
  );
  const currentProvider = allProviders.find((provider) => provider.id === activeProvider);
  const currentModel =
    currentProvider?.models.find((m) => m.id === activeModel) ||
    currentProvider?.models[0] ||
    null;
  const hasKey = !!getModelApiKey(activeProvider, activeModel);

  const selectModel = (providerId, modelId) => {
    if (autoMode) return;
    selectModelInStore(providerId, modelId);
    setOpen(false);
  };

  const openModelSettings = (providerId, modelId) => {
    setProviderConfigTarget({ providerId, modelId });
    setProviderConfigOpen(true);
    setOpen(false);
  };

  const hasHiddenModels = Object.keys(hiddenModels).length > 0;

  const handleDeleteModel = (provider, model, custom = false) => {
    if (custom) {
      if (!window.confirm(`确定要删除自定义模型「${model.name}」吗？\n此操作不可撤销。`)) return;
      removeCustomProvider(provider.id);
    } else if (model.isOverridden) {
      // Model has custom overrides — offer to reset or hide
      if (window.confirm(`「${model.name}」有自定义配置。\n\n点击「确定」隐藏此模型（可恢复），\n点击「取消」仅重置自定义配置。`)) {
        toggleModelHidden(provider.id, model.sourceModelId || model.id);
      } else {
        removeProviderModelOverride(provider.id, model.id);
      }
    } else {
      // Default built-in model — hide it
      const modelId = model.sourceModelId || model.id;
      if (isModelHidden(provider.id, modelId)) {
        toggleModelHidden(provider.id, modelId); // Unhide
      } else {
        if (!window.confirm(`确定要隐藏内置模型「${model.name}」吗？\n\n隐藏后可在下方「已隐藏的模型」中恢复。`)) return;
        toggleModelHidden(provider.id, modelId);
      }
    }
  };

  const handleRestoreAll = () => {
    if (!window.confirm('确定要恢复所有已隐藏的模型吗？')) return;
    restoreAllHiddenModels();
  };

  const renderModelRow = (provider, model, custom = false) => {
    const isActive = !autoMode && activeProvider === provider.id && activeModel === model.id;
    const icons = capabilityIcons(model);
    const color = providerColors[provider.id] || '#9944FF';

    return (
      <button
        key={`${provider.id}:${model.id}`}
        onClick={() => selectModel(provider.id, model.id)}
        aria-disabled={autoMode}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          gap: '9px',
          padding: '8px 10px',
          border: 'none',
          borderRadius: 'var(--radius-md)',
          background: isActive ? 'rgba(0, 102, 255, 0.12)' : 'transparent',
          color: 'var(--text-primary)',
          cursor: autoMode ? 'not-allowed' : 'pointer',
          fontFamily: 'inherit',
          textAlign: 'left',
          transition: 'all var(--transition-fast)',
          opacity: autoMode ? 0.56 : 1,
        }}
        onMouseEnter={(e) => {
          if (!isActive && !autoMode) e.currentTarget.style.background = 'rgba(255,255,255,0.04)';
        }}
        onMouseLeave={(e) => {
          if (!isActive) e.currentTarget.style.background = 'transparent';
        }}
      >
        <ModelIcon providerId={provider.id} active={isActive} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
            <span
              style={{
                fontSize: '12px',
                fontWeight: 600,
                color: isActive ? '#EAF2FF' : 'var(--text-primary)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {model.name}
            </span>
            {model.badge && (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '3px',
                  padding: '1px 5px',
                  borderRadius: '999px',
                  background: 'rgba(255, 184, 0, 0.12)',
                  border: '1px solid rgba(255, 184, 0, 0.25)',
                  color: '#FFB800',
                  fontSize: '9px',
                  flexShrink: 0,
                }}
              >
                <BadgePercent size={9} />
                {model.badge}
              </span>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '7px', marginTop: '3px' }}>
            <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>{model.providerName || provider.name}</span>
            <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
              {formatTokens(model.contextTokens || model.maxTokens)} ctx
            </span>
            {custom && <span style={{ fontSize: '10px', color }}>自定义</span>}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}>
          {icons.map(({ key, icon: Icon, label }) => (
            <span
              key={key}
              title={label}
              style={{
                width: '18px',
                height: '18px',
                borderRadius: '5px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: key === 'reasoning' ? '#00FF9D' : 'var(--text-muted)',
                background: 'rgba(255,255,255,0.04)',
              }}
            >
              <Icon size={10} />
            </span>
          ))}
          {isActive && <Check size={15} color="#0066FF" />}
          <span
            role="button"
            tabIndex={0}
            aria-label={`编辑 ${model.name}`}
            title="编辑模型配置"
            onClick={(e) => {
              e.stopPropagation();
              openModelSettings(provider.id, model.id);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                e.stopPropagation();
                openModelSettings(provider.id, model.id);
              }
            }}
            style={{
              width: '24px',
              height: '24px',
              borderRadius: '7px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text-muted)',
              background: 'rgba(255,255,255,0.035)',
              border: '1px solid var(--border-subtle)',
              cursor: 'pointer',
              opacity: 1,
            }}
          >
            <Settings2 size={12} />
          </span>
          <span
            role="button"
            tabIndex={0}
            aria-label={`${custom ? '删除' : isModelHidden(provider.id, model.sourceModelId || model.id) ? '恢复' : '隐藏'} ${model.name}`}
            title={
              custom ? '删除模型' :
              isModelHidden(provider.id, model.sourceModelId || model.id) ? '恢复显示此模型' :
              model.isOverridden ? '隐藏模型 / 重置配置' : '隐藏模型'
            }
            onClick={(e) => {
              e.stopPropagation();
                handleDeleteModel(provider, model, custom);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                e.stopPropagation();
                  handleDeleteModel(provider, model, custom);
              }
            }}
            style={{
              width: '24px',
              height: '24px',
              borderRadius: '7px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: isModelHidden(provider.id, model.sourceModelId || model.id) ? '#00FF9D' : '#FF6B6B',
              background: isModelHidden(provider.id, model.sourceModelId || model.id) ? 'rgba(0,255,157,0.06)' : 'rgba(255,68,68,0.06)',
              border: isModelHidden(provider.id, model.sourceModelId || model.id) ? '1px solid rgba(0,255,157,0.18)' : '1px solid rgba(255,68,68,0.18)',
                cursor: 'pointer',
                opacity: 1,
            }}
          >
            <Trash2 size={12} />
          </span>
        </div>
      </button>
    );
  };

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button
        onClick={() => setOpen(!open)}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          minWidth: '210px',
          padding: '7px 10px',
          background: 'rgba(0, 102, 255, 0.08)',
          border: '1px solid rgba(0, 102, 255, 0.22)',
          borderRadius: 'var(--radius-md)',
          color: 'var(--text-primary)',
          cursor: 'pointer',
          fontSize: '12px',
          fontFamily: 'inherit',
          transition: 'all var(--transition-fast)',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.borderColor = 'rgba(0, 102, 255, 0.42)';
          e.currentTarget.style.boxShadow = '0 0 12px rgba(0, 102, 255, 0.16)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.borderColor = 'rgba(0, 102, 255, 0.22)';
          e.currentTarget.style.boxShadow = 'none';
        }}
      >
        <Cpu size={14} color="#0066FF" />
        <span style={{ fontWeight: 600 }}>{autoMode ? '自动模式' : currentModel?.name || '选择模型'}</span>
        <span style={{ color: 'var(--text-muted)', fontSize: '11px', flex: 1, textAlign: 'left' }}>
          {currentProvider?.name || ''}
        </span>
        {!hasKey && !autoMode && (
          <span
            title="需要密钥"
            style={{
              width: '6px',
              height: '6px',
              borderRadius: '50%',
              background: '#FFB800',
              boxShadow: '0 0 4px rgba(255, 184, 0, 0.5)',
            }}
          />
        )}
        <ChevronDown
          size={12}
          color="var(--text-muted)"
          style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform var(--transition-fast)' }}
        />
      </button>

      {open && (
        <div
          style={{
            position: 'absolute',
            bottom: '100%',
            left: 0,
            marginBottom: '7px',
            width: '366px',
            maxHeight: '520px',
            background: 'rgba(12, 16, 28, 0.98)',
            backdropFilter: 'blur(22px)',
            border: '1px solid var(--border-default)',
            borderRadius: '14px',
            boxShadow: '0 18px 56px rgba(0, 0, 0, 0.55)',
            zIndex: 1000,
            overflow: 'hidden',
          }}
        >
          <div style={{ padding: '10px 10px 8px', borderBottom: '1px solid var(--border-subtle)' }}>
            <button
              onClick={() => setAutoMode(!autoMode)}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                gap: '9px',
                padding: '9px 10px',
                borderRadius: 'var(--radius-md)',
                border: '1px solid rgba(0, 255, 157, 0.18)',
                background: autoMode ? 'rgba(0, 255, 157, 0.1)' : 'rgba(255,255,255,0.03)',
                color: 'var(--text-primary)',
                cursor: 'pointer',
                fontFamily: 'inherit',
              }}
            >
              <Sparkles size={15} color="#00FF9D" />
              <div style={{ flex: 1, textAlign: 'left' }}>
                <div style={{ fontSize: '12px', fontWeight: 600 }}>自动模式</div>
                <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '2px' }}>
                  根据任务自动选择已配置模型
                </div>
              </div>
              {autoMode && <Check size={15} color="#00FF9D" />}
            </button>
          </div>

          <div className="settings-content" style={{ maxHeight: '386px', overflow: 'auto', padding: '8px' }}>
            <SectionTitle>内置模型</SectionTitle>
            {builtInProviders.flatMap((provider) =>
              provider.models.map((model) => renderModelRow(provider, model, false))
            )}

            <SectionTitle style={{ marginTop: '8px' }}>自定义模型</SectionTitle>
            {customProviderList.length === 0 ? (
              <div
                style={{
                  margin: '4px 2px 8px',
                  padding: '12px',
                  borderRadius: 'var(--radius-md)',
                  border: '1px dashed var(--border-subtle)',
                  color: 'var(--text-muted)',
                  fontSize: '11px',
                  lineHeight: 1.6,
                }}
              >
                还没有自定义模型。可添加 OpenAI 兼容 API、代理网关或本地模型服务。
              </div>
            ) : (
              customProviderList.flatMap((provider) =>
                provider.models.map((model) => renderModelRow(provider, model, true))
              )
            )}

            {/* Hidden models restore section */}
            {hasHiddenModels && (
              <>
                <SectionTitle style={{ marginTop: '8px', color: '#FFB800' }}>已隐藏的模型</SectionTitle>
                <button
                  onClick={handleRestoreAll}
                  style={{
                    width: '100%',
                    padding: '7px 10px',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid rgba(255, 184, 0, 0.25)',
                    background: 'rgba(255, 184, 0, 0.08)',
                    color: '#FFB800',
                    fontSize: '11px',
                    fontFamily: 'inherit',
                    cursor: 'pointer',
                  }}
                >
                  恢复全部已隐藏模型
                </button>
              </>
            )}
          </div>

          <div style={{ padding: '10px', borderTop: '1px solid var(--border-subtle)' }}>
            <button
              onClick={() => {
                setOpen(false);
                setProviderConfigTarget(null);
                setProviderConfigOpen(true);
              }}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                padding: '9px 12px',
                borderRadius: 'var(--radius-md)',
                border: '1px solid rgba(0, 102, 255, 0.28)',
                background: 'rgba(0, 102, 255, 0.1)',
                color: '#66A3FF',
                fontSize: '12px',
                fontWeight: 600,
                fontFamily: 'inherit',
                cursor: 'pointer',
              }}
            >
              <Plus size={14} />
              配置自定义模型
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function SectionTitle({ children, style }) {
  return (
    <div
      style={{
        padding: '8px 8px 5px',
        color: 'var(--text-muted)',
        fontSize: '10px',
        fontWeight: 700,
        letterSpacing: '0.4px',
        ...style,
      }}
    >
      {children}
    </div>
  );
}