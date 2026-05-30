import { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import { ChevronDown } from 'lucide-react';
import { useChatStore } from '../../stores/chatStore';
import { useUIStore } from '../../stores/uiStore';
import MessageBubble from './MessageBubble';
import ThinkingIndicator from './ThinkingIndicator';
import MessageInput from './MessageInput';

/** Throttle helper: ensures fn runs at most once per intervalMs */
function useThrottleCallback(fn, deps, intervalMs = 80) {
  const lastRunRef = useRef(0);
  return useCallback((...args) => {
    const now = performance.now();
    if (now - lastRunRef.current >= intervalMs) {
      lastRunRef.current = now;
      return fn(...args);
    }
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
}

export default function ChatContainer() {
  const { isStreaming, getActiveConversation } = useChatStore();
  const { chatSettings } = useUIStore();
  const autoScrollEnabled = chatSettings?.autoScroll !== false;
  const conversation = getActiveConversation();
  const messagesEndRef = useRef(null);
  const containerRef = useRef(null);

  const messages = conversation?.messages || [];

  // Group assistant messages with their subsequent tool messages
  const renderMessages = useMemo(() => {
    const result = [];
    let i = 0;
    while (i < messages.length) {
      const msg = messages[i];
      if (msg.role === 'assistant' && msg.toolCalls && msg.toolCalls.length > 0) {
        const toolResults = [];
        let j = i + 1;
        while (j < messages.length && messages[j].role === 'tool') {
          toolResults.push(messages[j]);
          j++;
        }
        if (toolResults.length > 0) {
          result.push({ ...msg, toolResults });
          i = j;
          continue;
        }
      }
      result.push(msg);
      i++;
    }
    return result;
  }, [messages]);

  // Smart scroll state
  const [userScrolledUp, setUserScrolledUp] = useState(false);
  const prevMessageCount = useRef(messages.length);
  const isNearBottom = useRef(true);
  // Track whether user has manually scrolled up since last auto-scroll trigger
  const userManuallyScrolledRef = useRef(false);

  // Check if user is near bottom of scroll
  const checkNearBottom = useCallback(() => {
    const el = containerRef.current;
    if (!el) return true;
    const threshold = 80; // px from bottom considered "near"
    return el.scrollHeight - el.scrollTop - el.clientHeight < threshold;
  }, []);

  // Check if user is within one viewport of the bottom
  const isWithinOneViewport = useCallback(() => {
    const el = containerRef.current;
    if (!el) return true;
    return el.scrollHeight - el.scrollTop - el.clientHeight < el.clientHeight;
  }, []);

  // Handle user scroll - let them freely browse
  const handleScroll = useCallback(() => {
    const nearBottom = checkNearBottom();
    isNearBottom.current = nearBottom;
    if (!nearBottom) {
      setUserScrolledUp(true);
      userManuallyScrolledRef.current = true;
    } else {
      setUserScrolledUp(false);
      userManuallyScrolledRef.current = false;
    }
  }, [checkNearBottom]);

  // Smart auto-scroll with throttle during streaming (prevents high-frequency reflow)
  const scrollToBottom = useCallback((behavior = 'auto') => {
    const el = containerRef.current;
    if (!el) return;
    // Direct scrollTop assignment is cheaper than scrollIntoView (no element lookup)
    el.scrollTop = el.scrollHeight - el.clientHeight;
  }, []);

  const throttledScrollToBottom = useThrottleCallback(scrollToBottom, [scrollToBottom], isStreaming ? 80 : 0);

  // On mount or conversation switch, scroll directly to bottom (no animation)
  useEffect(() => {
    if (containerRef.current && messages.length > 0) {
      scrollToBottom('auto');
      isNearBottom.current = true;
      setUserScrolledUp(false);
      userManuallyScrolledRef.current = false;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversation?.id]);

  useEffect(() => {
    const newCount = messages.length;
    const hadNewMessage = prevMessageCount.current !== newCount;

    // New streaming started → force scroll to bottom once
    if (isStreaming && hadNewMessage) {
      const lastMsg = messages[messages.length - 1];
      if (lastMsg && lastMsg.role === 'assistant' && !lastMsg.content) {
        scrollToBottom('auto');
        requestAnimationFrame(() => setUserScrolledUp(false));
        isNearBottom.current = true;
        userManuallyScrolledRef.current = false;
      }
    }

    // Auto-scroll logic based on chatSettings.autoScroll:
    // - ON (default): always auto-scroll on new messages, but respect user manual scroll
    // - OFF: only auto-scroll if user is within one viewport of bottom
    if (hadNewMessage && !isStreaming) {
      if (autoScrollEnabled) {
        // Mode ①: Always scroll to new content, but if user manually scrolled up,
        // show the FAB and let them stay there until they click it or scroll back down
        if (!userManuallyScrolledRef.current) {
          requestAnimationFrame(() => { messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }); });
        }
      } else {
        // Mode ②: Only scroll if user is within one viewport of the bottom
        if (isWithinOneViewport()) {
          requestAnimationFrame(() => { messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }); });
        }
      }
    }

    // During streaming, scroll if user hasn't scrolled up
    if (isStreaming && (isNearBottom.current || !userScrolledUp)) {
      throttledScrollToBottom();
    }

    prevMessageCount.current = newCount;
  }, [messages, isStreaming, userScrolledUp, scrollToBottom, throttledScrollToBottom, autoScrollEnabled, isWithinOneViewport]);

  // When streaming stops, reset scroll state
  useEffect(() => {
    if (!isStreaming) {
      // Auto-scroll to bottom when streaming completes
      if (autoScrollEnabled && !userManuallyScrolledRef.current) {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }
    }
  }, [isStreaming, autoScrollEnabled]);

  const handleScrollToBottom = () => {
    scrollToBottom('smooth');
    setUserScrolledUp(false);
    isNearBottom.current = true;
    userManuallyScrolledRef.current = false;
  };

  if (!conversation) {
    return (
      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--text-muted)',
          fontSize: '14px',
        }}
      >
        <div
          style={{
            fontSize: '48px',
            marginBottom: '16px',
            background: 'linear-gradient(135deg, #0066FF, #00FF9D)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            backgroundClip: 'text',
            fontWeight: 700,
            letterSpacing: '4px',
          }}
        >
          T CODE
        </div>
        <p>新建对话开始使用</p>
      </div>
    );
  }

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, position: 'relative' }}>
      {/* Messages area */}
      <div
        ref={containerRef}
        onScroll={handleScroll}
        style={{
          flex: 1,
          overflow: 'auto',
          padding: '12px 16px 8px',
        }}
      >
        {messages.length === 0 && (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'flex-start',
              paddingTop: '80px',
              color: 'var(--text-muted)',
              fontSize: '14px',
              gap: '12px',
            }}
          >
            <div
              style={{
                fontSize: '36px',
                fontWeight: 700,
                background: 'linear-gradient(135deg, #0066FF, #00FF9D)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                backgroundClip: 'text',
                letterSpacing: '3px',
              }}
            >
              T CODE
            </div>
            <p>在下方输入消息开始对话</p>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
              Enter 发送，Shift+Enter 换行
            </p>
          </div>
        )}

        {renderMessages.map((msg) => (
          <MessageBubble key={msg.id} message={msg} />
        ))}

        {/* Live thinking process */}
        <ThinkingIndicator />

        <div ref={messagesEndRef} />
      </div>

      {/* Scroll-to-bottom FAB */}
      {userScrolledUp && (
        <button
          onClick={handleScrollToBottom}
          style={{
            position: 'absolute',
            bottom: '80px',
            right: '20px',
            width: '36px',
            height: '36px',
            borderRadius: '50%',
            background: 'var(--bg-card)',
            backdropFilter: 'blur(12px)',
            border: '1px solid var(--border-default)',
            color: 'var(--accent-primary)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 4px 16px rgba(0,0,0,0.4)',
            zIndex: 50,
            transition: 'all var(--transition-fast)',
            animation: 'fadeIn 0.2s ease',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.transform = 'scale(1.1)';
            e.currentTarget.style.boxShadow = '0 6px 20px rgba(0,102,255,0.3)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.transform = 'scale(1)';
            e.currentTarget.style.boxShadow = '0 4px 16px rgba(0,0,0,0.4)';
          }}
          title="滚动到最新"
        >
          <ChevronDown size={18} />
        </button>
      )}

      {/* Input area */}
      <MessageInput />
    </div>
  );
}
