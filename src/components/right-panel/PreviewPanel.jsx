import { useState, useMemo, useCallback, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism';
import {
  Eye,
  Info,
  BarChart3,
  FileText,
  Copy,
  Check,
  X,
  Globe2,
  ArrowLeft,
  ArrowRight,
  RotateCw,
  ExternalLink,
  Navigation,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { usePreviewStore } from '../../stores/previewStore';
import { useChatStore } from '../../stores/chatStore';
import { useModelStore } from '../../stores/modelStore';
import { useReferenceStore } from '../../stores/referenceStore';
import { useUIStore } from '../../stores/uiStore';
import {
  formatTokenCount,
  getConversationTokenStats,
  getMonthTokenStats,
  getProjectTokenStats,
  mergePersistedMonthStats,
} from '../../utils/tokenStats';
import FileTree from './FileTree';
import SelectionActionMenu from '../common/SelectionActionMenu';

const ROLE_META = {
  user: { label: '用户', color: '#0066FF' },
  assistant: { label: '模型', color: '#00FF9D' },
  tool: { label: '工具', color: '#FFB800' },
  system: { label: '系统', color: '#9944FF' },
  other: { label: '其他', color: '#8899AA' },
};

function normalizeBrowserUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) return 'about:blank';
  if (/^(https?:|about:)/i.test(raw)) return raw;
  if (/^[\w.-]+\.[a-z]{2,}/i.test(raw)) return `https://${raw}`;
  return `https://www.bing.com/search?q=${encodeURIComponent(raw)}`;
}

// Convert a URL to a proxy URL through the backend, to bypass X-Frame-Options
function toProxyUrl(url) {
  if (!url || url === 'about:blank') return url;
  return `/api/browser/proxy?url=${encodeURIComponent(url)}`;
}

