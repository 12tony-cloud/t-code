import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bot,
  ChevronDown,
  Cpu,
  Eye,
  EyeOff,
  Key,
  Link2,
  Pencil,
  Plus,
  Save,
  Server,
  Sliders,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { useModelStore } from '../../stores/modelStore';
import { useUIStore } from '../../stores/uiStore';

const providerPresets = [
  { id: 'deepseek', name: 'DeepSeek', apiBase: 'https://api.deepseek.com/v1', modelName: 'deepseek-chat' },
  { id: 'openai', name: 'OpenAI', apiBase: 'https://api.openai.com/v1', modelName: 'gpt-4o' },
  { id: 'qwen', name: '通义千问', apiBase: 'https://dashscope.aliyuncs.com/compatible-mode/v1', modelName: 'qwen-plus' },
  { id: 'moonshot', name: '月之暗面', apiBase: 'https://api.moonshot.cn/v1', modelName: 'moonshot-v1-32k' },
  { id: 'zhipu', name: '智谱GLM', apiBase: 'https://open.bigmodel.cn/api/paas/v4', modelName: 'glm-4' },
  { id: 'local', name: '本地/代理服务', apiBase: 'http://localhost:11434/v1', modelName: 'local-model' },
];

const inputStyle = {
  width: '100%',
  padding: '10px 12px',
  background: 'rgba(0,0,0,0.24)',
  border: '1px solid var(--border-subtle)',
  borderRadius: 'var(--radius-md)',
  color: 'var(--text-primary)',
  fontSize: '12px',
  outline: 'none',
  fontFamily: 'inherit',
  transition: 'all var(--transition-fast)',
};

const monoInputStyle = {
  ...inputStyle,
  fontFamily: '"Geist Mono", monospace',
};

function focusStyle(e) {
  e.target.style.borderColor = 'rgba(0, 102, 255, 0.45)';
  e.target.style.boxShadow = '0 0 12px rgba(0, 102, 255, 0.12)';
}

function blurStyle(e) {
  e.target.style.borderColor = 'var(--border-subtle)';
  e.target.style.boxShadow = 'none';
}

