import { PROVIDERS, normalizeApiModelId, useModelStore } from '../stores/modelStore';

// Message format for all providers
// { role: 'system' | 'user' | 'assistant', content: string | OpenAI multimodal content[] }

const LLM_PROXY_ENDPOINT = '/api/llm/proxy';

async function fetchThroughLocalProxy(url, options = {}) {
  const headers = {};
  for (const [key, value] of Object.entries(options.headers || {})) {
    if (value !== undefined && value !== null) {
      headers[key] = value;
    }
  }

  return fetch(LLM_PROXY_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      url,
      method: options.method || 'POST',
      headers,
      body: options.body || '',
    }),
    signal: options.signal,
  });
}

export async function* streamChat(providerId, modelId, messages, options = {}) {
  // Check built-in first, then custom providers from store
  let provider = PROVIDERS[providerId];
  let modelConfig = null;
  try {
    const state = useModelStore.getState();
    provider = state.getProviderConfig(providerId) || provider;
    const providerHint = `${providerId} ${provider?.name || ''} ${provider?.apiBase || ''}`;
    const normalizedModelId = normalizeApiModelId(providerHint, modelId);
    const modelMatches = (model) => {
      const normalizedName = normalizeApiModelId(providerHint, model.name);
      return (
        model.id === modelId ||
        model.id === normalizedModelId ||
        model.sourceModelId === modelId ||
        model.sourceModelId === normalizedModelId ||
        model.name === modelId ||
        normalizedName === normalizedModelId
      );
    };
    modelConfig = provider?.models?.find(modelMatches) || null;
    if (provider && modelConfig?.apiBase) {
      provider = { ...provider, apiBase: modelConfig.apiBase };
    }
  } catch {
    // Ignore import errors and fall back to static built-ins.
  }
  if (!provider) throw new Error(`未知提供商: ${providerId}`);

  const tools = options.tools || null;
  // Always normalize the model ID to ensure correct API format (e.g. "DeepSeek-V4pro" → "deepseek-v4-pro")
  const requestModelId = normalizeApiModelId(`${providerId} ${provider.name || ''} ${provider.apiBase || ''}`, modelConfig?.id || modelId);

  const supportsVision = Boolean(
    modelConfig?.capabilities?.vision ??
    provider?.capabilities?.vision ??
    false
  );

  const streamOptions = { ...options, tools, supportsVision, modelConfig, provider };

  switch (providerId) {
    case 'openai':
    case 'deepseek':
    case 'qwen':
    case 'moonshot':
      yield* streamOpenAICompatible(provider, requestModelId, messages, streamOptions);
      break;
    case 'anthropic':
      yield* streamAnthropic(provider, requestModelId, messages, streamOptions);
      break;
    case 'google':
      yield* streamGoogle(provider, requestModelId, messages, streamOptions);
      break;
    case 'zhipu':
      yield* streamZhipu(provider, requestModelId, messages, streamOptions);
      break;
    default:
      yield* streamOpenAICompatible(provider, requestModelId, messages, streamOptions);
  }
}

// Convert T Code tools to OpenAI tool format
function toOpenAITools(tools) {
  if (!tools || tools.length === 0) return undefined;
  return tools.map((tool) => ({
    type: 'function',
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.inputSchema,
    },
  }));
}

function contentToText(content) {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return content ? String(content) : '';
  return content
    .map((part) => {
      if (part.type === 'text') return part.text || '';
      if (part.type === 'image_url') return `[图片: ${part.image_url?.url || '已附加'}]`;
      return '';
    })
    .filter(Boolean)
    .join('\n');
}

function openAIContentToAnthropic(content) {
  if (!Array.isArray(content)) return content || '';
  return content.map((part) => {
    if (part.type === 'text') {
      return { type: 'text', text: part.text || '' };
    }
    if (part.type === 'image_url') {
      const url = part.image_url?.url || '';
      const match = url.match(/^data:([^;]+);base64,(.+)$/);
      if (match) {
        return {
          type: 'image',
          source: {
            type: 'base64',
            media_type: match[1],
            data: match[2],
          },
        };
      }
      return { type: 'text', text: `[图片链接] ${url}` };
    }
    return { type: 'text', text: '' };
  });
}

