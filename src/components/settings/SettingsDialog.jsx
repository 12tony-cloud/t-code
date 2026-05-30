import { useState } from 'react';
import { X, Sliders, Download, FileText } from 'lucide-react';
import { useModelStore } from '../../stores/modelStore';
import { useChatStore } from '../../stores/chatStore';
import { useUIStore } from '../../stores/uiStore';
import NeonButton from '../common/NeonButton';
import TechBadge from '../common/TechBadge';

export default function SettingsDialog() {
  const {
    capabilityLevel,
    setCapabilityLevel,
    mode,
    setMode,
    activeProvider,
    activeModel,
  } = useModelStore();
  const { setSettingsOpen } = useUIStore();
  const { exportConversation, activeConversationId } = useChatStore();
  const [exportFormat, setExportFormat] = useState('markdown');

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
    setExportFormat('markdown');
  };

  const handleCopyExport = () => {
    if (!activeConversationId) return;
    const content = exportConversation(activeConversationId, exportFormat);
    navigator.clipboard.writeText(content);
    setExportFormat('markdown');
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
        background: 'rgba(0, 0, 0, 0.7)',
        backdropFilter: 'blur(8px)',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) setSettingsOpen(false);
      }}
    >
      <div
        className="glass-card"
        style={{
          width: '520px',
          maxHeight: '85vh',
          overflow: 'auto',
          padding: '24px',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '24px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Sliders size={20} color="#0066FF" />
            <span style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)' }}>
              Settings
            </span>
          </div>
          <button
            onClick={() => setSettingsOpen(false)}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              padding: '4px',
              borderRadius: 'var(--radius-sm)',
              display: 'flex',
              transition: 'all var(--transition-fast)',
            }}
            onMouseEnter={(e) => (e.target.style.color = 'var(--text-primary)')}
            onMouseLeave={(e) => (e.target.style.color = 'var(--text-muted)')}
          >
            <X size={18} />
          </button>
        </div>

        {/* ======= Model Parameters ======= */}
        <div
          style={{
            marginBottom: '24px',
            paddingBottom: '20px',
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          <div
            style={{
              fontSize: '13px',
              fontWeight: 600,
              color: 'var(--text-secondary)',
              marginBottom: '16px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <div
              style={{
                width: '3px',
                height: '14px',
                background: 'var(--accent-primary)',
                borderRadius: '2px',
              }}
            />
            模型参数
          </div>

          {/* 能力等级 */}
          <div style={{ marginBottom: '16px' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '8px',
              }}
            >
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
              ].map((opt) => (
                <button
                  key={opt.key}
                  onClick={() => setCapabilityLevel(opt.key)}
                  style={{
                    flex: 1,
                    padding: '10px 6px',
                    borderRadius: 'var(--radius-md)',
                    border: `1px solid ${
                      capabilityLevel === opt.key
                        ? 'rgba(0, 102, 255, 0.5)'
                        : 'var(--border-subtle)'
                    }`,
                    background:
                      capabilityLevel === opt.key
                        ? 'rgba(0, 102, 255, 0.1)'
                        : 'rgba(255,255,255,0.02)',
                    cursor: 'pointer',
                    textAlign: 'center',
                    transition: 'all var(--transition-fast)',
                    fontFamily: 'inherit',
                  }}
                  onMouseEnter={(e) => {
                    if (capabilityLevel !== opt.key) e.currentTarget.style.background = 'var(--bg-hover)';
                  }}
                  onMouseLeave={(e) => {
                    if (capabilityLevel !== opt.key) e.currentTarget.style.background = 'rgba(255,255,255,0.02)';
                  }}
                >
                  <div style={{
                    fontSize: '13px',
                    fontWeight: capabilityLevel === opt.key ? 600 : 500,
                    color: capabilityLevel === opt.key ? '#0066FF' : 'var(--text-primary)',
                  }}>
                    {opt.label}
                  </div>
                  <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '2px' }}>
                    {opt.desc}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* 模式 */}
          <div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '8px',
              }}
            >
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
              ].map((opt) => (
                <button
                  key={opt.key}
                  onClick={() => setMode(opt.key)}
                  style={{
                    flex: 1,
                    padding: '10px 6px',
                    borderRadius: 'var(--radius-md)',
                    border: `1px solid ${
                      mode === opt.key
                        ? 'rgba(0, 255, 157, 0.5)'
                        : 'var(--border-subtle)'
                    }`,
                    background:
                      mode === opt.key
                        ? 'rgba(0, 255, 157, 0.1)'
                        : 'rgba(255,255,255,0.02)',
                    cursor: 'pointer',
                    textAlign: 'center',
                    transition: 'all var(--transition-fast)',
                    fontFamily: 'inherit',
                  }}
                  onMouseEnter={(e) => {
                    if (mode !== opt.key) e.currentTarget.style.background = 'var(--bg-hover)';
                  }}
                  onMouseLeave={(e) => {
                    if (mode !== opt.key) e.currentTarget.style.background = 'rgba(255,255,255,0.02)';
                  }}
                >
                  <div style={{
                    fontSize: '12px',
                    fontWeight: mode === opt.key ? 600 : 500,
                    color: mode === opt.key ? '#00FF9D' : 'var(--text-primary)',
                  }}>
                    {opt.label}
                  </div>
                  <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '2px' }}>
                    {opt.desc}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* ======= Current Model ======= */}
        <div
          style={{
            marginBottom: '24px',
            paddingBottom: '20px',
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          <div
            style={{
              fontSize: '13px',
              fontWeight: 600,
              color: 'var(--text-secondary)',
              marginBottom: '12px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <div
              style={{
                width: '3px',
                height: '14px',
                background: '#00FF9D',
                borderRadius: '2px',
              }}
            />
            Active Model
          </div>
          <div
            style={{
              padding: '10px 14px',
              background: 'rgba(0, 255, 157, 0.05)',
              border: '1px solid rgba(0, 255, 157, 0.15)',
              borderRadius: 'var(--radius-md)',
              fontSize: '12px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
              <span style={{ color: 'var(--text-muted)' }}>Provider</span>
              <span style={{ color: '#00FF9D', fontWeight: 500 }}>{activeProvider}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>Model</span>
              <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{activeModel}</span>
            </div>
          </div>
        </div>

        {/* ======= Export ======= */}
        <div
          style={{
            marginBottom: '24px',
            paddingBottom: '20px',
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          <div
            style={{
              fontSize: '13px',
              fontWeight: 600,
              color: 'var(--text-secondary)',
              marginBottom: '12px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <div
              style={{
                width: '3px',
                height: '14px',
                background: '#FFB800',
                borderRadius: '2px',
              }}
            />
            Export Conversation
          </div>

          <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
            <button
              onClick={() => setExportFormat('markdown')}
              style={{
                flex: 1,
                padding: '8px',
                borderRadius: 'var(--radius-md)',
                border: `1px solid ${exportFormat === 'markdown' ? 'rgba(0, 102, 255, 0.5)' : 'var(--border-subtle)'}`,
                background:
                  exportFormat === 'markdown'
                    ? 'rgba(0, 102, 255, 0.1)'
                    : 'rgba(255,255,255,0.02)',
                color:
                  exportFormat === 'markdown' ? '#0066FF' : 'var(--text-secondary)',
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
                background:
                  exportFormat === 'json'
                    ? 'rgba(0, 102, 255, 0.1)'
                    : 'rgba(255,255,255,0.02)',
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
            >
              <FileText size={14} />
              JSON
            </button>
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <NeonButton variant="primary" size="sm" icon={Download} onClick={handleExport}>
              Download
            </NeonButton>
            <NeonButton variant="secondary" size="sm" onClick={handleCopyExport}>
              Copy to Clipboard
            </NeonButton>
          </div>
        </div>

        {/* ======= Actions ======= */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
          <NeonButton variant="primary" onClick={() => setSettingsOpen(false)}>
            Done
          </NeonButton>
        </div>
      </div>
    </div>
  );
}
