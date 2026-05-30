import { useState } from 'react';
import {
  Sliders,
  Download,
  FileText,
  Key,
  Monitor,
  Globe,
  ChevronLeft,
  Upload,
  Trash2,
  Keyboard,
  Zap,
  Palette,
  Bell,
  Info,
  MessageSquare,
  Sparkles,
  Shield,
  RotateCcw,
  Clock,
  Type,
  MousePointerClick,
  Volume2,
  MonitorUp,
  Eye,
  EyeOff,
  Code2,
  RefreshCw,
  Brain,
  Hash,
  FileCode,
  Settings,
  Timer,
  Image,
  UserRound,
  Bot,
  Cpu,
  Server,
  Save,
} from 'lucide-react';
import { useModelStore, PROVIDERS } from '../../stores/modelStore';
import { useChatStore } from '../../stores/chatStore';
import { useUIStore } from '../../stores/uiStore';
import NeonButton from '../common/NeonButton';
import TechBadge from '../common/TechBadge';
import SettingItem, { BooleanSetting } from './SettingItem';
import SettingSection from './SettingSection';
import SkillsPanel from './SkillsPanel';
import AutomationPanel from './AutomationPanel';
import { useVisionStore } from '../../stores/visionStore';

const tabs = [
  { id: 'model', label: '模型', icon: Sliders },
  { id: 'keys', label: '密钥', icon: Key },
  { id: 'vision', label: '视觉识别', icon: Eye },
  { id: 'chat', label: '对话', icon: MessageSquare },
  { id: 'skills', label: '技能', icon: Brain },
  { id: 'automation', label: '自动化', icon: Timer },
  { id: 'data', label: '数据', icon: Download },
  { id: 'appearance', label: '外观', icon: Palette },
  { id: 'shortcuts', label: '快捷键', icon: Keyboard },
  { id: 'advanced', label: '高级', icon: Zap },
  { id: 'about', label: '关于', icon: Info },
];

const themeOptions = [
  { label: '赛博朋克', value: 'cyberpunk' },
  { label: '深色', value: 'dark' },
  { label: '浅色', value: 'light' },
];

const appearanceInputStyle = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '8px 10px',
  borderRadius: 'var(--radius-sm)',
  border: '1px solid var(--border-subtle)',
  background: 'rgba(0,0,0,0.24)',
  color: 'var(--text-primary)',
  fontSize: '11px',
  fontFamily: 'inherit',
  outline: 'none',
};

const appearanceButtonStyle = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  height: '28px',
  padding: '0 10px',
  borderRadius: 'var(--radius-sm)',
  border: '1px solid var(--border-subtle)',
  background: 'rgba(255,255,255,0.04)',
  color: 'var(--text-secondary)',
  cursor: 'pointer',
  fontSize: '11px',
  fontFamily: 'inherit',
};