export default function ApiKeyManager() {
  const {
    apiKeys,
    setApiKey,
    removeApiKey,
    addCustomModel,
    updateProviderModelConfig,
    removeCustomProvider,
    customProviders,
    getProviderConfig,
    getAllProviders,
    getModelApiKey,
  } = useModelStore();
  const { providerConfigTarget, setProviderConfigOpen, setProviderConfigTarget } = useUIStore();

  const [selectedPreset, setSelectedPreset] = useState(providerPresets[0].id);
  const preset = useMemo(
    () => providerPresets.find((item) => item.id === selectedPreset) || providerPresets[0],
    [selectedPreset]
  );
  const [providerName, setProviderName] = useState(preset.name);
  const [apiBase, setApiBase] = useState(preset.apiBase);
  const [apiKey, setApiKeyValue] = useState('');
  const [modelName, setModelName] = useState(preset.modelName);
  const [contextTokens, setContextTokens] = useState(65536);
  const [outputTokens, setOutputTokens] = useState(8192);
  const [showKey, setShowKey] = useState(false);
  const [showPresetMenu, setShowPresetMenu] = useState(false);
  const [status, setStatus] = useState('');
  const [editingProviderId, setEditingProviderId] = useState(null);
  const [editingModelId, setEditingModelId] = useState(null);
  const [editingBuiltIn, setEditingBuiltIn] = useState(false);
  const [capabilities, setCapabilities] = useState({
    tools: true,
    vision: false,
    reasoning: false,
    customProtocol: false,
  });

  const builtInProviders = getAllProviders().filter((provider) => provider.id !== 'custom' && !provider.id.startsWith('custom-'));
  const isEditing = !!editingProviderId;
  const editingProvider = editingProviderId ? getProviderConfig(editingProviderId) : null;
  const editingLabel = editingProvider?.models?.find((model) => model.id === editingModelId)?.name || modelName;

  const closeDialog = () => {
    setProviderConfigTarget(null);
    setProviderConfigOpen(false);
  };

  const resetForm = () => {
    setSelectedPreset(providerPresets[0].id);
    setProviderName(providerPresets[0].name);
    setApiBase(providerPresets[0].apiBase);
    setModelName(providerPresets[0].modelName);
    setApiKeyValue('');
    setContextTokens(65536);
    setOutputTokens(8192);
    setCapabilities({
      tools: true,
      vision: false,
      reasoning: false,
      customProtocol: false,
    });
    setEditingProviderId(null);
    setEditingModelId(null);
    setEditingBuiltIn(false);
    setProviderConfigTarget(null);
    setShowKey(false);
    setShowPresetMenu(false);
  };

  const choosePreset = (item) => {
    setSelectedPreset(item.id);
    setProviderName(item.name);
    setApiBase(item.apiBase);
    setModelName(item.modelName);
    setEditingProviderId(null);
    setEditingModelId(null);
    setEditingBuiltIn(false);
    setProviderConfigTarget(null);
    setShowPresetMenu(false);
  };

  const toggleCapability = (key) => {
    setCapabilities((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const startEditCustom = (provider) => {
    const model = provider.models?.[0] || {};
    setEditingProviderId(provider.id);
    setEditingModelId(model.id || provider.defaultModel || '');
    setEditingBuiltIn(false);
    setSelectedPreset('custom-edit');
    setProviderName(provider.name || '自定义模型');
    setApiBase(provider.apiBase || '');
    setApiKeyValue(getModelApiKey(provider.id, model.id || provider.defaultModel || ''));
    setModelName(model.name || model.id || provider.defaultModel || '');
    setContextTokens(model.contextTokens || model.maxTokens || 65536);
    setOutputTokens(model.outputTokens || 8192);
    setCapabilities({
      tools: model.capabilities?.tools ?? provider.capabilities?.tools ?? true,
      vision: model.capabilities?.vision ?? provider.capabilities?.vision ?? false,
      reasoning: model.capabilities?.reasoning ?? provider.capabilities?.reasoning ?? false,
      customProtocol: model.capabilities?.customProtocol ?? provider.capabilities?.customProtocol ?? false,
    });
    setShowPresetMenu(false);
    setStatus(`正在编辑 ${provider.name}`);
  };

  const startEditModel = useCallback((provider, model) => {
    if (!provider || !model) return;
    setEditingProviderId(provider.id);
    setEditingModelId(model.id);
    setEditingBuiltIn(!provider.id.startsWith('custom-'));
    setSelectedPreset(provider.id.startsWith('custom-') ? 'custom-edit' : provider.id);
    setProviderName(model.providerName || provider.name || '模型供应商');
    setApiBase(model.apiBase || provider.apiBase || '');
    setApiKeyValue(getModelApiKey(provider.id, model.id));
    setModelName(model.name || model.id || provider.defaultModel || '');
    setContextTokens(model.contextTokens || model.maxTokens || 65536);
    setOutputTokens(model.outputTokens || 8192);
    setCapabilities({
      tools: model.capabilities?.tools ?? provider.capabilities?.tools ?? true,
      vision: model.capabilities?.vision ?? provider.capabilities?.vision ?? false,
      reasoning: model.capabilities?.reasoning ?? provider.capabilities?.reasoning ?? false,
      customProtocol: model.capabilities?.customProtocol ?? provider.capabilities?.customProtocol ?? false,
    });
    setShowPresetMenu(false);
    setStatus(`正在编辑 ${provider.name} / ${model.name || model.id}`);
  }, [getModelApiKey]);

  useEffect(() => {
    if (!providerConfigTarget?.providerId) return;
    const frame = window.requestAnimationFrame(() => {
      const provider = getProviderConfig(providerConfigTarget.providerId);
      const model =
        provider?.models?.find((item) => item.id === providerConfigTarget.modelId) ||
        provider?.models?.[0];
      if (provider && model) {
        startEditModel(provider, model);
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [providerConfigTarget, getProviderConfig, startEditModel]);

  const handleDeleteCustom = (provider) => {
    const modelLabel = provider.models?.[0]?.name || provider.defaultModel || provider.name;
    if (!window.confirm(`确定要删除自定义模型「${modelLabel}」吗？`)) return;
    removeCustomProvider(provider.id);
    if (editingProviderId === provider.id) resetForm();
    if (providerConfigTarget?.providerId === provider.id) setProviderConfigTarget(null);
    setStatus(`已删除 ${modelLabel}`);
  };

  const handleSave = () => {
    if (!providerName.trim() || !apiBase.trim() || !modelName.trim()) {
      setStatus('请填写提供商、API 地址和模型名称。');
      return;
    }

    const payload = {
      providerName,
      apiBase,
      apiKey,
      modelName,
      contextTokens,
      outputTokens,
      capabilities,
    };
    const saved = isEditing
      ? updateProviderModelConfig(editingProviderId, editingModelId, payload)
      : addCustomModel(payload);

    if (!saved) {
      setStatus('保存失败，请检查配置。');
      return;
    }

    // Auto-save and close on success
    setStatus(isEditing ? `已更新 ${modelName} — 自动关闭` : `已添加 ${modelName} — 自动关闭`);
    if (isEditing) {
      setEditingModelId(
        saved.updatedModelId ||
        saved.models?.find((model) => model.name === modelName)?.id ||
        saved.defaultModel ||
        saved.models?.[0]?.id ||
        editingModelId
      );
      if (!editingBuiltIn && saved?.id) setEditingProviderId(saved.id);
    } else {
      setApiKeyValue('');
    }
    // Auto-close after brief delay so user sees the success message
    setTimeout(() => closeDialog(), 600);
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0, 0, 0, 0.72)',
        backdropFilter: 'blur(8px)',
        padding: '22px',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) closeDialog();
      }}
    >
      <div
        className="glass-card"
        style={{
          width: '560px',
          maxWidth: 'calc(100vw - 28px)',
          maxHeight: '90vh',
          overflow: 'hidden',
          display: 'grid',
          gridTemplateRows: 'auto 1fr auto',
        }}
      >
        <div
          style={{
            padding: '18px 20px 14px',
            borderBottom: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <div
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '9px',
              background: 'rgba(0, 102, 255, 0.12)',
              border: '1px solid rgba(0, 102, 255, 0.25)',
              color: '#66A3FF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Cpu size={18} />
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '17px', fontWeight: 700, color: 'var(--text-primary)' }}>
                {isEditing ? `编辑模型${editingLabel ? ` · ${editingLabel}` : ''}` : '添加模型'}
              </span>
              <span
                style={{
                  padding: '3px 8px',
                  borderRadius: '999px',
                  background: 'rgba(0, 255, 157, 0.1)',
                  border: '1px solid rgba(0, 255, 157, 0.22)',
                  color: '#00FF9D',
                  fontSize: '10px',
                  fontWeight: 600,
                }}
              >
                {editingBuiltIn ? '内置模型覆盖配置' : '仅支持 OpenAI 兼容协议 API'}
              </span>
            </div>
            <div style={{ marginTop: '3px', fontSize: '11px', color: 'var(--text-muted)' }}>
              {editingBuiltIn
                ? '可单独修改该模型显示名称、模型 ID、接口地址和 API Key；保存后实际调用会使用新配置。'
                : '适用于官方 API、转发网关、本地模型服务和兼容 /chat/completions 的接口。'}
            </div>
          </div>
          <button
            onClick={closeDialog}
            style={{
              width: '30px',
              height: '30px',
              borderRadius: 'var(--radius-sm)',
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={16} />
          </button>
        </div>

        <div className="settings-content" style={{ overflow: 'auto', padding: '18px 20px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <Field label="提供商" icon={Bot}>
                <div style={{ position: 'relative' }}>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <input
                      value={providerName}
                      onChange={(e) => {
                        setProviderName(e.target.value);
                        if (!isEditing) setSelectedPreset('custom-input');
                      }}
                      onFocus={focusStyle}
                      onBlur={blurStyle}
                      placeholder="DeepSeek / OpenAI / 本地模型"
                      style={{ ...inputStyle, flex: 1 }}
                    />
                    <IconButton
                      onClick={() => setShowPresetMenu(!showPresetMenu)}
                      title="选择预设"
                      disabled={isEditing}
                    >
                      <ChevronDown size={14} />
                    </IconButton>
                  </div>
                  {showPresetMenu && (
                    <div
                      style={{
                        position: 'absolute',
                        top: 'calc(100% + 6px)',
                        left: 0,
                        right: 0,
                        zIndex: 4,
                        padding: '5px',
                        borderRadius: 'var(--radius-md)',
                        border: '1px solid var(--border-default)',
                        background: 'rgba(12, 16, 28, 0.98)',
                        boxShadow: '0 14px 42px rgba(0,0,0,0.5)',
                      }}
                    >
                      {providerPresets.map((item) => (
                        <button
                          key={item.id}
                          onClick={() => choosePreset(item)}
                          style={{
                            width: '100%',
                            padding: '8px 10px',
                            border: 'none',
                            borderRadius: 'var(--radius-sm)',
                            background: item.id === selectedPreset ? 'rgba(0,102,255,0.12)' : 'transparent',
                            color: 'var(--text-primary)',
                            cursor: 'pointer',
                            textAlign: 'left',
                            fontSize: '12px',
                            fontFamily: 'inherit',
                          }}
                        >
                          {item.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </Field>

              <Field label="API Endpoint" icon={Server}>
                <input
                  value={apiBase}
                  onChange={(e) => setApiBase(e.target.value)}
                  onFocus={focusStyle}
                  onBlur={blurStyle}
                  placeholder="https://api.example.com/v1"
                  style={monoInputStyle}
                />
              </Field>

              <Field label="API KEY" icon={Key}>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={apiKey}
                    onChange={(e) => setApiKeyValue(e.target.value)}
                    onFocus={focusStyle}
                    onBlur={blurStyle}
                    placeholder="sk-..."
                    style={{ ...monoInputStyle, flex: 1 }}
                  />
                  <IconButton onClick={() => setShowKey(!showKey)} title={showKey ? '隐藏密钥' : '显示密钥'}>
                    {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
                  </IconButton>
                </div>
              </Field>

              <Field label="模型名称" icon={Link2}>
                <input
                  value={modelName}
                  onChange={(e) => setModelName(e.target.value)}
                  onFocus={focusStyle}
                  onBlur={blurStyle}
                  placeholder="deepseek-chat / gpt-4o / qwen-plus"
                  style={monoInputStyle}
                />
              </Field>

              <div
                style={{
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  padding: '12px',
                  background: 'rgba(255,255,255,0.02)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '7px', marginBottom: '10px' }}>
                  <Sliders size={14} color="#66A3FF" />
                  <span style={{ color: 'var(--text-primary)', fontWeight: 700, fontSize: '12px' }}>高级配置</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '12px' }}>
                  {[
                    ['tools', '工具调用'],
                    ['vision', '图片输入'],
                    ['reasoning', '推理模式'],
                    ['customProtocol', '自定义协议'],
                  ].map(([key, label]) => (
                    <label
                      key={key}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '7px',
                        padding: '8px 9px',
                        borderRadius: 'var(--radius-sm)',
                        border: `1px solid ${capabilities[key] ? 'rgba(0,255,157,0.25)' : 'var(--border-subtle)'}`,
                        background: capabilities[key] ? 'rgba(0,255,157,0.08)' : 'rgba(255,255,255,0.02)',
                        cursor: 'pointer',
                        fontSize: '11px',
                        color: capabilities[key] ? '#00FF9D' : 'var(--text-secondary)',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={capabilities[key]}
                        onChange={() => toggleCapability(key)}
                        style={{ accentColor: '#00FF9D' }}
                      />
                      {label}
                    </label>
                  ))}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <TokenField
                    label="输入 Token"
                    value={contextTokens}
                    onChange={setContextTokens}
                    options={[32768, 65536, 128000, 200000]}
                  />
                  <TokenField
                    label="输出 Token"
                    value={outputTokens}
                    onChange={setOutputTokens}
                    options={[4096, 8192, 16384, 32768]}
                  />
                </div>
              </div>

              {builtInProviders.length > 0 && (
                <div
                  style={{
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-md)',
                    padding: '12px',
                    background: 'rgba(255,255,255,0.02)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '7px', marginBottom: '10px' }}>
                    <Wrench size={13} color="#00FF9D" />
                    <span style={{ color: 'var(--text-primary)', fontWeight: 700, fontSize: '12px' }}>内置密钥</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    {builtInProviders.map((provider) => {
                      const hasKey = !!apiKeys[provider.id];
                      return (
                        <div
                          key={provider.id}
                          style={{
                            padding: '9px 10px',
                            borderRadius: 'var(--radius-sm)',
                            border: `1px solid ${hasKey ? 'rgba(0,255,157,0.2)' : 'var(--border-subtle)'}`,
                            background: hasKey ? 'rgba(0,255,157,0.04)' : 'rgba(255,255,255,0.02)',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                            <span style={{ color: 'var(--text-primary)', fontSize: '11px', fontWeight: 600 }}>
                              {provider.name}
                            </span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span style={{ color: hasKey ? '#00FF9D' : 'var(--text-muted)', fontSize: '10px' }}>
                                {hasKey ? '已配置' : '未配置'}
                              </span>
                              {hasKey && (
                                <button
                                  onClick={() => {
                                    if (window.confirm(`确定要删除 ${provider.name} 的 API 密钥吗？`)) {
                                      removeApiKey(provider.id);
                                      setStatus(`已删除 ${provider.name} 的密钥`);
                                    }
                                  }}
                                  title="删除密钥"
                                  style={{
                                    background: 'none',
                                    border: 'none',
                                    color: '#FF6B6B',
                                    cursor: 'pointer',
                                    padding: '2px',
                                    borderRadius: '3px',
                                    display: 'flex',
                                    alignItems: 'center',
                                  }}
                                >
                                  <Trash2 size={12} />
                                </button>
                              )}
                            </div>
                          </div>
                          <input
                            type="password"
                            placeholder={hasKey ? '更新 API KEY' : '输入 API KEY'}
                            onChange={(e) => {
                              if (e.target.value.trim()) setApiKey(provider.id, e.target.value.trim());
                            }}
                            onFocus={focusStyle}
                            onBlur={blurStyle}
                            style={{ ...monoInputStyle, padding: '7px 8px', fontSize: '10px' }}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {customProviders.length > 0 && (
                <div
                  style={{
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-md)',
                    padding: '12px',
                    background: 'rgba(255,255,255,0.02)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '7px', marginBottom: '10px' }}>
                    <Wrench size={13} color="#B47CFF" />
                    <span style={{ color: 'var(--text-primary)', fontWeight: 700, fontSize: '12px' }}>自定义模型</span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {customProviders.map((provider) => {
                      const model = provider.models?.[0] || {};
                      const editingThis = editingProviderId === provider.id;
                      return (
                        <div
                          key={provider.id}
                          style={{
                            padding: '9px 10px',
                            borderRadius: 'var(--radius-sm)',
                            border: editingThis
                              ? '1px solid rgba(0, 102, 255, 0.36)'
                              : '1px solid rgba(153, 68, 255, 0.18)',
                            background: editingThis ? 'rgba(0, 102, 255, 0.08)' : 'rgba(153, 68, 255, 0.04)',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <Bot size={14} color={editingThis ? '#66A3FF' : '#B47CFF'} />
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                                <span style={{ color: 'var(--text-primary)', fontSize: '12px', fontWeight: 700 }}>
                                  {provider.name}
                                </span>
                                <span style={{ color: apiKeys[provider.id] ? '#00FF9D' : 'var(--text-muted)', fontSize: '10px', flexShrink: 0 }}>
                                  {apiKeys[provider.id] ? '已配置 Key' : '未配置 Key'}
                                </span>
                              </div>
                              <div
                                style={{
                                  color: 'var(--text-muted)',
                                  fontSize: '10px',
                                  fontFamily: '"Geist Mono", monospace',
                                  overflow: 'hidden',
                                  whiteSpace: 'nowrap',
                                  textOverflow: 'ellipsis',
                                  marginTop: '3px',
                                }}
                                title={`${model.name || provider.defaultModel || ''} · ${provider.apiBase}`}
                              >
                                {model.name || provider.defaultModel} · {provider.apiBase}
                              </div>
                            </div>
                            <IconButton onClick={() => startEditCustom(provider)} title="编辑模型">
                              <Pencil size={14} />
                            </IconButton>
                            <IconButton onClick={() => handleDeleteCustom(provider)} title="删除模型" danger>
                              <Trash2 size={14} />
                            </IconButton>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

        <div
          style={{
            padding: '14px 20px',
            borderTop: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
          }}
        >
          <div style={{ flex: 1, color: status.includes('已添加') || status.includes('已更新') || status.includes('已删除') ? '#00FF9D' : '#FFB800', fontSize: '11px' }}>
            {status}
          </div>
          {isEditing && (
            <button
              onClick={() => {
                resetForm();
                setStatus('');
              }}
              style={{
                padding: '9px 14px',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-subtle)',
                background: 'rgba(255,255,255,0.04)',
                color: 'var(--text-secondary)',
                cursor: 'pointer',
                fontSize: '12px',
                fontFamily: 'inherit',
              }}
            >
              取消编辑
            </button>
          )}
          <button
            onClick={closeDialog}
            style={{
              padding: '9px 14px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-subtle)',
              background: 'rgba(255,255,255,0.04)',
              color: 'var(--text-secondary)',
              cursor: 'pointer',
              fontSize: '12px',
              fontFamily: 'inherit',
            }}
          >
            取消
          </button>
          <button
            onClick={handleSave}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '9px 16px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid rgba(0,102,255,0.35)',
              background: 'rgba(0,102,255,0.16)',
              color: '#8FBDFF',
              cursor: 'pointer',
              fontSize: '12px',
              fontWeight: 700,
              fontFamily: 'inherit',
            }}
          >
            {isEditing ? <Save size={14} /> : <Plus size={14} />}
            {isEditing ? '保存修改' : '保存模型'}
          </button>
        </div>
      </div>
    </div>
  );
}

function Field({ label, icon: Icon, children }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-secondary)', fontSize: '11px', fontWeight: 700 }}>
        <Icon size={12} color="var(--text-muted)" />
        {label}
      </span>
      {children}
    </label>
  );
}

function IconButton({ children, onClick, title, danger = false, disabled = false }) {
  return (
    <button
      type="button"
      onClick={disabled ? undefined : onClick}
      title={title}
      disabled={disabled}
      style={{
        width: '38px',
        minWidth: '38px',
        borderRadius: 'var(--radius-md)',
        border: `1px solid ${danger ? 'rgba(255,68,68,0.22)' : 'var(--border-subtle)'}`,
        background: danger ? 'rgba(255,68,68,0.06)' : 'rgba(255,255,255,0.04)',
        color: danger ? '#FF6B6B' : 'var(--text-muted)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.45 : 1,
      }}
    >
      {children}
    </button>
  );
}

function TokenField({ label, value, onChange, options }) {
  return (
    <div>
      <div style={{ color: 'var(--text-muted)', fontSize: '10px', marginBottom: '6px' }}>{label}</div>
      <input
        type="number"
        min="1"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={focusStyle}
        onBlur={blurStyle}
        style={{ ...monoInputStyle, padding: '8px 9px', fontSize: '11px' }}
      />
      <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', marginTop: '6px' }}>
        {options.map((option) => (
          <button
            key={option}
            onClick={() => onChange(option)}
            style={{
              padding: '3px 7px',
              borderRadius: '6px',
              border: `1px solid ${Number(value) === option ? 'rgba(0,102,255,0.35)' : 'var(--border-subtle)'}`,
              background: Number(value) === option ? 'rgba(0,102,255,0.12)' : 'rgba(255,255,255,0.03)',
              color: Number(value) === option ? '#66A3FF' : 'var(--text-muted)',
              fontSize: '10px',
              fontFamily: '"Geist Mono", monospace',
              cursor: 'pointer',
            }}
          >
            {option >= 1000 ? `${Math.round(option / 1000)}K` : option}
          </button>
        ))}
      </div>
    </div>
  );
}

function Panel({ title, children }) {
  return (
    <section
      style={{
        border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--radius-md)',
        background: 'rgba(255,255,255,0.02)',
        padding: '12px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '7px', marginBottom: '10px' }}>
        <Wrench size={13} color="#00FF9D" />
        <span style={{ color: 'var(--text-primary)', fontWeight: 700, fontSize: '12px' }}>{title}</span>
      </div>
      {children}
    </section>
  );
}
