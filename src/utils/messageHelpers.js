/**
 * Message construction utilities for T Code chat.
 * Extracted from MessageInput.jsx — handles ID generation,
 * API message conversion, and multimodal content building.
 */

export function createMessageId(prefix = 'msg', suffix = '') {
  try {
    const uuid = crypto.randomUUID();
    return `${prefix}_${uuid.replace(/-/g, '').slice(0, 16)}${suffix}`;
  } catch {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }
}

export function createToolMessageId() {
  try {
    return `msg_tool_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  } catch {
    return `msg_tool_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  }
}

export function createTimestamp() {
  return Date.now();
}

export function toApiToolCalls(toolCalls) {
  return toolCalls.map((tc) => ({
    id: tc.id,
    type: 'function',
    function: {
      name: tc.name,
      arguments: JSON.stringify(tc.arguments ?? {}),
    },
  }));
}

export function toApiMessage(message, options = {}) {
  if (
    options.supportsVision &&
    message.role === 'user' &&
    message.references?.some((ref) => ref.type === 'image')
  ) {
    return {
      role: 'user',
      content: buildMultimodalUserContent(
        message.apiContent || message.content || '',
        message.references
      ),
    };
  }

  if (message.role === 'assistant') {
    const base = {
      role: 'assistant',
      content: message.content || null,
    };
    if (message.reasoningContent) {
      base.reasoning_content = message.reasoningContent;
    }
    if (message.toolCalls?.length) {
      base.tool_calls = message.toolCalls;
    }
    return base;
  }

  return {
    role: message.role,
    content: message.apiContent || message.content || '',
  };
}

export function buildMultimodalUserContent(text, references = []) {
  const content = [{ type: 'text', text: String(text || '') }];
  references
    .filter((ref) => ref.type === 'image' && ref.content)
    .forEach((ref) => {
      content.push({
        type: 'image_url',
        image_url: {
          url: ref.content,
          detail: ref.meta?.detail || 'auto',
        },
      });
    });
  return content;
}

/**
 * Build a clean API-compatible message array from a conversation.
 * Handles tool call pairing and orphan cleanup.
 */
export function buildApiMessagesFromConversation(messages, options = {}) {
  const apiMessages = [];
  const pendingToolCallIds = [];

  for (const message of messages) {
    if (message.role === 'tool') {
      const toolCallId = message.toolCall?.id;
      const pendingIndex = pendingToolCallIds.indexOf(toolCallId);

      if (!toolCallId || pendingIndex === -1) {
        continue;
      }

      apiMessages.push({
        role: 'tool',
        tool_call_id: toolCallId,
        content: message.content || '',
      });
      pendingToolCallIds.splice(pendingIndex, 1);
      continue;
    }

    if (pendingToolCallIds.length > 0) {
      while (apiMessages.at(-1)?.role === 'tool') {
        apiMessages.pop();
      }
      if (apiMessages.at(-1)?.role === 'assistant' && apiMessages.at(-1)?.tool_calls) {
        apiMessages.pop();
      }
      pendingToolCallIds.length = 0;
    }

    const apiMessage = toApiMessage(message, options);
    apiMessages.push(apiMessage);

    if (apiMessage.role === 'assistant' && apiMessage.tool_calls?.length) {
      pendingToolCallIds.push(
        ...apiMessage.tool_calls.map((tc) => tc.id).filter(Boolean)
      );
    }
  }

  if (pendingToolCallIds.length > 0) {
    while (apiMessages.at(-1)?.role === 'tool') {
      apiMessages.pop();
    }
    if (apiMessages.at(-1)?.role === 'assistant' && apiMessages.at(-1)?.tool_calls) {
      apiMessages.pop();
    }
  }

  return apiMessages;
}

/**
 * Build a system prompt from tool descriptions, deferred tool reference,
 * and skill instructions. Cached for performance.
 */
let _promptCache = { key: null, result: null };

export function buildSystemPrompt(toolDescriptions, deferredRef, skillInstructions) {
  const cacheKey = JSON.stringify({ toolDescriptions, deferredRef, skillInstructions });
  if (_promptCache.key === cacheKey && _promptCache.result) {
    return _promptCache.result;
  }

  const parts = [];

  parts.push(`You are T Code, a powerful AI coding assistant.`);
  parts.push(`Current date: ${new Date().toISOString().slice(0, 10)}`);

  if (toolDescriptions) {
    parts.push(`\n## Available Tools\n${toolDescriptions}`);
  }

  if (deferredRef) {
    parts.push(`\n${deferredRef}`);
  }

  if (skillInstructions) {
    parts.push(`\n## Skill Instructions\n${skillInstructions}`);
  }

  const result = parts.join('\n');
  _promptCache = { key: cacheKey, result };
  return result;
}

/**
 * Summarize a tool call target for display.
 */
export function summarizeToolTarget(name, args = {}) {
  if (!args || typeof args !== 'object') return String(args || '');
  const path =
    args.path || args.file_path || args.filePath ||
    args.directory || args.cwd || args.url || args.connector_id;
  if (path) return `${name} → ${path}`;
  return `${name} ${Object.keys(args).join(', ')}`;
}

/**
 * Summarize a tool result for display.
 */
export function summarizeToolResult(result) {
  if (!result) return '无返回内容';
  if (!result.success) return result.error || '工具返回失败';
  if (result.stdout) return result.stdout.slice(0, 500);
  if (result.content) return result.content.slice(0, 500);
  if (result.message) return result.message;
  return '执行完成';
}