function openAIContentToGeminiParts(content) {
  if (!Array.isArray(content)) return [{ text: content || '' }];
  return content.map((part) => {
    if (part.type === 'text') return { text: part.text || '' };
    if (part.type === 'image_url') {
      const url = part.image_url?.url || '';
      const match = url.match(/^data:([^;]+);base64,(.+)$/);
      if (match) {
        return {
          inlineData: {
            mimeType: match[1],
            data: match[2],
          },
        };
      }
      return { text: `[图片链接] ${url}` };
    }
    return { text: '' };
  });
}

// OpenAI-compatible streaming with tool calling support
async function* streamOpenAICompatible(provider, modelId, messages, options) {
  const { apiKey, temperature = 0.7, maxTokens = 8192, tools, supportsVision = false } = options;

  // When supportsVision=true: preserve image_url parts for vision-capable OpenAI-compatible APIs
  // When supportsVision=false: strip image parts, keep only text (fallback for non-vision models)
  const filteredMessages = messages.map((msg) => {
    if (Array.isArray(msg.content)) {
      if (supportsVision) {
        // Keep both text and image_url parts — OpenAI-compatible APIs with vision support
        // use the same { type: 'text', text: '...' } and { type: 'image_url', image_url: {...} } format
        return msg;
      }
      // Strip image parts for non-vision models
      const textParts = msg.content
        .filter((part) => part.type === 'text')
        .map((part) => part.text || '')
        .filter(Boolean);
      return { ...msg, content: textParts.join('\n') || '' };
    }
    return msg;
  });

  const body = {
    model: modelId,
    messages: filteredMessages,
    temperature,
    max_tokens: maxTokens,
    stream: true,
  };

  // Add tools if provided
  const openaiTools = toOpenAITools(tools);
  if (openaiTools) {
    body.tools = openaiTools;
  }

  const headers = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${apiKey}`,
  };

  const response = await fetchThroughLocalProxy(`${provider.apiBase}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: options.signal,
  });

  if (!response.ok) {
    const errText = await response.text();
    // Try to parse backend JSON error for better diagnostics
    let errDetail = errText;
    let suggestion = '';
    try {
      const parsed = JSON.parse(errText);
      if (parsed.error) errDetail = parsed.error;
      if (parsed.suggestion) suggestion = parsed.suggestion;
    } catch {}

    // Log detailed request info when API format error occurs
    if (response.status === 400) {
      try {
        const debugInfo = filteredMessages.map((m, i) => ({
          idx: i,
          role: m.role,
          ctype: typeof m.content,
          isArr: Array.isArray(m.content),
          ctypes: Array.isArray(m.content) ? m.content.map(p => p.type) : [],
          preview: typeof m.content === 'string'
            ? m.content.substring(0, 60)
            : Array.isArray(m.content)
              ? `[${m.content.length} parts: ${m.content.map(p => p.type).join(', ')}]`
              : String(m.content).substring(0, 60),
        }));
        console.error(`[API 400] model=${body.model}, supportsVision=${options.supportsVision}`);
        console.error(`[API 400] Messages debug:`, JSON.stringify(debugInfo, null, 2));
      } catch (logErr) {}
    }

    // Build a user-friendly error with context
    const providerName = provider?.name || providerId;
    const targetUrl = provider?.apiBase || 'unknown';
    const context = `[${providerName} / ${modelId}] ${targetUrl}`;

    let friendly = `API Error (${response.status}): ${errDetail}`;
    if (response.status === 401) {
      friendly = `API 认证失败 (401): ${providerName} 拒绝了请求。\n请检查 ${providerName} 的 API 密钥是否正确。`;
    } else if (response.status === 404) {
      friendly = `API 端点不存在 (404): 模型 "${modelId}" 可能不存在，或 ${providerName} 的 API Base URL 已变更。`;
    } else if (response.status === 429) {
      friendly = `API 速率限制 (429): ${providerName} 请求过于频繁，请稍后再试。`;
    } else if (response.status === 502) {
      friendly = `代理连接失败 (502): 后端无法连接到 ${providerName} (${targetUrl})。\n${suggestion || '请检查网络连接、API Base URL 是否正确，或该服务商是否可用。'}`;
    } else if (response.status === 503 || response.status === 504) {
      friendly = `服务商暂不可用 (${response.status}): ${providerName} 服务暂时过载或维护中，请稍后再试。`;
    }

    throw new Error(`${friendly}\n\n诊断信息: ${context}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let toolCallBuffer = {};
  let reasoningBuffer = ''; // Accumulate reasoning_content

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      
      // Handle both "data: " (with space) and "data:" (no space)
      if (!trimmed.startsWith('data:')) continue;
      const data = trimmed.slice(5).trim(); // Remove "data:" prefix and trim
      if (data === '[DONE]') return;

      try {
        const parsed = JSON.parse(data);
        const choice = parsed.choices?.[0];
        if (!choice) continue;

        const delta = choice.delta || {};

        // Reasoning content (DeepSeek thinking mode)
        if (delta.reasoning_content !== undefined) {
          reasoningBuffer += delta.reasoning_content || '';
          yield { type: 'reasoning', content: delta.reasoning_content || '' };
        }

        // Text content
        if (delta.content) {
          yield { type: 'text', content: delta.content };
        }

        // Tool calls (accumulate across chunks)
        if (delta.tool_calls) {
          for (const tc of delta.tool_calls) {
            const idx = tc.index;
            if (!toolCallBuffer[idx]) {
              toolCallBuffer[idx] = {
                id: tc.id || '',
                type: 'function',
                function: { name: '', arguments: '' },
              };
            }
            if (tc.id) toolCallBuffer[idx].id = tc.id;
            if (tc.function?.name) toolCallBuffer[idx].function.name += tc.function.name;
            if (tc.function?.arguments) toolCallBuffer[idx].function.arguments += tc.function.arguments;
          }
        }

        // Finish reason
        if (choice.finish_reason) {
          // Flush accumulated tool calls
          const calls = Object.values(toolCallBuffer);
          if (choice.finish_reason === 'tool_calls' && calls.length > 0) {
            for (const call of calls) {
              try {
                const args = JSON.parse(call.function.arguments);
                yield {
                  type: 'tool_call',
                  id: call.id,
                  name: call.function.name,
                  arguments: args,
                };
              } catch {
                yield {
                  type: 'tool_call',
                  id: call.id,
                  name: call.function.name,
                  arguments: call.function.arguments,
                };
              }
            }
          }

          // Include reasoning_content in finish event so caller can store it
          const finishPayload = {
            type: 'finish',
            reason: choice.finish_reason,
            usage: parsed.usage,
          };
          if (reasoningBuffer) {
            finishPayload.reasoning_content = reasoningBuffer;
          }
          yield finishPayload;
          toolCallBuffer = {};
          reasoningBuffer = '';
        }
      } catch (e) {
        console.warn('[Stream Parse]', e.message);
      }
    }
  }

  // Flush any remaining tool calls at stream end
  const remainingCalls = Object.values(toolCallBuffer);
  if (remainingCalls.length > 0) {
    for (const call of remainingCalls) {
      try {
        yield { type: 'tool_call', id: call.id, name: call.function.name, arguments: JSON.parse(call.function.arguments) };
      } catch {
        yield { type: 'tool_call', id: call.id, name: call.function.name, arguments: call.function.arguments };
      }
    }
  }
  // Include any remaining reasoning_content
  if (reasoningBuffer) {
    yield { type: 'finish', reason: 'stop', reasoning_content: reasoningBuffer };
  }
  yield { type: 'finish', reason: 'stop' };
}

// Anthropic streaming with tool support
async function* streamAnthropic(provider, modelId, messages, options) {
  const { apiKey, temperature = 0.7, maxTokens = 8192, tools = null, supportsVision = false } = options;

  // Process messages properly for Anthropic API
  let processedMessages = [];
  let systemContent = '';

  // Separate system messages and process each message
  for (const msg of messages) {
    if (msg.role === 'system') {
      // Collect system content
      if (systemContent) systemContent += '\n\n';
      systemContent += contentToText(msg.content);
      continue;
    }

    if (msg.role === 'tool') {
      // Convert tool result to Anthropic format
      processedMessages.push({
        role: 'user',
        content: [
          {
            type: 'tool_result',
            tool_use_id: msg.tool_call_id,
            content: typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content),
          },
        ],
      });
      continue;
    }

    // Process user and assistant messages
    let messageContent = msg.content;

    // If vision is not supported, filter out images
    if (!supportsVision && msg.role === 'user' && Array.isArray(messageContent)) {
      const filtered = messageContent.filter((part) => part.type !== 'image_url');
      if (filtered.length === 0) {
        messageContent = '[用户上传了图片，但当前模型不支持图片理解]';
      } else {
        messageContent = filtered;
      }
    }

    // Convert content to Anthropic format
    const anthropicContent = openAIContentToAnthropic(messageContent);
    processedMessages.push({
      role: msg.role === 'assistant' ? 'assistant' : 'user',
      content: anthropicContent,
    });
  }

  // Ensure messages alternate between user and assistant
  // Anthropic requires this, so we need to clean up if needed
  let cleanedMessages = [];
  for (const msg of processedMessages) {
    const lastMsg = cleanedMessages[cleanedMessages.length - 1];
    if (lastMsg && lastMsg.role === msg.role) {
      // Merge consecutive same-role messages
      if (typeof lastMsg.content === 'string' && typeof msg.content === 'string') {
        lastMsg.content += '\n\n' + msg.content;
      } else {
        // Convert both to arrays and merge
        const lastContent = Array.isArray(lastMsg.content) ? lastMsg.content : [{ type: 'text', text: lastMsg.content }];
        const currContent = Array.isArray(msg.content) ? msg.content : [{ type: 'text', text: msg.content }];
        lastMsg.content = [...lastContent, ...currContent];
      }
    } else {
      cleanedMessages.push(msg);
    }
  }

  // Ensure first message is from user
  if (cleanedMessages.length > 0 && cleanedMessages[0].role === 'assistant') {
    cleanedMessages = cleanedMessages.slice(1);
  }

  const body = {
    model: modelId,
    messages: cleanedMessages,
    max_tokens: maxTokens,
    temperature,
    stream: true,
  };

  if (systemContent) {
    body.system = systemContent;
  }

  // Add tools if provided
  if (tools && tools.length > 0) {
    body.tools = tools.map((tool) => ({
      name: tool.name,
      description: tool.description,
      input_schema: tool.inputSchema,
    }));
  }

  const headers = {
    'Content-Type': 'application/json',
    'x-api-key': apiKey,
    'anthropic-version': '2023-06-01',
  };

  const response = await fetchThroughLocalProxy(`${provider.apiBase}/messages`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: options.signal,
  });

  if (!response.ok) {
    const errText = await response.text();
    let errDetail = errText;
    let suggestion = '';
    try {
      const parsed = JSON.parse(errText);
      if (parsed.error) errDetail = parsed.error;
      if (parsed.suggestion) suggestion = parsed.suggestion;
    } catch {}

    const providerName = provider?.name || 'Anthropic';
    const targetUrl = provider?.apiBase || 'unknown';

    let friendly = `API Error (${response.status}): ${errDetail}`;
    if (response.status === 401) {
      friendly = `API 认证失败 (401): ${providerName} 拒绝了请求。\n请检查 API 密钥 (x-api-key) 是否正确。`;
    } else if (response.status === 404) {
      friendly = `API 端点不存在 (404): 模型 "${modelId}" 可能不存在。`;
    } else if (response.status === 429) {
      friendly = `API 速率限制 (429): ${providerName} 请求过于频繁，请稍后再试。`;
    } else if (response.status === 502) {
      friendly = `代理连接失败 (502): 后端无法连接到 ${providerName} (${targetUrl})。\n${suggestion || '请检查网络连接、API Base URL 是否正确。'}`;
    } else if (response.status === 503 || response.status === 504) {
      friendly = `服务商暂不可用 (${response.status}): ${providerName} 服务暂时过载或维护中。`;
    }

    throw new Error(`${friendly}\n\n诊断信息: [${providerName} / ${modelId}] ${targetUrl}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let toolUseBuffer = {};
  let reasoningBuffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      if (!trimmed.startsWith('data:')) continue;
      const data = trimmed.slice(5).trim();

      try {
        const parsed = JSON.parse(data);

        if (parsed.type === 'content_block_start') {
          const block = parsed.content_block;
          if (block?.type === 'tool_use') {
            toolUseBuffer[block.index] = {
              id: block.id || '',
              name: block.name || '',
              input_json: '',
            };
          }
        } else if (parsed.type === 'content_block_delta') {
          const delta = parsed.delta;
          if (delta?.text) {
            yield { type: 'text', content: delta.text };
          }
          if (delta?.thinking) {
            reasoningBuffer += delta.thinking;
            yield { type: 'reasoning', content: delta.thinking };
          }
          if (delta?.partial_json !== undefined) {
            const idx = parsed.index;
            if (toolUseBuffer[idx]) {
              toolUseBuffer[idx].input_json += (delta.partial_json || '');
            }
          }
        } else if (parsed.type === 'message_delta') {
          // Flush tool uses
          const calls = Object.values(toolUseBuffer);
          for (const call of calls) {
            if (!call.id || !call.name) continue;
            try {
              const args = JSON.parse(call.input_json);
              yield { type: 'tool_call', id: call.id, name: call.name, arguments: args };
            } catch {
              yield { type: 'tool_call', id: call.id, name: call.name, arguments: call.input_json };
            }
          }
          const finishPayload = { type: 'finish', reason: parsed.delta?.stop_reason || 'stop' };
          if (reasoningBuffer) {
            finishPayload.reasoning_content = reasoningBuffer;
          }
          yield finishPayload;
          toolUseBuffer = {};
          reasoningBuffer = '';
        } else if (parsed.type === 'message_stop') {
          yield { type: 'finish', reason: 'stop' };
        }
      } catch {
        // Skip malformed events
      }
    }
  }

  // Flush remaining
  const remainingCalls = Object.values(toolUseBuffer);
  for (const call of remainingCalls) {
    if (!call.id || !call.name) continue;
    try {
      yield { type: 'tool_call', id: call.id, name: call.name, arguments: JSON.parse(call.input_json) };
    } catch {
      yield { type: 'tool_call', id: call.id, name: call.name, arguments: call.input_json };
    }
  }
  yield { type: 'finish', reason: 'stop' };
}