export default function PreviewPanel() {
  const { previewContent, previewType, previewTitle, clearPreview } = usePreviewStore();
  const addReference = useReferenceStore((s) => s.addReference);
  const [panelTab, setPanelTab] = useState('preview');
  const [infoTab, setInfoTab] = useState('context');
  const [browserUrl, setBrowserUrl] = useState('https://www.bing.com');
  const [browserInput, setBrowserInput] = useState('https://www.bing.com');
  const [browserKey, setBrowserKey] = useState(0);
  const [browserHistory, setBrowserHistory] = useState(['https://www.bing.com']);
  const [browserHistoryIndex, setBrowserHistoryIndex] = useState(0);
  const [browserError, setBrowserError] = useState(null);
  const [selectionMenu, setSelectionMenu] = useState(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const { conversations, monthlyTokenUsage } = useChatStore();
  const conversation = useChatStore.getState().getActiveConversation();
  const { projects, activeProjectId } = useUIStore();
  const { activeProvider, activeModel, capabilityLevel, mode } = useModelStore();

  // ESC to exit fullscreen
  useEffect(() => {
    if (!isFullscreen) return;
    const onKey = (e) => { if (e.key === 'Escape') setIsFullscreen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isFullscreen]);

  const CAP_MAP = {
    low: { label: '低', maxTokens: 524288 },
    medium: { label: '中', maxTokens: 1048576 },
    high: { label: '高', maxTokens: 3145728 },
    ultra: { label: '超高', maxTokens: 10000000 },
  };
  const capConfig = CAP_MAP[capabilityLevel] || CAP_MAP.medium;
  const modeLabels = { default: '默认权限', auto_review: '自动省察', full: '完全权限' };
  const [copied, setCopied] = useState(false);

  const messages = conversation?.messages || [];
  const totalChars = messages.reduce((sum, m) => sum + (m.content?.length || 0), 0);
  const estimatedTokens = Math.round(totalChars / 4);
  const activeProject = projects.find((project) => project.id === activeProjectId) || projects[0];
  const tokenStats = {
    conversation: getConversationTokenStats(conversation),
    project: getProjectTokenStats(activeProject, conversations),
    month: mergePersistedMonthStats(getMonthTokenStats(conversations), monthlyTokenUsage),
  };

  const handleCopyContent = () => {
    if (previewContent) {
      navigator.clipboard.writeText(previewContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const navigateBrowser = (value, options = {}) => {
    setBrowserError(null);
    const nextUrl = normalizeBrowserUrl(value);
    setBrowserUrl(nextUrl);
    setBrowserInput(nextUrl);
    setBrowserKey((key) => key + 1);

    if (!options.replaceHistory) {
      const nextHistory = browserHistory.slice(0, browserHistoryIndex + 1);
      nextHistory.push(nextUrl);
      setBrowserHistory(nextHistory.slice(-30));
      setBrowserHistoryIndex(Math.min(nextHistory.length - 1, 29));
    }
  };

  const handleBrowserSubmit = (event) => {
    event.preventDefault();
    navigateBrowser(browserInput);
  };

  const goBrowserHistory = (direction) => {
    const nextIndex = browserHistoryIndex + direction;
    if (nextIndex < 0 || nextIndex >= browserHistory.length) return;
    const nextUrl = browserHistory[nextIndex];
    setBrowserHistoryIndex(nextIndex);
    setBrowserUrl(nextUrl);
    setBrowserInput(nextUrl);
    setBrowserKey((key) => key + 1);
  };

  const handlePreviewMouseUp = () => {
    if (panelTab !== 'preview' || previewType === 'image') return;
    const selection = window.getSelection();
    const text = selection?.toString().trim();
    if (!text || text.length < 2) {
      setSelectionMenu(null);
      return;
    }
    const range = selection.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    setSelectionMenu({
      text: text.slice(0, 8000),
      x: rect.left + rect.width / 2,
      y: Math.max(12, rect.top - 42),
    });
  };

  const addSelectionReference = () => {
    if (!selectionMenu?.text) return;
    addReference({
      type: 'text',
      content: selectionMenu.text,
      title: previewTitle || '预览选区',
      source: 'preview-selection',
    });
    window.getSelection()?.removeAllRanges();
    setSelectionMenu(null);
  };

  const addPreviewImageReference = () => {
    if (!previewContent) return;
    addReference({
      type: 'image',
      content: previewContent,
      title: previewTitle || '预览图片',
      source: 'preview-image',
    });
  };

  const markdownComponents = useMemo(() => ({
    code({ inline, className, children, ...props }) {
      const match = /language-(\w+)/.exec(className || '');
      const lang = match ? match[1] : '';
      if (!inline && lang) {
        return (
          <div style={{ position: 'relative', margin: '12px 0', borderRadius: '8px', overflow: 'hidden' }}>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '4px 12px',
              background: 'rgba(0,0,0,0.3)',
              borderBottom: '1px solid rgba(255,255,255,0.05)',
              fontSize: '11px',
              color: 'var(--text-muted)',
              fontFamily: '"Geist Mono", monospace',
            }}>
              <span>{lang}</span>
            </div>
            <SyntaxHighlighter
              style={oneDark}
              language={lang}
              PreTag="div"
              customStyle={{ margin: 0, borderRadius: 0, fontSize: '12px' }}
            >
              {String(children).replace(/\n$/, '')}
            </SyntaxHighlighter>
          </div>
        );
      }
      return (
        <code style={{
          background: 'rgba(0,0,0,0.3)',
          padding: '2px 6px',
          borderRadius: '4px',
          fontSize: '12px',
          color: '#00FF9D',
          fontFamily: '"Geist Mono", monospace',
        }} {...props}>
          {children}
        </code>
      );
    },
    h1: ({ children }) => (
      <h1 style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', margin: '16px 0 8px', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '8px' }}>{children}</h1>
    ),
    h2: ({ children }) => (
      <h2 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)', margin: '14px 0 6px' }}>{children}</h2>
    ),
    h3: ({ children }) => (
      <h3 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-secondary)', margin: '12px 0 4px' }}>{children}</h3>
    ),
    p: ({ children }) => (
      <p style={{ fontSize: '13px', lineHeight: '1.6', color: 'var(--text-secondary)', margin: '6px 0' }}>{children}</p>
    ),
    ul: ({ children }) => (
      <ul style={{ paddingLeft: '20px', margin: '6px 0', color: 'var(--text-secondary)', fontSize: '13px', lineHeight: '1.8' }}>{children}</ul>
    ),
    ol: ({ children }) => (
      <ol style={{ paddingLeft: '20px', margin: '6px 0', color: 'var(--text-secondary)', fontSize: '13px', lineHeight: '1.8' }}>{children}</ol>
    ),
    li: ({ children }) => <li style={{ margin: '2px 0' }}>{children}</li>,
    blockquote: ({ children }) => (
      <blockquote style={{
        borderLeft: '3px solid var(--accent-primary)',
        padding: '8px 12px',
        margin: '10px 0',
        background: 'rgba(0, 102, 255, 0.05)',
        borderRadius: '0 6px 6px 0',
        color: 'var(--text-secondary)',
        fontSize: '13px',
      }}>
        {children}
      </blockquote>
    ),
    table: ({ children }) => (
      <div style={{ overflowX: 'auto', margin: '12px 0' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>{children}</table>
      </div>
    ),
    th: ({ children }) => (
      <th style={{ border: '1px solid var(--border-subtle)', padding: '6px 10px', background: 'rgba(0, 102, 255, 0.08)', color: 'var(--text-primary)', fontWeight: 600, textAlign: 'left' }}>{children}</th>
    ),
    td: ({ children }) => (
      <td style={{ border: '1px solid var(--border-subtle)', padding: '6px 10px', color: 'var(--text-secondary)' }}>{children}</td>
    ),
    a: ({ href, children }) => (
      <a href={href} target="_blank" rel="noopener noreferrer" style={{ color: '#0066FF', textDecoration: 'none' }}>{children}</a>
    ),
    img: ({ src, alt }) => (
      <span style={{ display: 'inline-flex', flexDirection: 'column', gap: '7px', margin: '10px 0', maxWidth: '100%' }}>
        <img
          src={src}
          alt={alt || ''}
          style={{
            maxWidth: '100%',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--border-subtle)',
            background: 'rgba(0,0,0,0.24)',
          }}
        />
        <SelectionActionMenu
          variant="inline"
          compact
          onAdd={() => {
            if (!src) return;
            addReference({
              type: 'image',
              content: src,
              title: alt || previewTitle || '预览图片',
              source: 'preview-markdown-image',
              sourceId: previewTitle || '',
            });
          }}
        />
      </span>
    ),
    hr: () => <hr style={{ border: 'none', borderTop: '1px solid var(--border-subtle)', margin: '16px 0' }} />,
    strong: ({ children }) => <strong style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{children}</strong>,
  }), [addReference, previewTitle]);

  const renderContent = () => {
    if (panelTab === 'browser') {
      return (
        <BrowserPanel
        url={browserUrl}
        input={browserInput}
        frameKey={browserKey}
        canGoBack={browserHistoryIndex > 0}
        canGoForward={browserHistoryIndex < browserHistory.length - 1}
        onInputChange={setBrowserInput}
        onSubmit={handleBrowserSubmit}
        onNavigate={navigateBrowser}
        onHistory={goBrowserHistory}
        onReload={() => setBrowserKey((key) => key + 1)}
        browserError={browserError}
        setBrowserError={setBrowserError}
      />
      );
    }

    if (!previewContent && panelTab === 'preview') {
      return (
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100%',
          color: 'var(--text-muted)',
          padding: '24px',
          textAlign: 'center',
          gap: '12px',
        }}>
          <Eye size={32} style={{ opacity: 0.3 }} />
          <p style={{ fontSize: '13px' }}>暂无预览内容</p>
          <p style={{ fontSize: '11px', maxWidth: '200px' }}>
            AI 生成的 Markdown 文档、代码和输出将在此处显示。
          </p>
        </div>
      );
    }

    if (panelTab === 'preview') {
      if (previewType === 'image') {
        return (
          <div style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <img
              src={previewContent}
              alt={previewTitle || ''}
              style={{
                width: '100%',
                maxHeight: 'calc(100vh - 180px)',
                objectFit: 'contain',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-subtle)',
                background: 'rgba(0,0,0,0.24)',
              }}
            />
            <SelectionActionMenu
              variant="inline"
              onAdd={addPreviewImageReference}
            />
          </div>
        );
      }

      if (previewType === 'html') {
        return (
          <iframe
            srcDoc={previewContent}
            style={{ width: '100%', height: '100%', border: 'none', background: '#fff' }}
            title="HTML Preview"
            sandbox="allow-scripts"
          />
        );
      }

      return (
        <div className="markdown-body" style={{ padding: '16px', fontSize: '13px' }}>
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={markdownComponents}
          >
            {previewContent}
          </ReactMarkdown>
        </div>
      );
    }

    // Info tab
    return renderInfoContent();
  };

  const renderInfoContent = () => {
    switch (infoTab) {
      case 'context':
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', padding: '12px' }}>
            <div className="glass-card" style={{ padding: '12px' }}>
              <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                当前模型
              </div>
              <div style={{ fontSize: '12px', color: 'var(--accent-primary)', fontFamily: '"Geist Mono", monospace', marginBottom: '6px' }}>
                {activeModel}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', fontSize: '11px', color: 'var(--text-muted)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>能力等级</span>
                  <span style={{ color: 'var(--text-secondary)' }}>{capConfig.label}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>模式</span>
                  <span style={{ color: 'var(--text-secondary)' }}>{modeLabels[mode]}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>最大 Token</span>
                  <span style={{ color: 'var(--text-secondary)' }}>{capConfig.maxTokens.toLocaleString()}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>提供商</span>
                  <span style={{ color: 'var(--text-secondary)' }}>{activeProvider}</span>
                </div>
              </div>
            </div>

            <div className="glass-card" style={{ padding: '12px' }}>
              <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                对话信息
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', fontSize: '11px', color: 'var(--text-muted)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>消息数</span>
                  <span style={{ color: 'var(--text-secondary)' }}>{messages.length}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>字符数</span>
                  <span style={{ color: 'var(--text-secondary)' }}>{totalChars.toLocaleString()}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>预估 Token</span>
                  <span style={{ color: 'var(--text-secondary)' }}>{estimatedTokens.toLocaleString()}</span>
                </div>
              </div>
            </div>
          </div>
        );

      case 'tokens':
        return (
          <TokenDashboard
            stats={tokenStats}
            capMaxTokens={capConfig.maxTokens}
          />
        );

      case 'files':
        return (
          <div style={{ padding: '0', overflow: 'auto' }}>
            <FileTree />
          </div>
        );

      default:
        return null;
    }
  };

  const commonButtonStyle = (isActive) => ({
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '28px',
    height: '28px',
    borderRadius: 'var(--radius-sm)',
    border: 'none',
    background: isActive ? 'var(--bg-active)' : 'transparent',
    color: isActive ? 'var(--accent-primary)' : 'var(--text-muted)',
    cursor: 'pointer',
    transition: 'all var(--transition-fast)',
  });

  return (
    <div style={{
      width: '100%',
      height: '100%',
      display: 'flex',
      flexDirection: 'column',
      borderLeft: '1px solid var(--border-subtle)',
      background: 'var(--bg-panel)',
      flexShrink: 0,
    }}>
      {/* Header with tabs */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 8px',
        borderBottom: '1px solid var(--border-subtle)',
        height: '38px',
      }}>
        <div style={{ display: 'flex', gap: '2px' }}>
          <button
            onClick={() => setPanelTab('preview')}
            style={commonButtonStyle(panelTab === 'preview')}
            title="预览"
          >
            <Eye size={14} />
          </button>
          <button
            onClick={() => setPanelTab('browser')}
            style={commonButtonStyle(panelTab === 'browser')}
            title="内置浏览器"
          >
            <Globe2 size={14} />
          </button>
          <button
            onClick={() => {
              setPanelTab('info');
              setInfoTab('context');
            }}
            style={commonButtonStyle(panelTab === 'info' && infoTab === 'context')}
            title="上下文信息"
          >
            <Info size={14} />
          </button>
          <button
            onClick={() => {
              setPanelTab('info');
              setInfoTab('tokens');
            }}
            style={commonButtonStyle(panelTab === 'info' && infoTab === 'tokens')}
            title="Token 统计"
          >
            <BarChart3 size={14} />
          </button>
          <button
            onClick={() => {
              setPanelTab('info');
              setInfoTab('files');
            }}
            style={commonButtonStyle(panelTab === 'info' && infoTab === 'files')}
            title="文件树"
          >
            <FileText size={14} />
          </button>
        </div>

        <div style={{ display: 'flex', gap: '2px' }}>
          {panelTab === 'preview' && previewContent && (
            <button
              onClick={handleCopyContent}
              style={commonButtonStyle(false)}
              title="复制内容"
              onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--text-secondary)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; }}
            >
              {copied ? <Check size={13} color="#00FF9D" /> : <Copy size={13} />}
            </button>
          )}
          {panelTab === 'preview' && previewContent && (
            <button
              onClick={() => setIsFullscreen((v) => !v)}
              style={commonButtonStyle(false)}
              title={isFullscreen ? '退出全屏' : '全屏预览'}
              onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--text-secondary)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; }}
            >
              {isFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            </button>
          )}
          {panelTab === 'browser' && browserUrl && browserUrl !== 'about:blank' && (
            <button
              onClick={() => window.open(browserUrl, '_blank', 'noopener,noreferrer')}
              style={commonButtonStyle(false)}
              title="在系统浏览器打开"
              onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--text-secondary)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; }}
            >
              <ExternalLink size={13} />
            </button>
          )}
          {panelTab === 'browser' && browserUrl && browserUrl !== 'about:blank' && (
            <button
              onClick={() => setIsFullscreen((v) => !v)}
              style={commonButtonStyle(false)}
              title={isFullscreen ? '退出全屏' : '全屏浏览'}
              onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--text-secondary)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; }}
            >
              {isFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            </button>
          )}
          <button
            onClick={clearPreview}
            style={commonButtonStyle(false)}
            title="清除预览"
            onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--text-secondary)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; }}
          >
            <X size={13} />
          </button>
        </div>
      </div>

      {/* Title bar when previewing */}
      {panelTab === 'preview' && previewTitle && (
        <div style={{
          padding: '6px 12px',
          borderBottom: '1px solid var(--border-subtle)',
          fontSize: '11px',
          color: 'var(--text-secondary)',
          fontFamily: '"Geist Mono", monospace',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          background: 'rgba(0, 102, 255, 0.03)',
        }}>
          📄 {previewTitle}
        </div>
      )}

      {/* Content */}
      <div style={{ flex: 1, overflow: 'auto', minHeight: 0 }} onMouseUp={handlePreviewMouseUp}>
        {selectionMenu && (
          <SelectionActionMenu
            x={selectionMenu.x}
            y={selectionMenu.y}
            onAdd={addSelectionReference}
          />
        )}
        {renderContent()}
      </div>

      {/* Fullscreen overlay */}
      {isFullscreen && (
        <div
          onClick={() => setIsFullscreen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(0,0,0,0.85)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          {/* Fullscreen header */}
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '8px 16px',
              borderBottom: '1px solid rgba(255,255,255,0.1)',
              background: 'rgba(0,0,0,0.5)',
              flexShrink: 0,
            }}
          >
            <span style={{ fontSize: '13px', color: 'rgba(255,255,255,0.8)', fontFamily: '"Geist Mono", monospace', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
              {panelTab === 'browser' ? (browserUrl || '浏览器') : (previewTitle || '预览')}
            </span>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                onClick={() => setIsFullscreen(false)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '4px 10px',
                  borderRadius: '4px',
                  border: '1px solid rgba(255,255,255,0.15)',
                  background: 'rgba(255,255,255,0.06)',
                  color: 'rgba(255,255,255,0.7)',
                  cursor: 'pointer',
                  fontSize: '11px',
                }}
              >
                <Minimize2 size={12} /> 按 Esc 退出
              </button>
            </div>
          </div>
          {/* Fullscreen content */}
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              flex: 1,
              overflow: 'auto',
              padding: panelTab === 'browser' ? '0' : '24px',
            }}
          >
            {panelTab === 'browser' ? (
              <iframe
                src={toProxyUrl(browserUrl)}
                style={{ width: '100%', height: '100%', border: 'none', background: '#fff' }}
                title="Browser Fullscreen"
                sandbox="allow-scripts allow-forms allow-same-origin allow-popups allow-modals"
              />
            ) : previewType === 'image' ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
                <img
                  src={previewContent}
                  alt={previewTitle || ''}
                  style={{
                    maxWidth: '100%',
                    maxHeight: '100%',
                    objectFit: 'contain',
                    borderRadius: '8px',
                  }}
                />
              </div>
            ) : previewType === 'html' ? (
              <iframe
                srcDoc={previewContent}
                style={{ width: '100%', height: '100%', border: 'none', background: '#fff', borderRadius: '8px' }}
                title="HTML Preview Fullscreen"
                sandbox="allow-scripts"
              />
            ) : (
              <div className="markdown-body" style={{
                maxWidth: '860px',
                margin: '0 auto',
                fontSize: '14px',
                lineHeight: '1.8',
                color: 'rgba(255,255,255,0.9)',
              }}>
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  components={markdownComponents}
                >
                  {previewContent}
                </ReactMarkdown>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function BrowserPanel({
  url,
  input,
  frameKey,
  canGoBack,
  canGoForward,
  onInputChange,
  onSubmit,
  onNavigate,
  onHistory,
  onReload,
  browserError,
  setBrowserError,
}) {
  const quickLinks = [
    { label: 'Bing', url: 'https://www.bing.com' },
    { label: 'GitHub', url: 'https://github.com' },
    { label: 'Docs', url: 'https://developer.mozilla.org' },
  ];

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', background: 'rgba(0,0,0,0.16)' }}>
      <form
        onSubmit={onSubmit}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '5px',
          padding: '8px',
          borderBottom: '1px solid var(--border-subtle)',
          background: 'rgba(255,255,255,0.025)',
        }}
      >
        <IconButton icon={ArrowLeft} label="后退" disabled={!canGoBack} onClick={() => onHistory(-1)} />
        <IconButton icon={ArrowRight} label="前进" disabled={!canGoForward} onClick={() => onHistory(1)} />
        <IconButton icon={RotateCw} label="刷新" onClick={onReload} />
        <div
          style={{
            flex: 1,
            minWidth: 0,
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            height: '30px',
            padding: '0 8px',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid var(--border-subtle)',
            background: 'rgba(0,0,0,0.24)',
          }}
        >
          <Navigation size={12} color="var(--text-muted)" style={{ flexShrink: 0 }} />
          <input
            value={input}
            onChange={(event) => onInputChange(event.target.value)}
            placeholder="输入网址或搜索内容"
            style={{
              flex: 1,
              minWidth: 0,
              border: 'none',
              outline: 'none',
              background: 'transparent',
              color: 'var(--text-secondary)',
              fontSize: '11px',
              fontFamily: 'inherit',
            }}
          />
        </div>
      </form>

      <div
        style={{
          display: 'flex',
          gap: '6px',
          padding: '7px 8px',
          borderBottom: '1px solid var(--border-subtle)',
          overflowX: 'auto',
        }}
      >
        {quickLinks.map((link) => (
          <button
            key={link.url}
            type="button"
            onClick={() => onNavigate(link.url)}
            style={{
              height: '24px',
              padding: '0 8px',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid rgba(0,102,255,0.18)',
              background: 'rgba(0,102,255,0.06)',
              color: '#8FBDFF',
              cursor: 'pointer',
              fontSize: '10px',
              fontFamily: 'inherit',
              flexShrink: 0,
            }}
          >
            {link.label}
          </button>
        ))}
      </div>

      <div style={{ flex: 1, minHeight: 0, background: '#fff' }}>
        {url === 'about:blank' ? (
          <div style={{ height: '100%', display: 'grid', placeItems: 'center', color: '#334155', fontSize: '13px' }}>
            输入网址开始浏览
          </div>
        ) : browserError ? (
          <div style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '14px', color: '#334155', padding: '24px', textAlign: 'center' }}>
            <Globe2 size={36} style={{ opacity: 0.3 }} />
            <div style={{ fontSize: '14px', fontWeight: 600, color: '#475569' }}>页面加载失败</div>
            <div style={{ fontSize: '12px', color: '#64748b', maxWidth: '300px', lineHeight: 1.6 }}>
              该网站禁止被嵌入iframe，或存在访问限制。可尝试：
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'center', fontSize: '11px', color: '#94a3b8' }}>
              <span>· 点击右上角图标在新窗口打开</span>
              <span>· 直接在系统浏览器中访问</span>
              <span>· 部分网站需要登录后才能访问</span>
            </div>
            <div style={{ marginTop: '6px', fontSize: '11px', fontFamily: '"Geist Mono", monospace', color: '#cbd5e1', maxWidth: '340px', wordBreak: 'break-all' }}>
              {browserError}
            </div>
            <button
              onClick={() => { setBrowserError(null); onReload(); }}
              style={{
                marginTop: '8px',
                padding: '8px 16px',
                borderRadius: '8px',
                border: '1px solid rgba(0,102,255,0.3)',
                background: 'rgba(0,102,255,0.08)',
                color: '#0066FF',
                cursor: 'pointer',
                fontSize: '12px',
                fontFamily: 'inherit',
              }}
            >
              重试
            </button>
          </div>
        ) : (
          <iframe
            key={frameKey}
            src={toProxyUrl(url)}
            title="内置浏览器"
            sandbox="allow-scripts allow-forms allow-same-origin allow-popups allow-modals"
            onLoad={() => setBrowserError(null)}
            onError={() => setBrowserError('iframe 加载出错')}
            style={{ width: '100%', height: '100%', border: 'none', background: '#fff' }}
          />
        )}
      </div>
    </div>
  );
}

