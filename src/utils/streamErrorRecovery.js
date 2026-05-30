/**
 * Stream error recovery utilities.
 * Handles LLM API call failures with automatic retry and user feedback.
 */

/** Error classification for better UX feedback */
export function classifyStreamError(error) {
  const msg = String(error?.message || error || '');
  const code = error?.code || '';

  if (code === 'ECONNREFUSED' || msg.includes('ECONNREFUSED') || msg.includes('Connection refused')) {
    return {
      type: 'connection_refused',
      userMessage: '无法连接到 API 服务器。请检查网络连接或 API Base URL 配置。',
      retryable: true,
      retryDelay: 3000,
    };
  }

  if (code === 'ENOTFOUND' || msg.includes('ENOTFOUND') || msg.includes('getaddrinfo')) {
    return {
      type: 'dns_failed',
      userMessage: '无法解析 API 域名。请检查 DNS 设置或网络连接。',
      retryable: true,
      retryDelay: 3000,
    };
  }

  if (code === 'ETIMEDOUT' || code === 'ECONNRESET' || msg.includes('timeout') || msg.includes('timed out')) {
    return {
      type: 'timeout',
      userMessage: 'API 请求超时。服务器可能繁忙，请稍后重试。',
      retryable: true,
      retryDelay: 2000,
    };
  }

  if (msg.includes('certificate') || msg.includes('TLS') || msg.includes('SSL')) {
    return {
      type: 'tls_error',
      userMessage: 'TLS/SSL 证书验证失败。请检查系统时间或代理设置。',
      retryable: false,
    };
  }

  if (msg.includes('401') || msg.includes('Unauthorized') || msg.includes('Invalid API key')) {
    return {
      type: 'auth_error',
      userMessage: 'API 密钥无效或已过期。请在设置中更新 API 密钥。',
      retryable: false,
    };
  }

  if (msg.includes('429') || msg.includes('Too Many Requests') || msg.includes('rate limit')) {
    return {
      type: 'rate_limit',
      userMessage: 'API 请求频率过高，已达到速率限制。请等待几秒后重试。',
      retryable: true,
      retryDelay: 5000,
    };
  }

  if (msg.includes('500') || msg.includes('502') || msg.includes('503') || msg.includes('Server Error')) {
    return {
      type: 'server_error',
      userMessage: 'API 服务器内部错误。请稍后重试。',
      retryable: true,
      retryDelay: 3000,
    };
  }

  if (error?.name === 'AbortError') {
    return {
      type: 'aborted',
      userMessage: '请求已被取消。',
      retryable: false,
    };
  }

  return {
    type: 'unknown',
    userMessage: `请求失败: ${msg.slice(0, 150)}`,
    retryable: true,
    retryDelay: 3000,
  };
}

/**
 * Retry a streaming API call with exponential backoff.
 * @param {Function} streamFn - Function that returns an async generator
 * @param {object} options
 * @param {number} options.maxRetries - Maximum retry attempts (default 2)
 * @param {number} options.baseDelay - Base delay in ms (default 2000)
 * @returns {AsyncGenerator} Yields { type: 'chunk' | 'error' | 'retry' }
 */
export async function* withRetry(streamFn, options = {}) {
  const { maxRetries = 2, baseDelay = 2000 } = options;
  let lastError = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (attempt > 0) {
      const classified = classifyStreamError(lastError);
      if (!classified.retryable) {
        yield { type: 'error', error: classified, attempt };
        return;
      }
      const delay = classified.retryDelay || (baseDelay * Math.pow(2, attempt - 1));
      yield { type: 'retry', attempt, delay, error: classified };
      await new Promise((r) => setTimeout(r, delay));
    }

    try {
      const stream = streamFn();
      for await (const chunk of stream) {
        yield { type: 'chunk', data: chunk };
      }
      return; // Success
    } catch (err) {
      lastError = err;
      if (attempt === maxRetries) {
        yield { type: 'error', error: classifyStreamError(err), attempt, final: true };
      }
    }
  }
}

/**
 * Find conversations by fuzzy text search across titles and message content.
 * @param {Array} conversations - Array of conversation objects
 * @param {string} query - Search query
 * @param {object} options
 * @param {number} options.maxResults - Max results (default 10)
 * @returns {Array} Ranked search results
 */
export function searchConversations(conversations, query, options = {}) {
  const { maxResults = 10 } = options;
  const q = (query || '').toLowerCase().trim();
  if (!q) return conversations.slice(0, maxResults);

  const scored = conversations.map((conv) => {
    let score = 0;
    const title = (conv.title || '').toLowerCase();
    const messages = conv.messages || [];

    // Title exact match
    if (title.includes(q)) {
      score += 100;
      if (title === q) score += 50;
    }

    // Title word match
    const titleWords = title.split(/\s+/);
    const queryWords = q.split(/\s+/);
    queryWords.forEach((qw) => {
      if (titleWords.some((tw) => tw.includes(qw))) score += 30;
    });

    // Message content match
    const messageText = messages
      .map((m) => (m.content || '').toLowerCase())
      .join(' ');
    if (messageText.includes(q)) {
      score += 20;
    }

    // Recent conversations get a slight boost
    const hoursSinceUpdate = (Date.now() - (conv.updatedAt || conv.createdAt || 0)) / (1000 * 60 * 60);
    if (hoursSinceUpdate < 24) score += 10;

    return { conversation: conv, score };
  });

  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxResults)
    .map((s) => s.conversation);
}

/**
 * Format a duration in seconds for display.
 */
export function formatSessionDuration(startTime, endTime) {
  const durationMs = (endTime || Date.now()) - startTime;
  const seconds = Math.floor(durationMs / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  if (minutes < 60) return `${minutes}m ${remainingSeconds}s`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ${minutes % 60}m`;
}