export default function SettingsView() {
  const {
    capabilityLevel,
    setCapabilityLevel,
    mode,
    setMode,
    activeProvider,
    activeModel,
  } = useModelStore();
  const {
    openChat,
    theme,
    setTheme,
    appearance,
    updateAppearance,
    notifications,
    updateNotifications,
    chatSettings,
    updateChatSettings,
    shortcuts,
    advancedSettings,
    updateAdvancedSettings,
    resetAllSettings,
  } = useUIStore();
  const { exportConversation, activeConversationId, conversations, replaceConversations, clearConversations } = useChatStore();
  const {
    apiBase,
    apiKey,
    model,
    showKey,
    status: visionStatus,
    setApiBase,
    setApiKey,
    setModel,
    setShowKey: setVisionShowKey,
    applyPreset,
    saveAndSync,
    clearStatus,
  } = useVisionStore();

  const [activeTab, setActiveTab] = useState('model');
  const [exportFormat, setExportFormat] = useState('markdown');
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  // ========= 导出功能 =========
  const handleExport = () => {
    if (!activeConversationId) return;
    const content = exportConversation(activeConversationId, exportFormat);
    const ext = exportFormat === 'json' ? '.json' : '.md';
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `t-code-export-${Date.now()}${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyExport = () => {
    if (!activeConversationId) return;
    const content = exportConversation(activeConversationId, exportFormat);
    navigator.clipboard.writeText(content);
  };

  const handleExportAll = () => {
    const allData = {
      conversations,
      exportedAt: new Date().toISOString(),
      version: '1.0.0',
    };
    const blob = new Blob([JSON.stringify(allData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `t-code-full-backup-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = JSON.parse(ev.target.result);
        if (data.conversations && Array.isArray(data.conversations)) {
          replaceConversations(data.conversations);
          alert(`成功导入 ${data.conversations.length} 个对话`);
        } else {
          alert('无效的备份文件格式');
        }
      } catch {
        alert('文件解析失败');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleClearAll = () => {
    clearConversations();
    setShowResetConfirm(false);
  };

  const readImageFile = (file, onLoad) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      alert('请选择图片文件');
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => onLoad(event.target.result);
    reader.readAsDataURL(file);
  };

  // ========= 选项卡按钮通用样式 =========
  const tabBtnStyle = (isActive, accentColor = 'var(--accent-primary)') => ({
    flex: 1,
    padding: '10px 6px',
    borderRadius: 'var(--radius-md)',
    border: `1px solid ${isActive ? `${accentColor}66` : 'var(--border-subtle)'}`,
    background: isActive
      ? `${accentColor}15`
      : 'transparent',
    cursor: 'pointer',
    textAlign: 'center',
    transition: 'all var(--transition-fast)',
    fontFamily: 'inherit',
    position: 'relative',
    overflow: 'hidden',
  });

  const tabBtnTextStyle = (isActive, accentColor = 'var(--accent-primary)') => ({
    fontSize: '13px',
    fontWeight: isActive ? 600 : 500,
    color: isActive ? accentColor : 'var(--text-primary)',
    transition: 'color var(--transition-fast)',
  });

  const tabBtnDescStyle = {
    fontSize: '10px',
    color: 'var(--text-muted)',
    marginTop: '2px',
    transition: 'color var(--transition-fast)',
  };

  // ========= 各标签页内容 =========
  const tabContent = () => {
    switch (activeTab) {
      // ===== 模型 =====
      case 'model':
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            {/* 模型参数 */}
            <SettingSection title="模型参数" icon={Sliders} iconColor="var(--accent-primary)">
              {/* 能力等级 */}
              <div style={{ padding: '14px 0' }}>
                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '10px',
                }}>
                  <label style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: 500 }}>
                    模型能力
                  </label>
                  <TechBadge variant="blue">{{ low: '低', medium: '中', high: '高', ultra: '超高' }[capabilityLevel]}</TechBadge>
                </div>
                <div style={{ display: 'flex', gap: '6px' }}>
                  {[
                    { key: 'low', label: '低', desc: '基础处理' },
                    { key: 'medium', label: '中', desc: '日常使用' },
                    { key: 'high', label: '高', desc: '深度分析' },
                    { key: 'ultra', label: '超高', desc: '全量推理' },
                  ].map((opt) => {
                    const isActive = capabilityLevel === opt.key;
                    return (
                      <button
                        key={opt.key}
                        onClick={() => setCapabilityLevel(opt.key)}
                        style={tabBtnStyle(isActive, '#0066FF')}
                        onMouseEnter={(e) => {
                          if (!isActive) e.currentTarget.style.background = 'var(--bg-hover)';
                        }}
                        onMouseLeave={(e) => {
                          if (!isActive) e.currentTarget.style.background = 'transparent';
                        }}
                      >
                        <div style={tabBtnTextStyle(isActive, '#0066FF')}>
                          {opt.label}
                        </div>
                        <div style={tabBtnDescStyle}>
                          {opt.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div style={{ height: '1px', background: 'var(--border-subtle)', margin: '0' }} />

              {/* 模式 */}
              <div style={{ padding: '14px 0' }}>
                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '10px',
                }}>
                  <label style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: 500 }}>
                    模式
                  </label>
                  <TechBadge variant="green">{{ default: '默认权限', auto_review: '自动省察', full: '完全权限' }[mode]}</TechBadge>
                </div>
                <div style={{ display: 'flex', gap: '6px' }}>
                  {[
                    { key: 'default', label: '默认权限', desc: '标准权限控制' },
                    { key: 'auto_review', label: '自动省察', desc: '操作需人工确认' },
                    { key: 'full', label: '完全权限', desc: '无限制使用所有功能' },
                  ].map((opt) => {
                    const isActive = mode === opt.key;
                    return (
                      <button
                        key={opt.key}
                        onClick={() => setMode(opt.key)}
                        style={tabBtnStyle(isActive, '#00FF9D')}
                        onMouseEnter={(e) => {
                          if (!isActive) e.currentTarget.style.background = 'var(--bg-hover)';
                        }}
                        onMouseLeave={(e) => {
                          if (!isActive) e.currentTarget.style.background = 'transparent';
                        }}
                      >
                        <div style={tabBtnTextStyle(isActive, '#00FF9D')}>
                          {opt.label}
                        </div>
                        <div style={tabBtnDescStyle}>
                          {opt.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </SettingSection>

            {/* 当前模型信息 */}
            <SettingSection title="当前模型" icon={Sparkles} iconColor="#00FF9D">
              <div style={{ padding: '14px 0' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <div style={{
                    padding: '12px 14px',
                    background: 'rgba(0, 255, 157, 0.05)',
                    border: '1px solid rgba(0, 255, 157, 0.15)',
                    borderRadius: 'var(--radius-md)',
                    transition: 'border-color var(--transition-fast)',
                  }}
                    onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'rgba(0, 255, 157, 0.3)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'rgba(0, 255, 157, 0.15)'; }}
                  >
                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '4px' }}>提供商</div>
                    <div style={{ fontSize: '13px', color: '#00FF9D', fontWeight: 600 }}>{activeProvider}</div>
                  </div>
                  <div style={{
                    padding: '12px 14px',
                    background: 'rgba(0, 102, 255, 0.05)',
                    border: '1px solid rgba(0, 102, 255, 0.15)',
                    borderRadius: 'var(--radius-md)',
                    transition: 'border-color var(--transition-fast)',
                  }}
                    onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'rgba(0, 102, 255, 0.3)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'rgba(0, 102, 255, 0.15)'; }}
                  >
                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '4px' }}>模型</div>
                    <div style={{ fontSize: '13px', color: 'var(--text-primary)', fontWeight: 600 }}>{activeModel}</div>
                  </div>
                </div>
              </div>
            </SettingSection>

            {/* 支持的提供商概览 */}
            <SettingSection title="支持的提供商" icon={Shield} iconColor="#FFB800">
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', padding: '14px 0' }}>
                {Object.values(PROVIDERS).filter(p => p.id !== 'custom').map((provider) => (
                  <div
                    key={provider.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      padding: '10px 12px',
                      background: 'rgba(255,255,255,0.02)',
                      borderRadius: 'var(--radius-sm)',
                      border: `1px solid ${activeProvider === provider.id ? 'rgba(0, 102, 255, 0.3)' : 'var(--border-subtle)'}`,
                      transition: 'all var(--transition-fast)',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.background = 'var(--bg-hover)';
                      if (activeProvider !== provider.id) e.currentTarget.style.borderColor = 'rgba(255,255,255,0.08)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.background = 'rgba(255,255,255,0.02)';
                      if (activeProvider !== provider.id) e.currentTarget.style.borderColor = 'var(--border-subtle)';
                    }}
                  >
                    <div style={{
                      width: '6px',
                      height: '6px',
                      borderRadius: '50%',
                      background: activeProvider === provider.id
                        ? 'linear-gradient(135deg, #0066FF, #3388FF)'
                        : 'var(--text-muted)',
                      boxShadow: activeProvider === provider.id ? '0 0 6px rgba(0, 102, 255, 0.6)' : 'none',
                      flexShrink: 0,
                    }} />
                    <div>
                      <div style={{ fontSize: '11px', color: 'var(--text-primary)', fontWeight: 500 }}>{provider.name}</div>
                      <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>{provider.models.length} 个模型</div>
                    </div>
                  </div>
                ))}
              </div>
            </SettingSection>
          </div>
        );

      // ===== 密钥 =====
      case 'keys':
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            <SettingSection title="API 密钥配置" icon={Key} iconColor="#FFB800">
              <div style={{ padding: '14px 0' }}>
                <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '16px', lineHeight: '1.6' }}>
                  管理您的 API 密钥，用于调用各大模型提供商的接口。
                  密钥仅存储在本地浏览器中，不会发送到任何服务器。
                </p>
                <NeonButton variant="primary" onClick={() => {
                  useUIStore.getState().setProviderConfigOpen(true);
                }}>
                  打开密钥管理
                </NeonButton>
              </div>
            </SettingSection>

            {/* 提供商密钥状态 */}
            <SettingSection title="密钥状态" icon={Shield} iconColor="#00FF9D">
              <div style={{ padding: '14px 0', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {Object.values(PROVIDERS).map((provider) => {
                  const { apiKeys } = useModelStore.getState();
                  const hasKey = !!apiKeys[provider.id];
                  return (
                    <div
                      key={provider.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '10px 12px',
                        borderRadius: 'var(--radius-sm)',
                        background: 'rgba(255,255,255,0.02)',
                        transition: 'background var(--transition-fast)',
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--bg-hover)'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.02)'; }}
                    >
                      <span style={{ fontSize: '12px', color: 'var(--text-primary)' }}>{provider.name}</span>
                      <TechBadge variant={hasKey ? 'green' : 'blue'}>
                        {hasKey ? '已配置' : '未配置'}
                      </TechBadge>
                    </div>
                  );
                })}
              </div>
            </SettingSection>
          </div>
        );

      // ===== 视觉识别 =====
      case 'vision':
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            <SettingSection title="Vision API 配置" icon={Eye} iconColor="#00FF9D">
              <div style={{ padding: '14px 0' }}>
                <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '16px', lineHeight: '1.6' }}>
                  配置视觉识别 API，让 DeepSeek 等无原生识图能力的模型也能"看懂"图片。
                  配置将自动同步到 vision.js 脚本，上传图片时会自动调用。
                </p>

                {/* 预设选择 */}
                <div style={{ marginBottom: '16px' }}>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '8px', fontWeight: 600 }}>
                    快速预设
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                    {[
                      { id: 'qwen', label: '千问 VL', desc: '推荐·免费额度', apiBase: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-vl-max' },
                      { id: 'qwen-omni', label: '千问 Omni', desc: '多模态·更强', apiBase: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen3.5-omni-plus' },
                      { id: 'openai', label: 'GPT-4o Mini', desc: 'OpenAI·按量', apiBase: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
                      { id: 'openai-4o', label: 'GPT-4o', desc: 'OpenAI·最强', apiBase: 'https://api.openai.com/v1', model: 'gpt-4o' },
                    ].map((preset) => (
                      <button
                        key={preset.id}
                        onClick={() => applyPreset(preset)}
                        style={{
                          padding: '10px 12px',
                          borderRadius: 'var(--radius-md)',
                          border: '1px solid var(--border-subtle)',
                          background: 'rgba(255,255,255,0.02)',
                          cursor: 'pointer',
                          textAlign: 'left',
                          transition: 'all var(--transition-fast)',
                          fontFamily: 'inherit',
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.borderColor = 'rgba(0, 255, 157, 0.35)';
                          e.currentTarget.style.background = 'rgba(0, 255, 157, 0.05)';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.borderColor = 'var(--border-subtle)';
                          e.currentTarget.style.background = 'rgba(255,255,255,0.02)';
                        }}
                      >
                        <div style={{ fontSize: '12px', color: 'var(--text-primary)', fontWeight: 600 }}>{preset.label}</div>
                        <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '2px' }}>{preset.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* API 地址 */}
                <FieldRow label="API 地址" icon={Server}>
                  <input
                    value={apiBase}
                    onChange={(e) => setApiBase(e.target.value)}
                    onFocus={focusStyle}
                    onBlur={blurStyle}
                    placeholder="https://dashscope.aliyuncs.com/compatible-mode/v1"
                    style={{ ...monoInputStyle, width: '100%', boxSizing: 'border-box' }}
                  />
                </FieldRow>

                {/* API Key */}
                <FieldRow label="API Key" icon={Key}>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <input
                      type={showKey ? 'text' : 'password'}
                      value={apiKey}
                      onChange={(e) => setApiKey(e.target.value)}
                      onFocus={focusStyle}
                      onBlur={blurStyle}
                      placeholder="sk-..."
                      style={{ ...monoInputStyle, flex: 1 }}
                    />
                    <button
                      onClick={() => setVisionShowKey(!showKey)}
                      title={showKey ? '隐藏密钥' : '显示密钥'}
                      style={{
                        width: '38px',
                        borderRadius: 'var(--radius-md)',
                        border: '1px solid var(--border-subtle)',
                        background: 'rgba(255,255,255,0.04)',
                        color: 'var(--text-muted)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                      }}
                    >
                      {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </FieldRow>

                {/* 模型名称 */}
                <FieldRow label="模型名称" icon={Cpu}>
                  <input
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    onFocus={focusStyle}
                    onBlur={blurStyle}
                    placeholder="qwen-vl-max"
                    style={{ ...monoInputStyle, width: '100%', boxSizing: 'border-box' }}
                  />
                </FieldRow>

                {/* 保存按钮 */}
                <div style={{ marginTop: '16px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <NeonButton variant="primary" icon={Save} onClick={saveAndSync}>
                    保存配置
                  </NeonButton>
                  <span style={{
                    fontSize: '11px',
                    color: visionStatus && visionStatus.startsWith('✅') ? '#00FF9D' : visionStatus && visionStatus.startsWith('⚠️') ? '#FFB800' : 'var(--text-muted)',
                  }}>
                    {visionStatus}
                  </span>
                </div>
              </div>
            </SettingSection>

            {/* 使用说明 */}
            <SettingSection title="使用说明" icon={Info} iconColor="var(--accent-primary)">
              <div style={{ padding: '14px 0', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <TipRow title="自动触发" desc="上传图片或粘贴截图后，AI 会自动调用 Vision API 识别图片内容，无需手动操作。" />
                <TipRow title="推荐服务" desc="千问 VL (qwen-vl-max)：阿里云百炼，新用户 100 万 token 免费，约 0.02 元/次。" />
                <TipRow title="兼容格式" desc="支持所有 OpenAI 兼容格式的 Vision API，可自定义 API 地址和模型。" />
                <TipRow title="隐私安全" desc="API Key 和图片仅存储在本地，图片以 base64 编码发送至 API 进行识别。" />
                <div style={{
                  marginTop: '6px',
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'rgba(0, 102, 255, 0.06)',
                  border: '1px solid rgba(0, 102, 255, 0.15)',
                }}>
                  <div style={{ fontSize: '11px', color: 'var(--text-secondary)', lineHeight: '1.6' }}>
                    <strong style={{ color: '#66A3FF' }}>获取 API Key：</strong>
                    <br />
                    千问 VL → <a href="#" onClick={(e) => { e.preventDefault(); window.open('https://bailian.console.aliyun.com/', '_blank'); }} style={{ color: '#66A3FF', textDecoration: 'underline' }}>阿里云百炼控制台</a>
                    <br />
                    OpenAI → <a href="#" onClick={(e) => { e.preventDefault(); window.open('https://platform.openai.com/api-keys', '_blank'); }} style={{ color: '#66A3FF', textDecoration: 'underline' }}>OpenAI Platform</a>
                  </div>
                </div>
              </div>
            </SettingSection>
          </div>
        );

      // ===== 对话 =====
      case 'chat':
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            <SettingSection title="输入行为" icon={MousePointerClick} iconColor="var(--accent-primary)">
              <BooleanSetting
                title="Enter 发送消息"
                description="按 Enter 发送，Shift+Enter 换行"
                icon={Code2}
                value={chatSettings.sendOnEnter}
                onChange={(v) => updateChatSettings({ sendOnEnter: v })}
              />
              <BooleanSetting
                title="智能自动滚动"
                description="开启：发送消息后自动下拉到回复位置，允许自由浏览历史；关闭：仅当距离新内容较近时才自动下拉"
                icon={MousePointerClick}
                value={chatSettings.autoScroll}
                onChange={(v) => updateChatSettings({ autoScroll: v })}
              />
            </SettingSection>

            <SettingSection title="消息显示" icon={Eye} iconColor="#00FF9D">
              <BooleanSetting
                title="显示时间戳"
                description="在每条消息旁显示发送时间"
                icon={Clock}
                value={chatSettings.showTimestamp}
                onChange={(v) => updateChatSettings({ showTimestamp: v })}
              />
              <BooleanSetting
                title="显示 Token 用量"
                description="显示每条回复的 Token 消耗"
                icon={Hash}
                value={chatSettings.showTokenCount}
                onChange={(v) => updateChatSettings({ showTokenCount: v })}
              />
              <BooleanSetting
                title="代码块复制按钮"
                description="在代码块右上角显示复制按钮"
                icon={FileCode}
                value={chatSettings.codeCopyButton}
                onChange={(v) => updateChatSettings({ codeCopyButton: v })}
              />
              <SettingItem
                icon={Type}
                title="消息字体大小"
                description="调整聊天消息的显示大小"
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <button
                    onClick={() => updateChatSettings({ fontSize: Math.max(12, chatSettings.fontSize - 1) })}
                    style={{
                      width: '28px',
                      height: '28px',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--border-subtle)',
                      background: 'transparent',
                      color: 'var(--text-secondary)',
                      cursor: 'pointer',
                      fontSize: '14px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transition: 'all var(--transition-fast)',
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'rgba(0,102,255,0.3)'; e.currentTarget.style.color = '#0066FF'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border-subtle)'; e.currentTarget.style.color = 'var(--text-secondary)'; }}
                  >
                    -
                  </button>
                  <span style={{
                    fontSize: '12px',
                    color: '#0066FF',
                    fontWeight: 600,
                    fontFamily: '"Geist Mono", monospace',
                    minWidth: '32px',
                    textAlign: 'center',
                  }}>
                    {chatSettings.fontSize}px
                  </span>
                  <button
                    onClick={() => updateChatSettings({ fontSize: Math.min(20, chatSettings.fontSize + 1) })}
                    style={{
                      width: '28px',
                      height: '28px',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--border-subtle)',
                      background: 'transparent',
                      color: 'var(--text-secondary)',
                      cursor: 'pointer',
                      fontSize: '14px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transition: 'all var(--transition-fast)',
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'rgba(0,102,255,0.3)'; e.currentTarget.style.color = '#0066FF'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border-subtle)'; e.currentTarget.style.color = 'var(--text-secondary)'; }}
                  >
                    +
                  </button>
                </div>
              </SettingItem>
            </SettingSection>

            {/* 对话统计 */}
            <SettingSection title="对话统计" icon={BarChart} iconColor="#FFB800">
              <div style={{ padding: '14px 0' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <div style={{
                    padding: '14px',
                    background: 'rgba(0, 102, 255, 0.05)',
                    border: '1px solid rgba(0, 102, 255, 0.15)',
                    borderRadius: 'var(--radius-md)',
                    textAlign: 'center',
                    transition: 'border-color var(--transition-fast)',
                  }}
                    onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'rgba(0, 102, 255, 0.3)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'rgba(0, 102, 255, 0.15)'; }}
                  >
                    <div style={{ fontSize: '22px', color: '#0066FF', fontWeight: 700, fontFamily: '"Geist Mono", monospace' }}>
                      {conversations.length}
                    </div>
                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '2px' }}>对话总数</div>
                  </div>
                  <div style={{
                    padding: '14px',
                    background: 'rgba(0, 255, 157, 0.05)',
                    border: '1px solid rgba(0, 255, 157, 0.15)',
                    borderRadius: 'var(--radius-md)',
                    textAlign: 'center',
                    transition: 'border-color var(--transition-fast)',
                  }}
                    onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'rgba(0, 255, 157, 0.3)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'rgba(0, 255, 157, 0.15)'; }}
                  >
                    <div style={{ fontSize: '22px', color: '#00FF9D', fontWeight: 700, fontFamily: '"Geist Mono", monospace' }}>
                      {conversations.reduce((acc, c) => acc + (c.messages?.length || 0), 0)}
                    </div>
                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '2px' }}>消息总数</div>
                  </div>
                </div>
              </div>
            </SettingSection>
          </div>
        );

      // ===== 技能 =====
      case 'skills':
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            <SkillsPanel />
          </div>
        );

      // ===== 自动化 =====
      case 'automation':
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            <AutomationPanel />
          </div>
        );

      // ===== 数据 =====
      case 'data':
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            <SettingSection title="导出当前对话" icon={Download} iconColor="var(--accent-primary)">
              <div style={{ padding: '14px 0' }}>
                <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '12px', lineHeight: '1.6' }}>
                  导出当前选中的对话记录
                </p>
                <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
                  <button
                    onClick={() => setExportFormat('markdown')}
                    style={{
                      flex: 1,
                      padding: '8px',
                      borderRadius: 'var(--radius-md)',
                      border: `1px solid ${exportFormat === 'markdown' ? 'rgba(0, 102, 255, 0.5)' : 'var(--border-subtle)'}`,
                      background: exportFormat === 'markdown' ? 'rgba(0, 102, 255, 0.1)' : 'transparent',
                      color: exportFormat === 'markdown' ? '#0066FF' : 'var(--text-secondary)',
                      cursor: 'pointer',
                      fontSize: '12px',
                      fontFamily: 'inherit',
                      fontWeight: exportFormat === 'markdown' ? 600 : 400,
                      transition: 'all var(--transition-fast)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '4px',
                    }}
                    onMouseEnter={(e) => {
                      if (exportFormat !== 'markdown') e.currentTarget.style.background = 'var(--bg-hover)';
                    }}
                    onMouseLeave={(e) => {
                      if (exportFormat !== 'markdown') e.currentTarget.style.background = 'transparent';
                    }}
                  >
                    <FileText size={14} />
                    Markdown
                  </button>
                  <button
                    onClick={() => setExportFormat('json')}
                    style={{
                      flex: 1,
                      padding: '8px',
                      borderRadius: 'var(--radius-md)',
                      border: `1px solid ${exportFormat === 'json' ? 'rgba(0, 102, 255, 0.5)' : 'var(--border-subtle)'}`,
                      background: exportFormat === 'json' ? 'rgba(0, 102, 255, 0.1)' : 'transparent',
                      color: exportFormat === 'json' ? '#0066FF' : 'var(--text-secondary)',
                      cursor: 'pointer',
                      fontSize: '12px',
                      fontFamily: 'inherit',
                      fontWeight: exportFormat === 'json' ? 600 : 400,
                      transition: 'all var(--transition-fast)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '4px',
                    }}
                    onMouseEnter={(e) => {
                      if (exportFormat !== 'json') e.currentTarget.style.background = 'var(--bg-hover)';
                    }}
                    onMouseLeave={(e) => {
                      if (exportFormat !== 'json') e.currentTarget.style.background = 'transparent';
                    }}
                  >
                    <FileCode size={14} />
                    JSON
                  </button>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <NeonButton variant="primary" icon={Download} onClick={handleExport}>
                    下载
                  </NeonButton>
                  <NeonButton variant="secondary" onClick={handleCopyExport}>
                    复制到剪贴板
                  </NeonButton>
                </div>
              </div>
            </SettingSection>

            <SettingSection title="完整备份" icon={Shield} iconColor="#00FF9D">
              <div style={{ padding: '14px 0' }}>
                <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '12px', lineHeight: '1.6' }}>
                  导出或导入所有对话记录，包括完整的消息历史
                </p>
                <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
                  <NeonButton variant="primary" icon={Download} onClick={handleExportAll}>
                    导出全部对话
                  </NeonButton>
                  <label>
                    <NeonButton variant="secondary" icon={Upload}>
                      导入备份
                    </NeonButton>
                    <input
                      type="file"
                      accept=".json"
                      onChange={handleImport}
                      style={{ display: 'none' }}
                    />
                  </label>
                </div>
              </div>
            </SettingSection>

            <SettingSection title="危险操作" icon={Trash2} iconColor="#FF4444">
              <div style={{ padding: '14px 0' }}>
                <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '12px', lineHeight: '1.6' }}>
                  以下操作不可撤销，请谨慎执行
                </p>
                {!showResetConfirm ? (
                  <NeonButton
                    variant="danger"
                    icon={Trash2}
                    onClick={() => setShowResetConfirm(true)}
                  >
                    清除所有对话
                  </NeonButton>
                ) : (
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <span style={{ fontSize: '12px', color: '#FF4444' }}>确认重置？</span>
                    <NeonButton
                      variant="danger"
                      icon={Trash2}
                      onClick={handleClearAll}
                    >
                      确认清除
                    </NeonButton>
                    <NeonButton
                      variant="secondary"
                      onClick={() => setShowResetConfirm(false)}
                    >
                      取消
                    </NeonButton>
                  </div>
                )}
              </div>
            </SettingSection>
          </div>
        );

      // ===== 外观 =====
      case 'appearance':
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            <SettingSection title="主题" icon={Palette} iconColor="var(--accent-primary)">
              <SettingItem
                icon={Monitor}
                title="选择主题"
                description="更改应用的视觉风格"
              >
                <div style={{ display: 'flex', gap: '6px' }}>
                  {themeOptions.map((t) => (
                    <button
                      key={t.value}
                      onClick={() => setTheme(t.value)}
                      style={{
                        padding: '6px 14px',
                        borderRadius: 'var(--radius-sm)',
                        border: `1px solid ${
                          theme === t.value ? 'rgba(0, 102, 255, 0.5)' : 'var(--border-subtle)'
                        }`,
                        background: theme === t.value ? 'rgba(0, 102, 255, 0.1)' : 'transparent',
                        color: theme === t.value ? '#0066FF' : 'var(--text-secondary)',
                        cursor: 'pointer',
                        fontSize: '12px',
                        fontFamily: 'inherit',
                        fontWeight: theme === t.value ? 600 : 400,
                        transition: 'all var(--transition-fast)',
                      }}
                      onMouseEnter={(e) => {
                        if (theme !== t.value) e.currentTarget.style.background = 'var(--bg-hover)';
                      }}
                      onMouseLeave={(e) => {
                        if (theme !== t.value) e.currentTarget.style.background = 'transparent';
                      }}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </SettingItem>
              {/* 主题预览色块 */}
              <div style={{ padding: '12px 0' }}>
                <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '10px' }}>主题色预览</div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {[
                    { color: '#0A0E17', label: '深空黑', border: true },
                    { color: '#0066FF', label: '电光蓝' },
                    { color: '#E0E6ED', label: '银灰' },
                    { color: '#00FF9D', label: '霓虹绿' },
                    { color: '#FFB800', label: '琥珀黄' },
                    { color: '#FF4444', label: '警告红' },
                    { color: '#9944FF', label: '星际紫' },
                  ].map((item) => (
                    <div
                      key={item.label}
                      title={item.label}
                      style={{
                        width: '26px',
                        height: '26px',
                        borderRadius: 'var(--radius-sm)',
                        background: item.color,
                        border: item.border ? '1px solid rgba(255,255,255,0.15)' : `1px solid rgba(255,255,255,0.08)`,
                        cursor: 'pointer',
                        transition: 'transform var(--transition-fast), box-shadow var(--transition-fast)',
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.transform = 'scale(1.15)';
                        e.currentTarget.style.boxShadow = `0 0 10px ${item.color}44`;
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.transform = 'scale(1)';
                        e.currentTarget.style.boxShadow = 'none';
                      }}
                    />
                  ))}
                </div>
              </div>
            </SettingSection>

            <SettingSection title="背景与透明度" icon={Image} iconColor="#9944FF">
              <div style={{ padding: '14px 0', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div
                  style={{
                    height: '128px',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-subtle)',
                    background: appearance.backgroundImage
                      ? `linear-gradient(rgba(0,0,0,${1 - (appearance.backgroundImageOpacity ?? 0.18)}), rgba(0,0,0,${1 - (appearance.backgroundImageOpacity ?? 0.18)})), url(${appearance.backgroundImage}) center / cover`
                      : `linear-gradient(135deg, ${(appearance.themeColor || '#0066FF')}55, rgba(0,255,157,0.16))`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    overflow: 'hidden',
                  }}
                >
                  <span style={{ color: 'var(--text-secondary)', fontSize: '12px' }}>
                    {appearance.backgroundImage ? '当前背景图预览' : '未设置背景图'}
                  </span>
                </div>

                <SettingItem
                  icon={Image}
                  title="背景图"
                  description="粘贴图片地址，或上传本地图片作为界面背景"
                  divider={false}
                  style={{ alignItems: 'flex-start' }}
                >
                  <div style={{ width: '330px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <input
                      value={appearance.backgroundImage || ''}
                      onChange={(e) => updateAppearance({ backgroundImage: e.target.value })}
                      placeholder="https://... 或 data:image/..."
                      style={appearanceInputStyle}
                    />
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <label style={appearanceButtonStyle}>
                        上传图片
                        <input
                          type="file"
                          accept="image/*"
                          style={{ display: 'none' }}
                          onChange={(e) => {
                            readImageFile(e.target.files[0], (value) => updateAppearance({ backgroundImage: value }));
                            e.target.value = '';
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => updateAppearance({ backgroundImage: '' })}
                        style={appearanceButtonStyle}
                      >
                        清除
                      </button>
                    </div>
                  </div>
                </SettingItem>

                <AppearanceSlider
                  label="背景图透明度"
                  value={appearance.backgroundImageOpacity ?? 0.18}
                  onChange={(value) => updateAppearance({ backgroundImageOpacity: value })}
                />

                <SettingItem
                  icon={Palette}
                  title="主题颜色"
                  description="控制强调色、按钮边框和背景叠加色"
                  divider={false}
                >
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <input
                      type="color"
                      value={appearance.themeColor || '#0066FF'}
                      onChange={(e) => updateAppearance({ themeColor: e.target.value })}
                      style={{
                        width: '38px',
                        height: '30px',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: 'var(--radius-sm)',
                        background: 'transparent',
                        cursor: 'pointer',
                      }}
                    />
                    <input
                      value={appearance.themeColor || '#0066FF'}
                      onChange={(e) => updateAppearance({ themeColor: e.target.value })}
                      style={{ ...appearanceInputStyle, width: '110px' }}
                    />
                  </div>
                </SettingItem>

                <AppearanceSlider
                  label="主题颜色透明度"
                  value={appearance.themeColorOpacity ?? 0.16}
                  onChange={(value) => updateAppearance({ themeColorOpacity: value })}
                />
              </div>
            </SettingSection>

            <SettingSection title="对话头像" icon={UserRound} iconColor="#00FF9D">
              <div style={{ padding: '14px 0', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <AvatarSetting
                  title="用户头像"
                  icon={UserRound}
                  value={appearance.userAvatar || ''}
                  onChange={(value) => updateAppearance({ userAvatar: value })}
                  readImageFile={readImageFile}
                />
                <AvatarSetting
                  title="模型头像"
                  icon={Bot}
                  value={appearance.assistantAvatar || ''}
                  onChange={(value) => updateAppearance({ assistantAvatar: value })}
                  readImageFile={readImageFile}
                />
              </div>
            </SettingSection>

            <SettingSection title="语言" icon={Globe} iconColor="#00FF9D">
              <SettingItem
                icon={Globe}
                title="界面语言"
                description="选择应用的显示语言"
              >
                <TechBadge variant="green">中文</TechBadge>
              </SettingItem>
            </SettingSection>

            <SettingSection title="通知" icon={Bell} iconColor="#FFB800">
              <BooleanSetting
                title="提示音"
                description="在消息发送完成时播放提示音"
                icon={Volume2}
                value={notifications.soundEnabled}
                onChange={(v) => updateNotifications({ soundEnabled: v })}
              />
              <BooleanSetting
                title="桌面通知"
                description="在后台收到回复时发送系统通知"
                icon={MonitorUp}
                value={notifications.desktopEnabled}
                onChange={(v) => updateNotifications({ desktopEnabled: v })}
              />
              <BooleanSetting
                title="流式完成通知"
                description="流式输出完成时显示完成提示"
                icon={Bell}
                value={notifications.streamComplete}
                onChange={(v) => updateNotifications({ streamComplete: v })}
              />
            </SettingSection>
          </div>
        );

      // ===== 快捷键 =====
      case 'shortcuts':
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            <SettingSection title="键盘快捷键" icon={Keyboard} iconColor="var(--accent-primary)">
              <div style={{ padding: '14px 0', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {[
                  { label: '切换侧栏', key: shortcuts.toggleSidebar, action: 'toggleSidebar' },
                  { label: '切换预览', key: shortcuts.togglePreview, action: 'togglePreview' },
                  { label: '新建对话', key: shortcuts.newChat, action: 'newChat' },
                  { label: '打开设置', key: shortcuts.openSettings, action: 'openSettings' },
                  { label: '聚焦输入框', key: shortcuts.focusInput, action: 'focusInput' },
                  { label: '切换主题', key: shortcuts.toggleTheme, action: 'toggleTheme' },
                ].map((item) => (
                  <div
                    key={item.action}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-sm)',
                      background: 'rgba(255,255,255,0.02)',
                      transition: 'background var(--transition-fast)',
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--bg-hover)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.02)'; }}
                  >
                    <span style={{ fontSize: '12px', color: 'var(--text-primary)' }}>{item.label}</span>
                    <kbd
                      style={{
                        padding: '4px 10px',
                        borderRadius: 'var(--radius-sm)',
                        background: 'rgba(0, 102, 255, 0.08)',
                        border: '1px solid rgba(0, 102, 255, 0.2)',
                        color: '#0066FF',
                        fontSize: '11px',
                        fontFamily: '"Geist Mono", monospace',
                        fontWeight: 500,
                        letterSpacing: '0.5px',
                      }}
                    >
                      {item.key}
                    </kbd>
                  </div>
                ))}
              </div>
            </SettingSection>
          </div>
        );

      // ===== 高级 =====
      case 'advanced':
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            <SettingSection title="模型行为" icon={Brain} iconColor="var(--accent-primary)">
              <BooleanSetting
                title="流式输出"
                description="实时显示模型生成的内容，而非等待完成后显示"
                icon={Zap}
                value={advancedSettings.streamMode}
                onChange={(v) => updateAdvancedSettings({ streamMode: v })}
              />
              <BooleanSetting
                title="显示思考过程"
                description="显示模型的推理/思考过程（如果模型支持）"
                icon={Brain}
                value={advancedSettings.showThinking}
                onChange={(v) => updateAdvancedSettings({ showThinking: v })}
              />
              <BooleanSetting
                title="错误自动重试"
                description="请求失败时自动重试最多3次"
                icon={RefreshCw}
                value={advancedSettings.retryOnError}
                onChange={(v) => updateAdvancedSettings({ retryOnError: v })}
              />
              <SettingItem
                icon={MessageSquare}
                title="上下文消息数"
                description="发送给模型的历史消息数量"
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <button
                    onClick={() => updateAdvancedSettings({ maxContextMessages: Math.max(2, advancedSettings.maxContextMessages - 2) })}
                    style={{
                      width: '28px',
                      height: '28px',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--border-subtle)',
                      background: 'transparent',
                      color: 'var(--text-secondary)',
                      cursor: 'pointer',
                      fontSize: '14px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transition: 'all var(--transition-fast)',
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'rgba(0,102,255,0.3)'; e.currentTarget.style.color = '#0066FF'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border-subtle)'; e.currentTarget.style.color = 'var(--text-secondary)'; }}
                  >
                    -
                  </button>
                  <span style={{
                    fontSize: '12px',
                    color: '#0066FF',
                    fontWeight: 600,
                    fontFamily: '"Geist Mono", monospace',
                    minWidth: '24px',
                    textAlign: 'center',
                  }}>
                    {advancedSettings.maxContextMessages}
                  </span>
                  <button
                    onClick={() => updateAdvancedSettings({ maxContextMessages: Math.min(50, advancedSettings.maxContextMessages + 2) })}
                    style={{
                      width: '28px',
                      height: '28px',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--border-subtle)',
                      background: 'transparent',
                      color: 'var(--text-secondary)',
                      cursor: 'pointer',
                      fontSize: '14px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transition: 'all var(--transition-fast)',
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'rgba(0,102,255,0.3)'; e.currentTarget.style.color = '#0066FF'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border-subtle)'; e.currentTarget.style.color = 'var(--text-secondary)'; }}
                  >
                    +
                  </button>
                </div>
              </SettingItem>
            </SettingSection>

            <SettingSection title="系统提示词" icon={Sparkles} iconColor="#00FF9D">
              <div style={{ padding: '14px 0' }}>
                <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '10px', lineHeight: '1.6' }}>
                  自定义系统提示词将追加到每次对话的系统指令中
                </p>
                <textarea
                  value={advancedSettings.systemPrompt}
                  onChange={(e) => updateAdvancedSettings({ systemPrompt: e.target.value })}
                  placeholder="输入自定义系统提示词..."
                  style={{
                    width: '100%',
                    minHeight: '110px',
                    padding: '12px 14px',
                    background: 'rgba(0,0,0,0.2)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-md)',
                    color: 'var(--text-primary)',
                    fontSize: '12px',
                    fontFamily: '"Geist Mono", monospace',
                    resize: 'vertical',
                    outline: 'none',
                    transition: 'all var(--transition-fast)',
                    lineHeight: '1.6',
                    boxSizing: 'border-box',
                  }}
                  onFocus={(e) => {
                    e.target.style.borderColor = 'var(--accent-primary)';
                    e.target.style.boxShadow = '0 0 12px rgba(0, 102, 255, 0.15)';
                  }}
                  onBlur={(e) => {
                    e.target.style.borderColor = 'var(--border-subtle)';
                    e.target.style.boxShadow = 'none';
                  }}
                />
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '6px' }}>
                  <span style={{ fontSize: '10px', color: 'var(--text-muted)', fontFamily: '"Geist Mono", monospace' }}>
                    {advancedSettings.systemPrompt.length} 字符
                  </span>
                </div>
              </div>
            </SettingSection>

            <SettingSection title="重置设置" icon={RotateCcw} iconColor="#FF4444">
              <div style={{ padding: '14px 0' }}>
                <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '12px', lineHeight: '1.6' }}>
                  将所有设置恢复为默认值，包括主题、快捷键和高级设置
                </p>
                {!showResetConfirm ? (
                  <NeonButton
                    variant="danger"
                    icon={RotateCcw}
                    onClick={() => setShowResetConfirm(true)}
                  >
                    重置所有设置
                  </NeonButton>
                ) : (
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <span style={{ fontSize: '12px', color: '#FF4444' }}>确认重置？</span>
                    <NeonButton
                      variant="danger"
                      icon={RotateCcw}
                      onClick={() => {
                        resetAllSettings();
                        setShowResetConfirm(false);
                      }}
                    >
                      确认重置
                    </NeonButton>
                    <NeonButton
                      variant="secondary"
                      onClick={() => setShowResetConfirm(false)}
                    >
                      取消
                    </NeonButton>
                  </div>
                )}
              </div>
            </SettingSection>
          </div>
        );

      // ===== 关于 =====
      case 'about':
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            {/* 应用信息 */}
            <div
              style={{
                textAlign: 'center',
                padding: '36px 24px',
                background: 'rgba(255,255,255,0.02)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-lg)',
                backdropFilter: 'blur(8px)',
                transition: 'border-color var(--transition-fast)',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border-subtle)'; }}
            >
              <div
                style={{
                  fontSize: '32px',
                  fontWeight: 700,
                  background: 'linear-gradient(135deg, #0066FF, #00FF9D)',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                  marginBottom: '8px',
                  letterSpacing: '-1px',
                }}
              >
                T CODE
              </div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '4px' }}>
                Universal AI Agent
              </div>
              <TechBadge variant="blue">v1.0.0</TechBadge>
            </div>

            <SettingSection title="应用信息" icon={Info} iconColor="var(--accent-primary)">
              <div style={{ padding: '14px 0', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {[
                  { label: '版本', value: '1.0.0' },
                  { label: '构建', value: 'Production' },
                  { label: '框架', value: 'React 19 + Vite' },
                  { label: '样式', value: 'Tailwind CSS v4' },
                  { label: '状态管理', value: 'Zustand' },
                  { label: '动画', value: 'Framer Motion' },
                ].map((item) => (
                  <div
                    key={item.label}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-sm)',
                      background: 'rgba(255,255,255,0.02)',
                      transition: 'background var(--transition-fast)',
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--bg-hover)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.02)'; }}
                  >
                    <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{item.label}</span>
                    <span style={{ fontSize: '12px', color: 'var(--text-primary)', fontWeight: 500, fontFamily: '"Geist Mono", monospace' }}>
                      {item.value}
                    </span>
                  </div>
                ))}
              </div>
            </SettingSection>

            <SettingSection title="支持的模型提供商" icon={Shield} iconColor="#00FF9D">
              <div style={{ padding: '14px 0', display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {Object.values(PROVIDERS).map((p) => (
                  <TechBadge key={p.id} variant={p.id === activeProvider ? 'blue' : 'green'}>
                    {p.name}
                  </TechBadge>
                ))}
              </div>
            </SettingSection>

            {/* 链接 */}
            <SettingSection title="资源链接" icon={Globe} iconColor="#FFB800">
              <div style={{ padding: '14px 0', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {[
                  { label: '项目主页', url: '#' },
                  { label: '使用文档', url: '#' },
                  { label: '更新日志', url: '#' },
                  { label: '反馈问题', url: '#' },
                ].map((item) => (
                  <a
                    key={item.label}
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-sm)',
                      background: 'rgba(255,255,255,0.02)',
                      textDecoration: 'none',
                      color: 'var(--text-primary)',
                      fontSize: '12px',
                      transition: 'all var(--transition-fast)',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.background = 'var(--bg-hover)';
                      e.currentTarget.style.color = '#0066FF';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.background = 'rgba(255,255,255,0.02)';
                      e.currentTarget.style.color = 'var(--text-primary)';
                    }}
                  >
                    {item.label}
                    <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>&rarr;</span>
                  </a>
                ))}
              </div>
            </SettingSection>

            {/* 版权 */}
            <div style={{ textAlign: 'center', padding: '20px' }}>
              <p style={{ fontSize: '11px', color: 'var(--text-muted)', lineHeight: '1.8' }}>
                T Code - Universal AI Agent
                <br />
                Built with React, Vite & Zustand
              </p>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  // ========= 整体返回结构 =========
  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      {/* ========== 头部 ========== */}
      <div style={{
        padding: '16px 24px',
        borderBottom: '1px solid var(--border-subtle)',
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        flexShrink: 0,
        background: 'rgba(10, 14, 23, 0.6)',
        backdropFilter: 'blur(12px)',
      }}>
        <button
          onClick={openChat}
          style={{
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid var(--border-subtle)',
            color: 'var(--text-muted)',
            cursor: 'pointer',
            padding: '6px',
            borderRadius: 'var(--radius-sm)',
            display: 'flex',
            alignItems: 'center',
            transition: 'all var(--transition-fast)',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.borderColor = 'var(--accent-primary)';
            e.currentTarget.style.color = 'var(--accent-primary)';
            e.currentTarget.style.background = 'rgba(0,102,255,0.1)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.borderColor = 'var(--border-subtle)';
            e.currentTarget.style.color = 'var(--text-muted)';
            e.currentTarget.style.background = 'rgba(255,255,255,0.04)';
          }}
          title="返回聊天"
        >
          <ChevronLeft size={16} />
        </button>

        <Settings size={16} color="var(--accent-primary)" />
        <div style={{
          fontSize: '16px',
          fontWeight: 600,
          color: 'var(--text-primary)',
          letterSpacing: '0.3px',
        }}>
          设置
        </div>

        <div style={{ flex: 1 }} />

        <div style={{
          padding: '3px 10px',
          borderRadius: 'var(--radius-sm)',
          background: 'rgba(0, 102, 255, 0.1)',
          border: '1px solid rgba(0, 102, 255, 0.2)',
          color: '#0066FF',
          fontSize: '10px',
          fontWeight: 500,
          fontFamily: '"Geist Mono", monospace',
          letterSpacing: '0.5px',
        }}>
          v1.0.0
        </div>
      </div>

      {/* ========== 标签导航 ========== */}
      <div style={{
        display: 'flex',
        borderBottom: '1px solid var(--border-subtle)',
        padding: '0 16px',
        gap: '0',
        overflowX: 'auto',
        flexShrink: 0,
        scrollbarWidth: 'none',
        background: 'rgba(10, 14, 23, 0.4)',
      }}
        className="no-scrollbar"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '12px 16px',
                background: 'none',
                border: 'none',
                borderBottom: isActive ? '2px solid var(--accent-primary)' : '2px solid transparent',
                color: isActive ? 'var(--accent-primary)' : 'var(--text-muted)',
                cursor: 'pointer',
                fontSize: '12px',
                fontFamily: 'inherit',
                fontWeight: isActive ? 600 : 400,
                transition: 'all var(--transition-fast)',
                whiteSpace: 'nowrap',
                flexShrink: 0,
                letterSpacing: '0.3px',
                position: 'relative',
              }}
              onMouseEnter={(e) => {
                if (!isActive) {
                  e.currentTarget.style.color = 'var(--text-secondary)';
                  e.currentTarget.style.background = 'rgba(255,255,255,0.02)';
                }
              }}
              onMouseLeave={(e) => {
                if (!isActive) {
                  e.currentTarget.style.color = 'var(--text-muted)';
                  e.currentTarget.style.background = 'none';
                }
              }}
            >
              <Icon size={14} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* ========== 标签内容区 - 居中放置 ========== */}
      <div
        style={{
          flex: 1,
          overflow: 'auto',
        }}
        className="settings-content"
      >
        <div style={{
          padding: '32px 24px',
          maxWidth: '720px',
          margin: '0 auto',  /* 水平居中 */
          width: '100%',
          boxSizing: 'border-box',
        }}>
          {tabContent()}
        </div>
      </div>
    </div>
  );
}

