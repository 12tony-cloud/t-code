import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { getMessageTokenEstimate } from '../utils/tokenStats';

let conversationId = Date.now();

function nextId() {
  // Use crypto.randomUUID for collision-free IDs when available
  try {
    return crypto.randomUUID().replace(/-/g, '').slice(0, 20);
  } catch {
    return String(++conversationId) + '_' + Math.random().toString(36).slice(2, 8);
  }
}

const createConversation = (title = 'New Chat') => ({
  id: nextId(),
  title,
  messages: [],
  createdAt: Date.now(),
  updatedAt: Date.now(),
  modelId: null,
});

const getMonthKey = (timestamp = Date.now()) => {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
};

const normalizeMonthlyUsage = (usage = {}) => (
  Object.fromEntries(
    Object.entries(usage || {}).map(([month, value]) => [
      month,
      {
        total: Number(value?.total || 0),
        byRole: {
          user: Number(value?.byRole?.user || 0),
          assistant: Number(value?.byRole?.assistant || 0),
          tool: Number(value?.byRole?.tool || 0),
          system: Number(value?.byRole?.system || 0),
          other: Number(value?.byRole?.other || 0),
        },
        messageCount: Number(value?.messageCount || 0),
      },
    ])
  )
);

const applyMonthlyDelta = (usage, message, deltaTokens) => {
  if (!message || !deltaTokens) return usage;
  const month = getMonthKey(message.timestamp);
  const role = ['user', 'assistant', 'tool', 'system'].includes(message.role) ? message.role : 'other';
  const current = usage[month] || {
    total: 0,
    byRole: { user: 0, assistant: 0, tool: 0, system: 0, other: 0 },
    messageCount: 0,
  };

  return {
    ...usage,
    [month]: {
      ...current,
      total: Math.max(0, current.total + deltaTokens),
      byRole: {
        ...current.byRole,
        [role]: Math.max(0, (current.byRole[role] || 0) + deltaTokens),
      },
      messageCount: Math.max(0, current.messageCount + (deltaTokens > 0 ? 1 : 0)),
    },
  };
};

const normalizeConversation = (conversation, fallbackIndex = 0) => {
  const now = Date.now();
  return {
    id: String(conversation.id || `imported-${now}-${fallbackIndex}`),
    title: conversation.title || `导入对话 ${fallbackIndex + 1}`,
    messages: Array.isArray(conversation.messages)
      ? conversation.messages.map((message, messageIndex) => ({
          id: String(message.id || `imported-msg-${now}-${fallbackIndex}-${messageIndex}`),
          role: message.role || 'assistant',
          content: message.content || '',
          ...(message.apiContent ? { apiContent: message.apiContent } : {}),
          ...(message.references ? { references: message.references } : {}),
          timestamp: message.timestamp || now,
          ...(message.toolCall ? { toolCall: message.toolCall } : {}),
          ...(message.toolCalls ? { toolCalls: message.toolCalls } : {}),
        }))
      : [],
    createdAt: conversation.createdAt || now,
    updatedAt: conversation.updatedAt || now,
    modelId: conversation.modelId || null,
  };
};

