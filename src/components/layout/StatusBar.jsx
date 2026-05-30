import {
  MessageSquare,
  Settings,
  Eye,
  Sidebar as SidebarIcon,
} from 'lucide-react';
import { useUIStore } from '../../stores/uiStore';
import { usePreviewStore } from '../../stores/previewStore';
import { useModelStore } from '../../stores/modelStore';

export default function StatusBar() {
  const { toggleSidebar, sidebarOpen, viewMode, setViewMode, theme } = useUIStore();
  const { previewOpen, togglePreview } = usePreviewStore();
  const { activeModel, apiKeys, activeProvider } = useModelStore();
  const hasKey = !!apiKeys[activeProvider];

  return (
    <div
      className="glass-strong"
      style={{
        height: 'var(--statusbar-height)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 12px',
        fontSize: '11px',
        fontFamily: '"Geist Mono", monospace',
        color: 'var(--text-secondary)',
        borderTop: '1px solid var(--border-subtle)',
        flexShrink: 0,
        zIndex: 100,
      }}
    >
      {/* ===== 左侧 ===== */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        {/* 侧边栏开关 */}
        <span
          onClick={toggleSidebar}
          style={{
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            color: sidebarOpen ? 'var(--accent-primary)' : 'var(--text-muted)',
            fontSize: '11px',
            transition: 'color var(--transition-fast)',
          }}
          title={sidebarOpen ? '隐藏侧栏' : '显示侧栏'}
          onMouseEnter={(e) => { if (!sidebarOpen) e.currentTarget.style.color = 'var(--text-secondary)'; }}
          onMouseLeave={(e) => { if (!sidebarOpen) e.currentTarget.style.color = 'var(--text-muted)'; }}
        >
          <SidebarIcon size={11} />
        </span>

        {/* 分隔 */}
        <span style={{ color: 'var(--border-subtle)', margin: '0 2px' }}>│</span>

        {/* 聊天 / 设置 视图切换 */}
        <span
          onClick={() => setViewMode('chat')}
          style={{
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            color: viewMode === 'chat' ? 'var(--accent-primary)' : 'var(--text-muted)',
            fontWeight: viewMode === 'chat' ? 500 : 400,
            transition: 'all var(--transition-fast)',
          }}
          title="聊天"
          onMouseEnter={(e) => { if (viewMode !== 'chat') e.currentTarget.style.color = 'var(--text-secondary)'; }}
          onMouseLeave={(e) => { if (viewMode !== 'chat') e.currentTarget.style.color = 'var(--text-muted)'; }}
        >
          <MessageSquare size={11} />
          <span style={{ fontSize: '11px', letterSpacing: '1px', fontWeight: 600 }}>T CODE</span>
        </span>

        <span
          onClick={() => setViewMode('settings')}
          style={{
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            padding: '2px 6px',
            borderRadius: 'var(--radius-sm)',
            color: viewMode === 'settings' ? 'var(--accent-primary)' : 'var(--text-muted)',
            fontWeight: viewMode === 'settings' ? 500 : 400,
            background: viewMode === 'settings' ? 'rgba(0,102,255,0.08)' : 'transparent',
            border: `1px solid ${viewMode === 'settings' ? 'rgba(0,102,255,0.18)' : 'transparent'}`,
            transition: 'all var(--transition-fast)',
          }}
          title="设置"
          onMouseEnter={(e) => {
            if (viewMode !== 'settings') {
              e.currentTarget.style.color = 'var(--text-secondary)';
              e.currentTarget.style.background = 'rgba(255,255,255,0.04)';
            }
          }}
          onMouseLeave={(e) => {
            if (viewMode !== 'settings') {
              e.currentTarget.style.color = 'var(--text-muted)';
              e.currentTarget.style.background = 'transparent';
            }
          }}
        >
          <Settings size={11} />
          <span>设置</span>
        </span>

        {/* 分隔 */}
        <span style={{ color: 'var(--border-subtle)', margin: '0 2px' }}>│</span>

        {/* 模型状态灯 */}
        <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
          <span style={{
            width: '5px',
            height: '5px',
            borderRadius: '50%',
            background: hasKey ? '#00FF9D' : '#FFB800',
            boxShadow: hasKey ? '0 0 4px rgba(0, 255, 157, 0.6)' : '0 0 4px rgba(255, 184, 0, 0.4)',
          }} />
          <span style={{ color: hasKey ? 'var(--text-secondary)' : 'var(--text-muted)', fontSize: '10px' }}>
            {activeModel}
          </span>
        </span>
      </div>

      {/* ===== 右侧 ===== */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        {/* 主题 */}
        <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
          {theme === 'cyberpunk' ? '赛博朋克' : theme === 'dark' ? '深色' : '浅色'}
        </span>

        <span style={{ color: 'var(--border-subtle)', margin: '0 2px' }}>│</span>

        {/* 连接状态 */}
        <span style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '10px', color: 'var(--text-muted)' }}>
          <span style={{
            width: '5px',
            height: '5px',
            borderRadius: '50%',
            background: '#00FF9D',
            boxShadow: '0 0 5px rgba(0, 255, 157, 0.5)',
          }} />
          已连接
        </span>

        <span style={{ color: 'var(--border-subtle)', margin: '0 2px' }}>│</span>

        {/* v1.0.0 */}
        <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>v1.0.0</span>

        <span style={{ color: 'var(--border-subtle)', margin: '0 2px' }}>│</span>

        {/* 预览面板开关 */}
        <span
          onClick={togglePreview}
          style={{
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            color: previewOpen ? 'var(--accent-primary)' : 'var(--text-muted)',
            transition: 'color var(--transition-fast)',
          }}
          title={previewOpen ? '隐藏预览' : '显示预览'}
          onMouseEnter={(e) => { if (!previewOpen) e.currentTarget.style.color = 'var(--text-secondary)'; }}
          onMouseLeave={(e) => { if (!previewOpen) e.currentTarget.style.color = 'var(--text-muted)'; }}
        >
          <Eye size={11} />
        </span>
      </div>
    </div>
  );
}