// 用于对话统计的简单图标占位
function BarChart(props) {
  return (
    <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <line x1="12" y1="20" x2="12" y2="10" />
      <line x1="18" y1="20" x2="18" y2="4" />
      <line x1="6" y1="20" x2="6" y2="16" />
    </svg>
  );
}

function AppearanceSlider({ label, value, onChange }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
      <span style={{ width: '112px', color: 'var(--text-secondary)', fontSize: '12px' }}>{label}</span>
      <input
        type="range"
        min="0"
        max="1"
        step="0.01"
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ flex: 1, height: '4px', appearance: 'none', borderRadius: '999px', background: 'rgba(255,255,255,0.1)' }}
      />
      <span style={{ width: '42px', textAlign: 'right', color: 'var(--accent-primary)', fontSize: '11px', fontFamily: '"Geist Mono", monospace' }}>
        {Math.round(value * 100)}%
      </span>
    </div>
  );
}

function AvatarSetting({ title, icon: Icon, value, onChange, readImageFile }) {
  return (
    <div
      style={{
        padding: '12px',
        borderRadius: 'var(--radius-md)',
        border: '1px solid var(--border-subtle)',
        background: 'rgba(255,255,255,0.02)',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        minWidth: 0,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <div
          style={{
            width: '38px',
            height: '38px',
            borderRadius: 'var(--radius-md)',
            border: '1px solid rgba(0, 255, 157, 0.2)',
            background: 'rgba(0, 255, 157, 0.08)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            flexShrink: 0,
          }}
        >
          {value ? (
            <img src={value} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          ) : (
            <Icon size={16} color="#00FF9D" />
          )}
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ color: 'var(--text-primary)', fontSize: '12px', fontWeight: 700 }}>{title}</div>
          <div style={{ color: 'var(--text-muted)', fontSize: '10px' }}>支持 URL 或本地上传</div>
        </div>
      </div>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="https://... 或 data:image/..."
        style={appearanceInputStyle}
      />
      <div style={{ display: 'flex', gap: '6px' }}>
        <label style={appearanceButtonStyle}>
          上传
          <input
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={(e) => {
              readImageFile(e.target.files[0], onChange);
              e.target.value = '';
            }}
          />
        </label>
        <button type="button" onClick={() => onChange('')} style={appearanceButtonStyle}>
          清除
        </button>
      </div>
    </div>
  );
}

// ===== Vision 视觉识别辅助组件 =====

const visionInputStyle = {
  width: '100%',
  boxSizing: 'border-box',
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
  ...visionInputStyle,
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

function FieldRow({ label, icon: Icon, children }) {
  return (
    <div className="vision-field-row" style={{ marginBottom: '14px' }}>
      <label style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '7px' }}>
        <Icon size={12} color="var(--text-muted)" />
        <span style={{ color: 'var(--text-secondary)', fontSize: '11px', fontWeight: 700 }}>{label}</span>
      </label>
      {children}
    </div>
  );
}

function TipRow({ title, desc }) {
  return (
    <div
      style={{
        padding: '10px 12px',
        borderRadius: 'var(--radius-sm)',
        background: 'rgba(255,255,255,0.02)',
        transition: 'background var(--transition-fast)',
      }}
      onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--bg-hover)'; }}
      onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.02)'; }}
    >
      <div style={{ fontSize: '12px', color: 'var(--text-primary)', fontWeight: 600 }}>{title}</div>
      <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '3px', lineHeight: '1.5' }}>{desc}</div>
    </div>
  );
}