function IconButton({ icon: Icon, label, disabled = false, onClick }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      style={{
        width: '30px',
        height: '30px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--radius-sm)',
        background: disabled ? 'rgba(255,255,255,0.02)' : 'rgba(255,255,255,0.05)',
        color: disabled ? 'rgba(255,255,255,0.22)' : 'var(--text-secondary)',
        cursor: disabled ? 'not-allowed' : 'pointer',
        flexShrink: 0,
      }}
    >
      <Icon size={13} />
    </button>
  );
}

function TokenDashboard({ stats, capMaxTokens }) {
  const conversation = stats.conversation;
  const project = stats.project;
  const month = stats.month;
  const currentPercent = capMaxTokens ? Math.min((conversation.total / capMaxTokens) * 100, 100) : 0;
  const topConversations = project.byConversation.slice(0, 6);
  const activeMonthDays = month.byDay.filter((day) => day.total > 0);
  const monthBars = activeMonthDays.length ? activeMonthDays : month.byDay.slice(0, new Date().getDate());

  return (
    <div className="settings-content" style={{ display: 'flex', flexDirection: 'column', gap: '10px', padding: '10px', overflow: 'auto' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '7px' }}>
        <MetricTile label="当前对话" value={formatTokenCount(conversation.total)} sub={`${conversation.messageCount} 条`} color="#00FF9D" />
        <MetricTile label="当前项目" value={formatTokenCount(project.total)} sub={`${project.conversationCount} 个对话`} color="#0066FF" />
        <MetricTile label="本月用量" value={formatTokenCount(month.total)} sub={`${month.activeDays} 天活跃`} color="#FFB800" />
      </div>

      <section className="glass-card" style={{ padding: '10px' }}>
        <PanelHeader title="当前对话上下文" value={`${Math.round(currentPercent)}%`} />
        <ProgressBar value={currentPercent} />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 120px', gap: '10px', alignItems: 'center', marginTop: '10px' }}>
          <RoleBreakdown data={conversation.byRole} />
          <DonutChart data={conversation.byRole} />
        </div>
      </section>

      <section className="glass-card" style={{ padding: '10px' }}>
        <PanelHeader title={`项目分布 · ${project.projectName}`} value={formatTokenCount(project.total)} />
        <BarChart
          data={topConversations.map((item) => ({ label: item.title, value: item.total }))}
          emptyText="当前项目还没有可统计的对话"
        />
      </section>

      <section className="glass-card" style={{ padding: '10px' }}>
        <PanelHeader title="本月每日用量" value={`${month.messageCount} 条消息`} />
        <MiniHistogram data={monthBars} />
      </section>

      <section className="glass-card" style={{ padding: '10px' }}>
        <PanelHeader title="本月角色占比" value={formatTokenCount(month.total)} />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 120px', gap: '10px', alignItems: 'center' }}>
          <RoleBreakdown data={month.byRole} />
          <DonutChart data={month.byRole} />
        </div>
      </section>
    </div>
  );
}

