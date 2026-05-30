import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useMemo, useState, useEffect } from 'react';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { atomDark } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { User, Bot, Wrench, Eye, ChevronDown, ChevronRight, Loader2, CheckCircle2, XCircle } from 'lucide-react';
import { useUIStore } from '../../stores/uiStore';
import { usePreviewStore } from '../../stores/previewStore';
import { useChatStore } from '../../stores/chatStore';
import { optimizeWordBreak } from '../../utils/pretextIntegration';
import { formatToolResult } from '../../utils/formatToolResult';

function CodeBlock({ className, children }) {
  const language = className?.replace('language-', '') || 'text';
  return (
    <div style={{ margin: '8px 0', borderRadius: '8px', overflow: 'hidden', border: '1px solid var(--border-subtle)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '4px 12px', background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-subtle)', fontSize: '11px', fontFamily: '"Geist Mono", monospace', color: 'var(--text-muted)' }}>
        <span>{language}</span>
        <button onClick={() => navigator.clipboard.writeText(String(children))} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '11px', padding: '2px 6px', borderRadius: '4px' }}>
          复制
        </button>
      </div>
      <SyntaxHighlighter style={atomDark} language={language} PreTag="div" customStyle={{ margin: 0, padding: '12px', background: 'rgba(0, 0, 0, 0.3)', fontSize: '12px', borderRadius: '0 0 8px 8px' }}>
        {String(children).replace(/\n$/, '')}
      </SyntaxHighlighter>
    </div>
  );
}

function getToolSummary(toolCall) {
  const input = toolCall.input || {};
  const target = input.path || input.file_path || input.filePath || input.url || input.connector_id || input.query || input.command || input.action;
  const name = toolCall.name || 'tool';
  if (toolCall.status === 'running') {
    return target ? `${name} → ${truncate(String(target), 50)}` : `${name} 执行中…`;
  }
  if (toolCall.error) {
    return truncate(String(toolCall.error), 80);
  }
  if (target) {
    return `${name} → ${truncate(String(target), 60)}`;
  }
  const result = toolCall.result;
  if (typeof result === 'string') return truncate(result.split('\n')[0] || '', 80);
  if (result?.content) return truncate(String(result.content).split('\n')[0] || '', 80);
  if (result?.exitCode !== undefined) return `exit: ${result.exitCode}`;
  return `${name} 完成`;
}

function truncate(str, maxLen) {
  const s = String(str);
  return s.length > maxLen ? s.slice(0, maxLen) + '…' : s;
}

// formatToolResult is now imported from utils/formatToolResult.js (shared with MessageInput)

function formatTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ':' + String(d.getSeconds()).padStart(2, '0');
}

/** ── ToolCallsPanel: 可折叠的工具调用列表面板 ── */
function ToolCallsPanel({ toolResults, sessionCollapsed }) {
  const [expanded, setExpanded] = useState(!sessionCollapsed);
  const hasError = toolResults.some((t) => t.toolCall?.error || t.toolCall?.status === 'error');
  const allCompleted = toolResults.every((t) => t.toolCall?.status !== 'running');

  // Auto-collapse when session completes
  useEffect(() => {
    if (sessionCollapsed) setExpanded(false);
  }, [sessionCollapsed]);

  if (!expanded) {
    return (
      <div
        onClick={() => setExpanded(true)}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          padding: '3px 8px',
          marginBottom: '6px',
          borderRadius: '4px',
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-subtle)',
          cursor: 'pointer',
          fontSize: '11px',
          color: hasError ? '#FF6B6B' : 'var(--text-muted)',
          userSelect: 'none',
          width: 'fit-content',
        }}
      >
        <Wrench size={11} />
        <span>{toolResults.length} 个工具调用</span>
        {allCompleted && (hasError ? <XCircle size={11} color="#FF6B6B" /> : <CheckCircle2 size={11} color="#00FF9D" />)}
        <ChevronRight size={11} style={{ opacity: 0.5 }} />
      </div>
    );
  }

  return (
    <div style={{ marginBottom: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: '6px', overflow: 'hidden' }}>
      <div
        onClick={() => setExpanded(false)}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          padding: '5px 10px',
          cursor: 'pointer',
          fontSize: '11px',
          color: 'var(--text-muted)',
          borderBottom: '1px solid var(--border-subtle)',
          userSelect: 'none',
        }}
      >
        <Wrench size={12} />
        <span style={{ fontWeight: 600 }}>{toolResults.length} 个工具调用</span>
        <ChevronDown size={11} style={{ opacity: 0.5, marginLeft: 'auto' }} />
      </div>
      <div style={{ padding: '4px 8px' }}>
        {toolResults.map((t) => (
          <ToolCallCard key={t.id} toolCall={t.toolCall} sessionCollapsed={false} />
        ))}
      </div>
    </div>
  );
}

