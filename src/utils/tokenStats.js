const CJK_RE = /[\u3400-\u9fff\uf900-\ufaff]/g;
const DATA_URL_RE = /data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]+/g;

export function estimateTokens(value = '') {
  const text = String(value || '').replace(DATA_URL_RE, '[image]');
  if (!text.trim()) return 0;

  const cjkCount = (text.match(CJK_RE) || []).length;
  const nonCjkCount = text.replace(CJK_RE, '').length;
  return Math.max(1, Math.ceil(cjkCount * 1.05 + nonCjkCount / 4));
}

export function getMessageTokenEstimate(message = {}) {
  const base = estimateTokens(message.apiContent || message.content || '');
  const imageRefs = (message.references || []).filter((ref) => ref.type === 'image').length;
  return base + imageRefs * 850;
}

export function getMessageTimestamp(message, fallback) {
  return Number(message.timestamp || fallback || Date.now());
}

export function summarizeMessages(messages = []) {
  const byRole = { user: 0, assistant: 0, tool: 0, system: 0, other: 0 };
  let total = 0;

  messages.forEach((message) => {
    const tokens = getMessageTokenEstimate(message);
    total += tokens;
    const role = byRole[message.role] === undefined ? 'other' : message.role;
    byRole[role] += tokens;
  });

  return {
    total,
    byRole,
    messageCount: messages.length,
    average: messages.length ? Math.round(total / messages.length) : 0,
  };
}

export function getConversationTokenStats(conversation) {
  const messages = conversation?.messages || [];
  return {
    id: conversation?.id || '',
    title: conversation?.title || '当前对话',
    ...summarizeMessages(messages),
  };
}

export function getProjectConversations(project, conversations = []) {
  if (!project || project.id === 'default') return conversations;
  const ids = new Set((project.conversationIds || []).map(String));
  return conversations.filter((conversation) => ids.has(String(conversation.id)));
}

export function getProjectTokenStats(project, conversations = []) {
  const projectConversations = getProjectConversations(project, conversations);
  const messages = projectConversations.flatMap((conversation) => conversation.messages || []);
  const summary = summarizeMessages(messages);
  const byConversation = projectConversations
    .map((conversation) => ({
      id: conversation.id,
      title: conversation.title || '未命名对话',
      updatedAt: conversation.updatedAt || conversation.createdAt || 0,
      total: summarizeMessages(conversation.messages || []).total,
    }))
    .filter((item) => item.total > 0)
    .sort((a, b) => b.total - a.total);

  return {
    projectName: project?.name || '全部项目',
    conversationCount: projectConversations.length,
    byConversation,
    ...summary,
  };
}

export function getMonthTokenStats(conversations = [], now = new Date()) {
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const byDay = Array.from({ length: daysInMonth }, (_, index) => ({
    day: index + 1,
    label: `${index + 1}`,
    total: 0,
  }));
  const byRole = { user: 0, assistant: 0, tool: 0, system: 0, other: 0 };
  let total = 0;
  let messageCount = 0;

  conversations.forEach((conversation) => {
    (conversation.messages || []).forEach((message) => {
      const ts = getMessageTimestamp(message, conversation.updatedAt || conversation.createdAt);
      if (ts < monthStart || ts >= nextMonth) return;

      const tokens = getMessageTokenEstimate(message);
      const day = new Date(ts).getDate();
      byDay[day - 1].total += tokens;
      const role = byRole[message.role] === undefined ? 'other' : message.role;
      byRole[role] += tokens;
      total += tokens;
      messageCount += 1;
    });
  });

  return {
    total,
    byRole,
    byDay,
    messageCount,
    activeDays: byDay.filter((day) => day.total > 0).length,
    averagePerDay: daysInMonth ? Math.round(total / daysInMonth) : 0,
  };
}

export function mergePersistedMonthStats(estimatedStats, monthlyUsage = {}, now = new Date()) {
  const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const persisted = monthlyUsage?.[monthKey];
  if (!persisted) return estimatedStats;

  return {
    ...estimatedStats,
    total: Math.max(estimatedStats.total || 0, Number(persisted.total || 0)),
    byRole: {
      user: Math.max(estimatedStats.byRole?.user || 0, Number(persisted.byRole?.user || 0)),
      assistant: Math.max(estimatedStats.byRole?.assistant || 0, Number(persisted.byRole?.assistant || 0)),
      tool: Math.max(estimatedStats.byRole?.tool || 0, Number(persisted.byRole?.tool || 0)),
      system: Math.max(estimatedStats.byRole?.system || 0, Number(persisted.byRole?.system || 0)),
      other: Math.max(estimatedStats.byRole?.other || 0, Number(persisted.byRole?.other || 0)),
    },
    messageCount: Math.max(estimatedStats.messageCount || 0, Number(persisted.messageCount || 0)),
  };
}

export function formatTokenCount(value = 0) {
  const n = Number(value) || 0;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 10_000) return `${Math.round(n / 1000)}K`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return String(n);
}