// Google Gemini streaming with tool support
async function* streamGoogle(provider, modelId, messages, options) {
  const { apiKey, temperature = 0.7, maxTokens = 8192, tools = null, supportsVision = false } = options;

  // Convert to Gemini format
  let geminiMessages = messages
    .filter((m) => m.role !== 'tool')
    .map((m) => ({ role: m.role, content: m.content }));

  // If model doesn't support vision, filter out image content
  if (!supportsVision) {
    geminiMessages = geminiMessages.map((m) => {
      if (m.role === 'user' && Array.isArray(m.content)) {
        const filtered = m.content.filter((part) => part.type !== 'image_url');
        if (filtered.length === 0) {
          return { ...m, content: '[用户上传了图片，但当前模型不支持图片理解]' };
        }
        return { ...m, content: filtered };
      }
      return m;
    });
  }

  const contents = geminiMessages
    .filter(m => m.role !== 'system')
    .map(m => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: openAIContentToGeminiParts(m.content),
    }));

  const systemMsg = geminiMessages.find(m => m.role === 'system');

  const body = {
    contents,
    generationConfig: {
      temperature,
      maxOutputTokens: maxTokens,
    },
  };

  if (systemMsg) {
    body.systemInstruction = { parts: [{ text: contentToText(systemMsg.content) }] };
  }

  // Add tools if provided — Gemini uses functionDeclarations
  if (tools && tools.length > 0) {
    body.tools = [{
      functionDeclarations: tools.map((tool) => ({
        name: tool.name,
        description: tool.description,
        parameters: tool.inputSchema,
      })),
    }];
  }

  const url = `${provider.apiBase}/models/${modelId}:streamGenerateContent?alt=sse&key=${apiKey}`;
  const response = await fetchThroughLocalProxy(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: options.signal,
  });

  if (!response.ok) {
    const errText = await response.text();
    let errDetail = errText;
    let suggestion = '';
    try {
      const parsed = JSON.parse(errText);
      if (parsed.error) errDetail = parsed.error;
      if (parsed.suggestion) suggestion = parsed.suggestion;
    } catch {}

    const providerName = provider?.name || 'Google';
    const targetUrl = provider?.apiBase || 'unknown';

    let friendly = `API Error (${response.status}): ${errDetail}`;
    if (response.status === 400) {
      friendly = `请求格式错误 (400): 请检查模型名称 "${modelId}" 是否正确。`;
    } else if (response.status === 401 || response.status === 403) {
      friendly = `API 认证失败 (${response.status}): ${providerName} 拒绝了请求。\n请检查 API Key 是否正确。`;
    } else if (response.status === 404) {
      friendly = `模型不存在 (404): "${modelId}" 未找到，请确认模型名称。`;
    } else if (response.status === 429) {
      friendly = `API 速率限制 (429): ${providerName} 请求过于频繁，请稍后再试。`;
    } else if (response.status === 502) {
      friendly = `代理连接失败 (502): 后端无法连接到 ${providerName} (${targetUrl})。\n${suggestion || '请检查网络连接。'}`;
    } else if (response.status === 503 || response.status === 504) {
      friendly = `服务商暂不可用 (${response.status}): ${providerName} 服务暂时过载。`;
    }

    throw new Error(`${friendly}\n\n诊断信息: [${providerName} / ${modelId}] ${targetUrl}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let toolCallBuffer = {};

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      if (!trimmed.startsWith('data:')) continue;
      const data = trimmed.slice(5).trim();

      try {
        const parsed = JSON.parse(data);
        const candidate = parsed.candidates?.[0];
        const parts = candidate?.content?.parts || [];

        for (const part of parts) {
          if (part.text) {
            yield { type: 'text', content: part.text };
          }
          if (part.functionCall) {
            const fc = part.functionCall;
            const callId = fc.name + '_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
            let args = {};
            if (fc.args && typeof fc.args === 'object') {
              args = fc.args;
            }
            yield { type: 'tool_call', id: callId, name: fc.name, arguments: args };
          }
        }

        if (candidate?.finishReason) {
          yield {
            type: 'finish',
            reason: candidate.finishReason,
            usage: parsed.usageMetadata,
          };
        }
      } catch {
        // Skip malformed events
      }
    }
  }
}

// Zhipu GLM streaming (OpenAI-compatible with slight differences)
async function* streamZhipu(provider, modelId, messages, options) {
  // Zhipu uses OpenAI-compatible API
  yield* streamOpenAICompatible(provider, modelId, messages, options);
}