/** ── ToolCallCard: 执行中→完成折叠→二次折叠 ── */
function ToolCallCard({ toolCall, sessionCollapsed }) {
  const [expanded, setExpanded] = useState(false);
  const isError = toolCall.type === 'error' || toolCall.error;
  const isRunning = toolCall.status === 'running';
  const isCompleted = !isRunning;

  if (sessionCollapsed && isCompleted) {
    const dot = isError ? '✕' : '✓';
    const color = isError ? '#FF6B6B' : 'var(--text-muted)';
    return (
      <div style={{ padding: '2px 0 2px 8px', fontSize: '10px', display: 'flex', alignItems: 'center', gap: '4px', color, borderLeft: '2px solid ' + (isError ? '#FF6B6B44' : 'var(--border-subtle)'), margin: '1px 0' }}>
        <span>{dot}</span>
        <code style={{ fontSize: '10px', fontFamily: '"Geist Mono", monospace', color }}>{toolCall.name}</code>
        <span style={{ opacity: 0.6, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>{getToolSummary(toolCall)}</span>
      </div>
    );
  }

  if (isRunning) {
    const summary = getToolSummary(toolCall);
    return (
      <div style={{ margin: '4px 0', padding: '5px 10px', background: 'rgba(255,184,0,0.06)', border: '1px solid rgba(255,184,0,0.15)', borderRadius: '6px', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
        <Loader2 size={12} color="#FFB800" className="animate-spin" />
        <code style={{ fontSize: '11px', fontFamily: '"Geist Mono", monospace', color: '#FFB800' }}>{toolCall.name}</code>
        <span style={{ color: 'var(--text-muted)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '11px' }}>{summary}</span>
        <span style={{ fontSize: '10px', color: '#FFB800', opacity: 0.7 }}>处理中</span>
      </div>
    );
  }

  if (!expanded) {
    const summary = getToolSummary(toolCall);
    const color = isError ? '#FF6B6B' : 'var(--text-muted)';
    return (
      <div
        onClick={() => setExpanded(true)}
        style={{ margin: '2px 0', padding: '4px 10px', cursor: 'pointer', borderRadius: '4px', fontSize: '11px', display: 'flex', alignItems: 'center', gap: '6px', color, userSelect: 'none' }}
      >
        {isError ? <XCircle size={10} color="#FF6B6B" /> : <CheckCircle2 size={10} color="#00FF9D" />}
        <code style={{ fontSize: '10px', fontFamily: '"Geist Mono", monospace', color }}>{toolCall.name}</code>
        <span style={{ opacity: 0.7, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>{summary}</span>
        {toolCall.duration ? <span style={{ fontSize: '9px', opacity: 0.5 }}>{toolCall.duration}ms</span> : null}
        <ChevronRight size={10} style={{ opacity: 0.4 }} />
      </div>
    );
  }

  return (
    <div style={{ margin: '4px 0', background: 'rgba(0,255,157,0.02)', border: '1px solid var(--border-subtle)', borderLeft: '2px solid ' + (isError ? '#FF6B6B' : '#00FF9D'), borderRadius: '6px', fontSize: '12px', maxHeight: '400px', overflow: 'auto' }}>
      <div onClick={() => setExpanded(false)} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 10px', cursor: 'pointer', userSelect: 'none' }}>
        {isError ? <XCircle size={12} color="#FF6B6B" /> : <CheckCircle2 size={12} color="#00FF9D" />}
        <code style={{ fontSize: '11px', fontFamily: '"Geist Mono", monospace', color: isError ? '#FF6B6B' : '#00FF9D' }}>{toolCall.name}</code>
        {isError ? <span style={{ fontSize: '10px', color: '#FF6B6B' }}>失败</span> : <span style={{ fontSize: '10px', color: '#00FF9D' }}>完成</span>}
        {toolCall.duration ? <span style={{ fontSize: '10px', color: 'var(--text-muted)', marginLeft: 'auto' }}>{toolCall.duration}ms</span> : null}
        <ChevronDown size={10} style={{ opacity: 0.4 }} />
      </div>

      <div style={{ padding: '0 10px 8px 28px' }}>
        {toolCall.input && Object.keys(toolCall.input).length > 0 && (
          <details style={{ marginBottom: '6px' }}>
            <summary style={{ cursor: 'pointer', fontSize: '11px', color: '#8FBDFF', fontWeight: 600 }}>输入参数</summary>
            <pre style={{ margin: '4px 0 0', padding: '6px', background: 'rgba(0,0,0,0.2)', borderRadius: '4px', fontSize: '10px', fontFamily: '"Geist Mono", monospace', color: 'var(--text-secondary)', overflow: 'auto', maxHeight: '120px', whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>
              {JSON.stringify(toolCall.input, null, 2)}
            </pre>
          </details>
        )}

        {(toolCall.result || toolCall.error) && (
          <details open>
            <summary style={{ cursor: 'pointer', fontSize: '11px', color: isError ? '#FF6B6B' : '#00FF9D', fontWeight: 600 }}>{isError ? '错误信息' : '执行结果'}</summary>
            <pre style={{ margin: '4px 0 0', padding: '6px', background: 'rgba(0,0,0,0.2)', borderRadius: '4px', fontSize: '10px', fontFamily: '"Geist Mono", monospace', color: isError ? '#FF8F8F' : 'var(--text-secondary)', overflow: 'auto', maxHeight: '250px', whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>
              {formatToolResult(toolCall.result || toolCall.error)}
            </pre>
          </details>
        )}
      </div>
    </div>
  );
}

export default function MessageBubble({ message }) {
  const { role, content, toolCall, references = [] } = message;
  const isUser = role === 'user';
  const isTool = role === 'tool' || !!toolCall;
  const setPreviewContent = usePreviewStore((s) => s.setPreviewContent);
  const appearance = useUIStore((s) => s.appearance);
  const sessionCompleted = useChatStore((s) => s.sessionCompleted);
  const showAllDetails = useChatStore((s) => s.showAllDetails);
  const sessionCollapsed = sessionCompleted && !showAllDetails;

  // Strip legacy injected <small> tool call labels from content
  const cleanedContent = useMemo(() => {
    if (!content) return content;
    return content.replace(/\n?\n?<small>工具调用：[\s\S]*?<\/small>/g, '');
  }, [content]);

  const optimizedContent = useMemo(() => optimizeWordBreak(cleanedContent), [cleanedContent]);

  const handlePreview = () => {
    const title = optimizedContent ? optimizedContent.split('\n')[0].replace(/^#+\s*/, '').slice(0, 50) : '预览';
    setPreviewContent(optimizedContent || '', 'markdown', title);
  };

  const avatarUrl = isUser ? appearance.userAvatar : appearance.assistantAvatar;

  if (isTool && toolCall) {
    return (
      <div style={{ paddingLeft: '40px', paddingRight: '16px' }}>
        <ToolCallCard toolCall={toolCall} sessionCollapsed={sessionCollapsed} />
      </div>
    );
  }

  return (
    <div
      className="animate-fade-in-up"
      style={{
        display: 'flex',
        flexDirection: isUser ? 'row-reverse' : 'row',
        gap: '12px',
        padding: '12px 16px',
        borderBottom: '1px solid var(--border-subtle)',
      }}
    >
      <div style={{
        width: '30px', height: '30px', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
        background: isUser ? 'rgba(0, 102, 255, 0.15)' : 'rgba(0, 255, 157, 0.12)',
        border: '1px solid ' + (isUser ? 'rgba(0, 102, 255, 0.3)' : 'rgba(0, 255, 157, 0.2)'),
      }}>
        {avatarUrl ? <img src={avatarUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          : <span>{isUser ? <User size={14} color="#0066FF" /> : <Bot size={14} color="#00FF9D" />}</span>}
      </div>

      <div style={{ flex: isUser ? '0 1 auto' : 1, minWidth: 0, maxWidth: isUser ? '61.8%' : '100%' }}>
        <div style={{ marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '8px', flexDirection: isUser ? 'row-reverse' : 'row' }}>
          <span style={{ fontSize: '11px', fontWeight: 600, letterSpacing: '0.5px', color: isUser ? '#0066FF' : '#00FF9D' }}>
            {isUser ? '你' : 'T Code'}
          </span>
          <span style={{ fontSize: '10px', color: 'var(--text-muted)', fontFamily: '"Geist Mono", monospace', opacity: 0.6 }}>
            {formatTime(message.timestamp)}
          </span>
          {!isUser && content && content.length > 80 && (
            <button onClick={handlePreview} style={{ background: 'rgba(0, 102, 255, 0.08)', border: '1px solid rgba(0, 102, 255, 0.15)', borderRadius: '4px', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '10px', padding: '1px 6px', display: 'flex', alignItems: 'center', gap: '3px' }}>
              <Eye size={10} />预览
            </button>
          )}
        </div>

        {!isUser && message.toolResults && message.toolResults.length > 0 && (
          <ToolCallsPanel toolResults={message.toolResults} sessionCollapsed={sessionCollapsed} />
        )}

        {content && (
          <div style={{
            color: isUser ? 'var(--text-secondary)' : 'var(--text-primary)',
            fontSize: '13px', lineHeight: '1.6', wordBreak: 'break-word',
            background: isUser ? 'rgba(0, 102, 255, 0.04)' : 'transparent',
            borderRadius: '8px', padding: isUser ? '10px 14px' : '0',
            // Prevent single message from dominating viewport height
            maxHeight: '60vh', overflow: 'auto',
          }}>
            {isUser ? (
              <>
                {references.length > 0 && (
                  <div style={{ marginBottom: '8px', padding: '7px 8px', borderRadius: '4px', border: '1px solid rgba(0,102,255,0.18)', background: 'rgba(0,102,255,0.06)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px', color: '#8FBDFF', fontSize: '10px', fontWeight: 700 }}>
                      引用 {references.length} 项内容
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginTop: '5px' }}>
                      {references.slice(0, 4).map((ref) => (
                        <span key={ref.id} title={ref.content} style={{ maxWidth: '180px', padding: '3px 6px', borderRadius: '4px', background: 'rgba(0,0,0,0.18)', color: 'var(--text-muted)', fontSize: '10px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {ref.type === 'image' ? '🖼' : '📄'} · {ref.title}
                        </span>
                      ))}
                      {references.length > 4 && <span style={{ color: 'var(--text-muted)', fontSize: '10px' }}>+{references.length - 4}</span>}
                    </div>
                  </div>
                )}
                <p style={{ margin: 0 }}>{optimizedContent}</p>
              </>
            ) : (
              <ReactMarkdown remarkPlugins={[remarkGfm]} components={{
                code({ inline, className, children }) {
                  if (inline) return <code style={{ background: 'rgba(0, 102, 255, 0.12)', padding: '1px 5px', borderRadius: '4px', fontSize: '12px', fontFamily: '"Geist Mono", monospace', color: '#0066FF' }}>{children}</code>;
                  return <CodeBlock className={className}>{children}</CodeBlock>;
                },
                p({ children }) { return <p style={{ margin: '4px 0' }}>{children}</p>; },
                ul({ children }) { return <ul style={{ paddingLeft: '20px', margin: '4px 0' }}>{children}</ul>; },
                ol({ children }) { return <ol style={{ paddingLeft: '20px', margin: '4px 0' }}>{children}</ol>; },
                blockquote({ children }) { return <blockquote style={{ borderLeft: '2px solid var(--accent-primary)', paddingLeft: '12px', margin: '8px 0', color: 'var(--text-secondary)', background: 'rgba(0, 102, 255, 0.04)', padding: '8px 12px', borderRadius: '0 4px 4px 0' }}>{children}</blockquote>; },
              }}>
                {optimizedContent || '▊'}
              </ReactMarkdown>
            )}
          </div>
        )}
      </div>
    </div>
  );
}