export const useChatStore = create(
  persist(
    (set, get) => ({
      conversations: [],
      activeConversationId: null,
      isStreaming: false,
      abortController: null,
      thinkingState: null,
      monthlyTokenUsage: {},
      sessionCompleted: false,      // True when the last streaming session finished
      sessionSummary: null,         // { toolCount, hasError, totalDuration }
      sessionToolMsgIds: [],        // Tool message IDs in current session
      showAllDetails: true,         // User toggle for expanding all collapsed session content

      // Initialize — create welcome conv if none exist
      init: () => {
        const { conversations } = get();
        if (conversations.length === 0) {
          const welcome = createConversation('欢迎使用');
          welcome.messages.push({
            id: 'welcome-msg',
            role: 'assistant',
            content:
              '# 欢迎使用 T Code！🚀\n\n一个支持**多 LLM 提供商**的通用 AI 代理工具。\n\n## 快速开始\n\n1. **配置 API 密钥** — 点击上方的 **密钥** 按钮添加至少一个提供商的 API 密钥\n2. **选择模型** — 使用模型选择器选择提供商和模型\n3. **开始对话** — 在下方输入消息并按 Enter 发送\n\n## 支持的提供商\n\n| 提供商 | 模型 |\n|--------|------|\n| OpenAI | GPT-4o, o1, GPT-4 Turbo |\n| Anthropic | Claude Sonnet 4, Opus 4 |\n| DeepSeek | V3, R1 |\n| Google | Gemini 2.5 Pro |\n| 通义千问 | Qwen-Max, Qwen-Plus |\n| 智谱GLM | GLM-4, GLM-4 Flash |\n| 月之暗面 | Moonshot v1 |\n\n> **隐私说明**：您的 API 密钥仅存储在本地浏览器中，绝不会发送到任何第三方服务器。',
            timestamp: Date.now(),
          });
          set({
            conversations: [welcome],
            activeConversationId: welcome.id,
          });
        } else if (!get().activeConversationId) {
          set({ activeConversationId: conversations[0].id });
        }
      },

      // Conversations
      createConversation: (title) => {
        const conv = createConversation(title);
        set((s) => ({
          conversations: [conv, ...s.conversations],
          activeConversationId: conv.id,
        }));
        return conv;
      },

      deleteConversation: (id) => {
        set((s) => {
          const filtered = s.conversations.filter((c) => c.id !== id);
          const newActive =
            s.activeConversationId === id
              ? filtered[0]?.id || null
              : s.activeConversationId;
          return { conversations: filtered, activeConversationId: newActive };
        });
      },

      replaceConversations: (conversations) => {
        const normalized = conversations.map(normalizeConversation);
        if (normalized.length === 0) {
          const conv = createConversation('新对话');
          set({ conversations: [conv], activeConversationId: conv.id });
          return;
        }
        set({ conversations: normalized, activeConversationId: normalized[0].id });
      },

      clearConversations: () => {
        const conv = createConversation('新对话');
        set({ conversations: [conv], activeConversationId: conv.id });
      },

      setActiveConversation: (id) => set({ activeConversationId: id }),

      renameConversation: (id, title) => {
        set((s) => ({
          conversations: s.conversations.map((c) =>
            c.id === id ? { ...c, title, updatedAt: Date.now() } : c
          ),
        }));
      },

      // Messages
      addMessage: (conversationId, message) => {
        set((s) => {
          const idx = s.conversations.findIndex((c) => c.id === conversationId);
          if (idx === -1) return s;
          const conv = s.conversations[idx];
          const updated = { ...conv, messages: [...conv.messages, message], updatedAt: Date.now() };
          const conversations = [...s.conversations];
          conversations[idx] = updated;
          return { conversations, monthlyTokenUsage: applyMonthlyDelta(s.monthlyTokenUsage, message, getMessageTokenEstimate(message)) };
        });
      },

      updateMessage: (conversationId, messageId, updates) => {
        set((s) => {
          const convIdx = s.conversations.findIndex((c) => c.id === conversationId);
          if (convIdx === -1) return s;
          const conv = s.conversations[convIdx];
          const msgIdx = conv.messages.findIndex((m) => m.id === messageId);
          if (msgIdx === -1) return s;

          // Index-based update: avoids O(N) nested .map() on every streaming chunk
          const previous = conv.messages[msgIdx];
          const next = { ...previous, ...updates };
          const messages = [...conv.messages];
          messages[msgIdx] = next;
          const updatedConv = { ...conv, messages, updatedAt: Date.now() };
          const conversations = [...s.conversations];
          conversations[convIdx] = updatedConv;

          return {
            conversations,
            monthlyTokenUsage: applyMonthlyDelta(
              s.monthlyTokenUsage,
              next,
              getMessageTokenEstimate(next) - getMessageTokenEstimate(previous)
            ),
          };
        });
      },

      appendToLastMessage: (conversationId, content) => {
        set((s) => {
          const idx = s.conversations.findIndex((c) => c.id === conversationId);
          if (idx === -1) return s;
          const conv = s.conversations[idx];
          const msgs = [...conv.messages];
          if (msgs.length > 0) {
            const lastIdx = msgs.length - 1;
            msgs[lastIdx] = { ...msgs[lastIdx], content: (msgs[lastIdx].content || '') + content };
          }
          const updatedConv = { ...conv, messages: msgs, updatedAt: Date.now() };
          const conversations = [...s.conversations];
          conversations[idx] = updatedConv;
          return { conversations };
        });
      },

      // Streaming
      setStreaming: (isStreaming, controller = null) => {
        if (isStreaming) {
          // Starting new streaming session — reset state
          set({ isStreaming, abortController: controller, sessionCompleted: false, sessionSummary: null, sessionToolMsgIds: [], showAllDetails: true });
        } else {
          set({ isStreaming, abortController: controller });
        }
      },

      setThinkingState: (updates) =>
        set((s) => ({
          thinkingState: {
            ...(s.thinkingState || {}),
            ...updates,
            events: updates.events || s.thinkingState?.events || [],
            updatedAt: Date.now(),
          },
        })),

      addThinkingEvent: (event) =>
        set((s) => {
          const current = s.thinkingState || {};
          const events = [...(current.events || []), { id: `evt-${Date.now()}`, ...event }];
          return {
            thinkingState: {
              ...current,
              events: events.slice(-20), // Keep last 20 events (was 8 — complex tasks need more history)
              updatedAt: Date.now(),
            },
          };
        }),

      clearThinkingState: () => set({ thinkingState: null }),

      // === Session tracking for secondary collapse ===
      setSessionCompleted: (summary) =>
        set((s) => ({ sessionCompleted: true, sessionSummary: { toolCount: 0, hasError: false, totalDuration: 0, ...summary, }, showAllDetails: false })),

      addSessionToolMsgId: (msgId) =>
        set((s) => ({ sessionToolMsgIds: [...s.sessionToolMsgIds, msgId] })),

      toggleShowAllDetails: () =>
        set((s) => ({ showAllDetails: !s.showAllDetails })),

      stopStreaming: () => {
        const { abortController } = get();
        if (abortController) abortController.abort();
        set({ isStreaming: false, abortController: null, thinkingState: null });
      },

      // Auto-rename from first message
      autoRename: (conversationId, firstMessage) => {
        const title =
          firstMessage.slice(0, 40) +
          (firstMessage.length > 40 ? '...' : '');
        get().renameConversation(conversationId, title);
      },

      // Export
      exportConversation: (id, format = 'markdown') => {
        const conv = get().conversations.find((c) => c.id === id);
        if (!conv) return '';

        if (format === 'json') {
          return JSON.stringify(
            {
              title: conv.title,
              createdAt: conv.createdAt,
              messages: conv.messages.map((m) => ({
                role: m.role,
                content: m.content,
                ...(m.references ? { references: m.references } : {}),
                timestamp: m.timestamp,
              })),
            },
            null,
            2
          );
        }

        // Markdown
        let md = `# ${conv.title}\n\n`;
        md += `*Exported from T Code*\n\n---\n\n`;
        conv.messages.forEach((m) => {
          const label = m.role === 'user' ? '**You**' : '**T Code**';
          md += `${label}\n\n`;
          if (m.references?.length) {
            md += `> 引用内容：${m.references.length} 项\n\n`;
          }
          md += `${m.content}\n\n---\n\n`;
        });
        return md;
      },

      // Store-based selectors (replaces standalone helper functions)
      // Note: getActiveConversation returns a new object each call.
      // For React components, prefer using the activeConversation derived pattern
      // or memoize the result in the consumer via useMemo with stable deps.
      getActiveConversation: () => {
        const s = get();
        return s.conversations.find((c) => c.id === s.activeConversationId) || null;
      },

      getConversationMessages: (id) => {
        const s = get();
        return s.conversations.find((c) => c.id === id)?.messages || [];
      },
    }),
    {
      name: 't-code-chat-store',
      partialize: (state) => ({
        conversations: state.conversations.map((c) => ({
          ...c,
          messages: c.messages.slice(-100), // keep last 100 messages
        })),
        activeConversationId: state.activeConversationId,
        monthlyTokenUsage: state.monthlyTokenUsage,
      }),
      merge: (persisted, current) => {
        // Defensive merge — handle corrupted/malformed persisted data gracefully
        try {
          if (!persisted || typeof persisted !== 'object') return { ...current };
          return {
            ...current,
            ...(persisted || {}),
            monthlyTokenUsage: normalizeMonthlyUsage(persisted?.monthlyTokenUsage),
          };
        } catch (err) {
          console.warn('[chatStore] Merge failed, using current state:', err);
          return { ...current };
        }
      },
    }
  )
);