function MetricTile({ label, value, sub, color }) {
  return (
    <div
      style={{
        minWidth: 0,
        padding: '9px 8px',
        borderRadius: 'var(--radius-md)',
        border: `1px solid ${color}33`,
        background: `${color}12`,
      }}
    >
      <div style={{ color: 'var(--text-muted)', fontSize: '10px', marginBottom: '5px' }}>{label}</div>
      <div style={{ color, fontSize: '17px', lineHeight: 1, fontFamily: '"Geist Mono", monospace', fontWeight: 800 }}>{value}</div>
      <div style={{ color: 'var(--text-muted)', fontSize: '9px', marginTop: '5px' }}>{sub}</div>
    </div>
  );
}

function PanelHeader({ title, value }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '8px' }}>
      <h3 style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '11px', fontWeight: 700, letterSpacing: '0.3px' }}>{title}</h3>
      <span style={{ color: 'var(--text-muted)', fontSize: '10px', fontFamily: '"Geist Mono", monospace' }}>{value}</span>
    </div>
  );
}

function ProgressBar({ value }) {
  const color = value > 80 ? '#FF4444' : value > 60 ? '#FFB800' : '#00FF9D';
  return (
    <div style={{ height: '7px', borderRadius: '999px', background: 'rgba(255,255,255,0.06)', overflow: 'hidden' }}>
      <div
        style={{
          width: `${Math.max(1, Math.min(value, 100))}%`,
          height: '100%',
          borderRadius: '999px',
          background: `linear-gradient(90deg, #0066FF, ${color})`,
        }}
      />
    </div>
  );
}

