import { useMemo, useState } from 'react';
import {
  Check,
  ExternalLink,
  GitBranch,
  Globe,
  Link2,
  Mail,
  MonitorUp,
  NotepadText,
  Plus,
  Search,
  Settings,
  Video,
} from 'lucide-react';
import { useConnectorStore } from '../../stores/connectorStore';

const connectorIcons = {
  'qq-mail': Mail,
  'tencent-meeting': Video,
  github: GitBranch,
  notion: NotepadText,
  'tencent-docs': NotepadText,
  'kingsoft-docs': NotepadText,
};

const iconColors = ['#66A3FF', '#00FF9D', '#FFB800', '#B47CFF', '#FF7A7A'];

export default function ConnectorMenu({ onClose }) {
  const {
    connectorState,
    getAllConnectors,
    connectConnector,
    disconnectConnector,
    addCustomConnector,
  } = useConnectorStore();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [showCustom, setShowCustom] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customUrl, setCustomUrl] = useState('');
  const [customType, setCustomType] = useState('web');

  const connectors = getAllConnectors();
  const filteredConnectors = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return connectors;
    return connectors.filter((connector) =>
      `${connector.name} ${connector.category} ${connector.url || ''}`.toLowerCase().includes(q)
    );
  }, [connectors, query]);

  const openConnector = async (connector) => {
    setStatus(`正在打开 ${connector.name}...`);
    try {
      const response = await fetch('/api/connectors/open', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ connector }),
      });
      const result = await response.json();
      if (!result.success) throw new Error(result.error || '打开失败');
      connectConnector(connector.id, { lastAction: 'open' });
      setStatus(`已连接 ${connector.name}`);
    } catch (err) {
      setStatus(`连接失败：${err.message}`);
    }
  };

  const handleAddCustom = () => {
    if (!customName.trim() || !customUrl.trim()) {
      setStatus(customType === 'web' ? '请填写连接器名称和网页地址。' : '请填写连接器名称和应用绝对路径。');
      return;
    }
    addCustomConnector({
      name: customName.trim(),
      type: customType,
      url: customType === 'web' ? customUrl.trim() : '',
      appPath: customType === 'app' ? customUrl.trim() : '',
      category: customType === 'web' ? '自定义网页' : '本地应用',
    });
    setCustomName('');
    setCustomUrl('');
    setShowCustom(false);
    setStatus('已添加自定义连接器');
  };

  return (
    <div
      style={{
        position: 'absolute',
        bottom: '100%',
        left: 0,
        marginBottom: '7px',
        width: '342px',
        maxHeight: '470px',
        background: 'rgba(12, 16, 28, 0.98)',
        backdropFilter: 'blur(22px)',
        border: '1px solid var(--border-default)',
        borderRadius: '14px',
        boxShadow: '0 18px 56px rgba(0, 0, 0, 0.55)',
        zIndex: 1000,
        overflow: 'hidden',
      }}
    >
      <div style={{ padding: '12px 12px 10px', borderBottom: '1px solid var(--border-subtle)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
          <Link2 size={15} color="#00FF9D" />
          <span style={{ color: 'var(--text-primary)', fontWeight: 700, fontSize: '13px' }}>软件连接</span>
          <span style={{ color: 'var(--text-muted)', fontSize: '10px' }}>
            {Object.values(connectorState).filter((item) => item.connected).length} 已连接
          </span>
        </div>
        <div style={{ position: 'relative' }}>
          <Search size={12} color="var(--text-muted)" style={{ position: 'absolute', left: '10px', top: '9px' }} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索网页或软件"
            style={{
              width: '100%',
              padding: '8px 10px 8px 30px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-subtle)',
              background: 'rgba(0,0,0,0.22)',
              color: 'var(--text-primary)',
              fontSize: '12px',
              outline: 'none',
            }}
          />
        </div>
      </div>

      <div className="settings-content" style={{ maxHeight: '300px', overflow: 'auto', padding: '8px' }}>
        {filteredConnectors.map((connector, index) => {
          const Icon = connectorIcons[connector.id] || (connector.type === 'app' ? MonitorUp : Globe);
          const connected = !!connectorState[connector.id]?.connected;
          const color = iconColors[index % iconColors.length];
          return (
            <div
              key={connector.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '9px',
                padding: '8px 9px',
                borderRadius: 'var(--radius-md)',
                background: connected ? 'rgba(0,255,157,0.07)' : 'transparent',
                border: `1px solid ${connected ? 'rgba(0,255,157,0.16)' : 'transparent'}`,
              }}
            >
              <div
                style={{
                  width: '27px',
                  height: '27px',
                  borderRadius: '8px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color,
                  background: `${color}18`,
                  border: `1px solid ${color}30`,
                  flexShrink: 0,
                }}
              >
                <Icon size={14} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ color: 'var(--text-primary)', fontSize: '12px', fontWeight: 600 }}>
                    {connector.name}
                  </span>
                  {connected && <Check size={12} color="#00FF9D" />}
                </div>
                <div
                  style={{
                    color: 'var(--text-muted)',
                    fontSize: '10px',
                    overflow: 'hidden',
                    whiteSpace: 'nowrap',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {connector.category} · {connector.type === 'app' ? connector.appPath : connector.url}
                </div>
              </div>
              <button
                onClick={() => (connected ? disconnectConnector(connector.id) : openConnector(connector))}
                style={{
                  padding: '6px 10px',
                  borderRadius: 'var(--radius-sm)',
                  border: `1px solid ${connected ? 'rgba(255,255,255,0.08)' : 'rgba(0,102,255,0.26)'}`,
                  background: connected ? 'rgba(255,255,255,0.04)' : 'rgba(0,102,255,0.1)',
                  color: connected ? 'var(--text-muted)' : '#66A3FF',
                  cursor: 'pointer',
                  fontSize: '11px',
                  fontFamily: 'inherit',
                  minWidth: '50px',
                }}
              >
                {connected ? '断开' : '连接'}
              </button>
              <button
                onClick={() => openConnector(connector)}
                title="打开"
                style={{
                  width: '27px',
                  height: '27px',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border-subtle)',
                  background: 'rgba(255,255,255,0.03)',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <ExternalLink size={12} />
              </button>
            </div>
          );
        })}
      </div>

      {showCustom && (
        <div style={{ padding: '10px 12px', borderTop: '1px solid var(--border-subtle)' }}>
          <div style={{ display: 'flex', gap: '6px', marginBottom: '8px' }}>
            {[
              ['web', '网页'],
              ['app', '应用'],
            ].map(([type, label]) => (
              <button
                key={type}
                onClick={() => {
                  setCustomType(type);
                  setCustomUrl('');
                }}
                style={{
                  flex: 1,
                  padding: '6px 9px',
                  borderRadius: 'var(--radius-sm)',
                  border: `1px solid ${customType === type ? 'rgba(0,102,255,0.3)' : 'var(--border-subtle)'}`,
                  background: customType === type ? 'rgba(0,102,255,0.12)' : 'rgba(255,255,255,0.03)',
                  color: customType === type ? '#66A3FF' : 'var(--text-secondary)',
                  cursor: 'pointer',
                  fontSize: '11px',
                  fontFamily: 'inherit',
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '0.8fr 1.2fr', gap: '7px' }}>
            <input
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="名称"
              style={smallInputStyle}
            />
            <input
              value={customUrl}
              onChange={(e) => setCustomUrl(e.target.value)}
              placeholder={customType === 'web' ? 'https://...' : 'C:\\Program Files\\...\\app.exe'}
              style={smallInputStyle}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '7px', marginTop: '8px' }}>
            <MiniButton onClick={() => setShowCustom(false)}>取消</MiniButton>
            <MiniButton onClick={handleAddCustom} primary>添加</MiniButton>
          </div>
        </div>
      )}

      <div style={{ padding: '10px 12px', borderTop: '1px solid var(--border-subtle)' }}>
        {status && (
          <div style={{ color: status.includes('失败') ? '#FFB800' : '#00FF9D', fontSize: '10px', marginBottom: '8px' }}>
            {status}
          </div>
        )}
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            onClick={() => setShowCustom(true)}
            style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              padding: '8px 10px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-subtle)',
              background: 'rgba(255,255,255,0.04)',
              color: 'var(--text-secondary)',
              cursor: 'pointer',
              fontSize: '11px',
              fontFamily: 'inherit',
            }}
          >
            <Plus size={13} />
            自定义
          </button>
          <button
            onClick={onClose}
            style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              padding: '8px 10px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid rgba(0,102,255,0.25)',
              background: 'rgba(0,102,255,0.1)',
              color: '#66A3FF',
              cursor: 'pointer',
              fontSize: '11px',
              fontFamily: 'inherit',
            }}
          >
            <Settings size={13} />
            管理连接器
          </button>
        </div>
      </div>
    </div>
  );
}

const smallInputStyle = {
  width: '100%',
  padding: '8px 9px',
  borderRadius: 'var(--radius-sm)',
  border: '1px solid var(--border-subtle)',
  background: 'rgba(0,0,0,0.22)',
  color: 'var(--text-primary)',
  fontSize: '11px',
  outline: 'none',
  fontFamily: 'inherit',
};

function MiniButton({ children, onClick, primary = false }) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: '6px 10px',
        borderRadius: 'var(--radius-sm)',
        border: `1px solid ${primary ? 'rgba(0,102,255,0.28)' : 'var(--border-subtle)'}`,
        background: primary ? 'rgba(0,102,255,0.12)' : 'rgba(255,255,255,0.04)',
        color: primary ? '#66A3FF' : 'var(--text-secondary)',
        cursor: 'pointer',
        fontSize: '11px',
        fontFamily: 'inherit',
      }}
    >
      {children}
    </button>
  );
}
