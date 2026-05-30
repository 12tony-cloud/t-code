import { Bot, CheckCircle2, Cpu, FilePenLine, Loader2, TerminalSquare, Wrench, ChevronDown, ChevronRight, XCircle, Clock } from 'lucide-react';
import { useState } from 'react';
import { useChatStore } from '../../stores/chatStore';

/**
 * ThinkingIndicator - 显示模型当前处理阶段和本轮活动摘要
 * 流式传输中：显示详情进度
 * 会话完成 → 二次折叠为一行迷你提示
 */
export default function ThinkingIndicator() {
  const { isStreaming, thinkingState, sessionCompleted, sessionSummary, showAllDetails, toggleShowAllDetails } = useChatStore();
  const [isExpanded, setIsExpanded] = useState(true);

  // After streaming ends and session is complete → show collapsed summary line
  if (!isStreaming && sessionCompleted) {
    const s = sessionSummary || { toolCount: 0, hasError: false, totalDuration: 0 };
    return (
      <SessionCompletedBar
        toolCount={s.toolCount}
        hasError={s.hasError}
        totalDuration={s.totalDuration}
        isExpanded={showAllDetails}
        onToggle={toggleShowAllDetails}
      />
    );
  }

  // During streaming → show normally
  if (!isStreaming) return null;

  const progress = Math.max(4, Math.min(100, thinkingState?.progress || 10));
  const stage = thinkingState?.stage || '思考中';
  const detail = thinkingState?.detail || '正在准备回复';
  const events = thinkingState?.events || [];

  return (
    <div
      className="animate-fade-in-up"
      style={{
        display: 'flex',
        gap: '12px',
        padding: '12px 16px',
        borderBottom: '1px solid var(--border-subtle)',
        background: 'rgba(0, 255, 157, 0.02)',
      }}
    >
      {/* Avatar */}
      <div style={{
        width: '30px',
        height: '30px',
        borderRadius: 'var(--radius-md)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        background: 'rgba(0, 255, 157, 0.12)',
        border: '1px solid rgba(0, 255, 157, 0.2)',
      }}>
        <Bot size={14} color="#00FF9D" />
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        {/* 标题栏 - 可折叠 */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: isExpanded ? '8px' : 0, flexWrap: 'wrap', cursor: 'pointer' }} onClick={() => setIsExpanded(!isExpanded)}>
          <span style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '0.5px', color: '#00FF9D' }}>
            T Code
          </span>

          <span style={{
            fontSize: '9px',
            fontWeight: 700,
            padding: '2px 7px',
            borderRadius: '10px',
            fontFamily: '"Geist Mono", monospace',
            background: 'rgba(0, 255, 157, 0.12)',
            color: '#00FF9D',
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
          }}>
            <Cpu size={9} />
            {stage}
          </span>

          <span style={{ color: 'var(--text-muted)', fontSize: '11px', flex: 1 }}>{detail}</span>

          {/* 折叠指示器 */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--text-muted)', fontSize: '10px' }}>
            {isExpanded ? '收起' : '展开'}
            {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
          </div>
        </div>

        {/* 展开内容 */}
        {isExpanded && (
          <>
            {/* 进度条 */}
            <div style={{
              border: '1px solid rgba(0, 255, 157, 0.14)',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(0, 255, 157, 0.035)',
              padding: '10px',
              marginBottom: events.length > 0 ? '10px' : 0,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '9px' }}>
                <Loader2 size={13} color="#00FF9D" className="animate-spin" />
                <div style={{ flex: 1, height: '4px', borderRadius: '999px', background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                  <div style={{
                    width: `${progress}%`,
                    height: '100%',
                    borderRadius: '999px',
                    background: 'linear-gradient(90deg, #00FF9D, var(--accent-primary))',
                    transition: 'width 0.2s ease',
                  }} />
                </div>
                <span style={{ color: 'var(--text-muted)', fontSize: '10px', fontFamily: '"Geist Mono", monospace' }}>
                  {Math.round(progress)}%
                </span>
              </div>
            </div>

            {/* 事件列表 — limit display count to prevent excessive height growth */}
            {events.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '300px', overflow: 'auto' }}>
                {events.slice(-12).map((event) => (
                  <ThinkingEvent key={event.id} event={event} />
                ))}
                {events.length > 12 && (
                  <div style={{ fontSize: '10px', color: 'var(--text-muted)', textAlign: 'center', padding: '4px 0' }}>
                    +{events.length - 12} 条更早事件
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ============ Session Completed Bar ============
function SessionCompletedBar({ toolCount, hasError, totalDuration, isExpanded, onToggle }) {
  const durationStr = totalDuration > 0
    ? totalDuration > 1000
      ? (totalDuration / 1000).toFixed(1) + 's'
      : totalDuration + 'ms'
    : '';

  return (
    <div
      className="animate-fade-in-up"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        padding: '6px 16px',
        borderBottom: '1px solid var(--border-subtle)',
        background: 'rgba(0, 255, 157, 0.015)',
        cursor: 'pointer',
        userSelect: 'none',
      }}
      onClick={onToggle}
      title={isExpanded ? '收起详情' : '展开详情'}
    >
      <div style={{
        width: '20px',
        height: '20px',
        borderRadius: '6px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        background: hasError ? 'rgba(255,68,68,0.15)' : 'rgba(0, 255, 157, 0.12)',
      }}>
        {hasError ? (
          <XCircle size={10} color="#FF6B6B" />
        ) : (
          <CheckCircle2 size={10} color="#00FF9D" />
        )}
      </div>

      <span style={{ fontSize: '11px', fontWeight: 600, color: hasError ? '#FF6B6B' : '#00FF9D' }}>
        {hasError ? '任务完成（有错误）' : '任务完成'}
      </span>

      {toolCount > 0 && (
        <span style={{ fontSize: '10px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '3px' }}>
          <Wrench size={9} /> {toolCount} 次调用
        </span>
      )}

      {durationStr && (
        <span style={{ fontSize: '10px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '3px' }}>
          <Clock size={9} /> {durationStr}
        </span>
      )}

      <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '3px', color: 'var(--text-muted)', fontSize: '9px' }}>
        {isExpanded ? '收起' : '展开'}
        {isExpanded ? <ChevronDown size={10} /> : <ChevronRight size={10} />}
      </div>
    </div>
  );
}

function ThinkingEvent({ event }) {
  const Icon = {
    context: Cpu,
    model: Bot,
    tools: Wrench,
    tool: TerminalSquare,
    result: CheckCircle2,
    error: TerminalSquare,
    file: FilePenLine,
  }[event.type] || Wrench;

  const color = event.type === 'error' ? '#FF6B6B' : event.type === 'result' ? '#00FF9D' : '#8FBDFF';

  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', minWidth: 0 }}>
      <Icon size={12} color={color} style={{ marginTop: '2px', flexShrink: 0 }} />
      <div style={{ minWidth: 0 }}>
        <div style={{ color: 'var(--text-secondary)', fontSize: '12px', lineHeight: 1.35 }}>
          {event.label}
        </div>
        {event.detail && (
          <div style={{
            color: 'var(--text-muted)',
            fontSize: '11px',
            fontFamily: '"Geist Mono", monospace',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            maxWidth: '620px',
          }} title={event.detail}>
            {event.detail}
          </div>
        )}
      </div>
    </div>
  );
}