function RoleBreakdown({ data }) {
  const total = Object.values(data || {}).reduce((sum, value) => sum + value, 0);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', minWidth: 0 }}>
      {Object.entries(ROLE_META).map(([role, meta]) => {
        const value = data?.[role] || 0;
        if (!value && total > 0) return null;
        const percent = total ? Math.round((value / total) * 100) : 0;
        return (
          <div key={role} style={{ display: 'grid', gridTemplateColumns: '52px 1fr 42px', gap: '6px', alignItems: 'center', fontSize: '10px' }}>
            <span style={{ color: meta.color }}>{meta.label}</span>
            <div style={{ height: '5px', borderRadius: '999px', background: 'rgba(255,255,255,0.06)', overflow: 'hidden' }}>
              <div style={{ width: `${percent}%`, height: '100%', background: meta.color }} />
            </div>
            <span style={{ color: 'var(--text-muted)', textAlign: 'right', fontFamily: '"Geist Mono", monospace' }}>{percent}%</span>
          </div>
        );
      })}
    </div>
  );
}

function DonutChart({ data }) {
  const entries = Object.entries(ROLE_META)
    .map(([role, meta]) => ({ role, ...meta, value: data?.[role] || 0 }))
    .filter((entry) => entry.value > 0);
  const total = entries.reduce((sum, item) => sum + item.value, 0);
  let cursor = 0;
  const gradient = total
    ? entries.map((entry) => {
        const start = cursor;
        const end = cursor + (entry.value / total) * 100;
        cursor = end;
        return `${entry.color} ${start}% ${end}%`;
      }).join(', ')
    : 'rgba(255,255,255,0.08) 0% 100%';

  return (
    <div style={{ width: '112px', height: '112px', position: 'relative', justifySelf: 'end' }}>
      <div
        aria-label="Token 饼状图"
        style={{
          width: '112px',
          height: '112px',
          borderRadius: '50%',
          background: `conic-gradient(${gradient})`,
          position: 'relative',
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: '24px',
            borderRadius: '50%',
            background: 'var(--bg-panel)',
            display: 'grid',
            placeItems: 'center',
            color: 'var(--text-secondary)',
            fontSize: '11px',
            fontFamily: '"Geist Mono", monospace',
            fontWeight: 800,
          }}
        >
          {formatTokenCount(total)}
        </div>
      </div>
    </div>
  );
}

function BarChart({ data, emptyText }) {
  const max = Math.max(1, ...data.map((item) => item.value));
  if (!data.length) {
    return <div style={{ color: 'var(--text-muted)', fontSize: '11px', padding: '14px 0' }}>{emptyText}</div>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
      {data.map((item) => (
        <div key={item.label} style={{ display: 'grid', gridTemplateColumns: '82px 1fr 44px', gap: '7px', alignItems: 'center', fontSize: '10px' }}>
          <span title={item.label} style={{ color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.label}</span>
          <div style={{ height: '10px', borderRadius: '999px', background: 'rgba(255,255,255,0.06)', overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${Math.max(3, (item.value / max) * 100)}%`, background: 'linear-gradient(90deg, #0066FF, #00FF9D)' }} />
          </div>
          <span style={{ color: 'var(--text-secondary)', textAlign: 'right', fontFamily: '"Geist Mono", monospace' }}>{formatTokenCount(item.value)}</span>
        </div>
      ))}
    </div>
  );
}

function MiniHistogram({ data }) {
  const max = Math.max(1, ...data.map((item) => item.total));
  return (
    <div style={{ height: '116px', display: 'flex', alignItems: 'flex-end', gap: '3px', paddingTop: '8px' }}>
      {data.map((item) => {
        const height = item.total ? Math.max(8, (item.total / max) * 96) : 3;
        return (
          <div key={item.day} title={`${item.day}日 · ${formatTokenCount(item.total)} tokens`} style={{ flex: 1, minWidth: '4px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
            <div
              style={{
                width: '100%',
                height: `${height}px`,
                borderRadius: '4px 4px 2px 2px',
                background: item.total ? 'linear-gradient(180deg, #00FF9D, #0066FF)' : 'rgba(255,255,255,0.06)',
              }}
            />
            {(item.day === 1 || item.day % 5 === 0) && (
              <span style={{ color: 'var(--text-muted)', fontSize: '8px', fontFamily: '"Geist Mono", monospace' }}>{item.label}</span>
            )}
          </div>
        );
      })}
    </div>
  );
}
