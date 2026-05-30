﻿import { useState, useRef, useEffect, useCallback } from 'react';
import { Send, StopCircle, Zap, Shield, ChevronDown, Check, Wrench, Link2, Brain, BookOpen, Quote, X, Paperclip } from 'lucide-react';
import { useChatStore } from '../../stores/chatStore';
import { useModelStore } from '../../stores/modelStore';
import { useUIStore } from '../../stores/uiStore';
import { streamChat } from '../../providers/index';
import { callTool, getAllTools, getEagerTools, getDeferredTools, getDeferredToolList, searchTools, discoverTool } from '../../tools/index';
import { useSkillsStore } from '../../stores/skillsStore';
import { useReferenceStore } from '../../stores/referenceStore';
import { formatToolResult } from '../../utils/formatToolResult';
import {
  createMessageId, createToolMessageId, createTimestamp,
  toApiToolCalls, toApiMessage, buildMultimodalUserContent,
  buildApiMessagesFromConversation,
} from '../../utils/messageHelpers';
import { classifyStreamError } from '../../utils/streamErrorRecovery';
import ModelSelector from '../model/ModelSelector';
import ConnectorMenu from '../connectors/ConnectorMenu';
import OpenSourceProjectMenu from '../opensource/OpenSourceProjectMenu';
import NeonButton from '../common/NeonButton';

// 能力等级 → 实际参数映射
const CAPABILITY_MAP = {
  low: { temperature: 0.1, maxTokens: 4096, label: '低' },
  medium: { temperature: 0.7, maxTokens: 16384, label: '中' },
  high: { temperature: 1.0, maxTokens: 32768, label: '高' },
  ultra: { temperature: 1.3, maxTokens: 65536, label: '超高' },
};

const CAPABILITY_OPTIONS = [
  { key: 'low', label: '低', temp: '0.1', tokens: '4K' },
  { key: 'medium', label: '中', temp: '0.7', tokens: '16K' },
  { key: 'high', label: '高', temp: '1.0', tokens: '32K' },
  { key: 'ultra', label: '超高', temp: '1.3', tokens: '64K' },
];

const MODE_OPTIONS = [
  { key: 'default', label: '默认权限', desc: '标准权限控制' },
  { key: 'auto_review', label: '自动省察', desc: '操作需人工确认' },
  { key: 'full', label: '完全权限', desc: '无限制使用' },
];

export default function MessageInput() {
  const [input, setInput] = useState('');
  const textareaRef = useRef(null);
  const {
    activeConversationId,
    addMessage,
    updateMessage,
    isStreaming,
    setStreaming,
    setThinkingState,
    addThinkingEvent,
    clearThinkingState,
    stopStreaming,
    autoRename,
    addSessionToolMsgId,
    setSessionCompleted,
    sessionToolMsgIds,
  } = useChatStore();
  const {
    references,
    removeReference,
    clearReferences,
    addReference,
    buildReferencedUserContent,
  } = useReferenceStore();
  const {
    activeProvider,
    activeModel,
    autoMode,
    capabilityLevel,
    setCapabilityLevel,
    mode,
    setMode,
    hasUsableModel,
    selectAutoModelForInput,
    getModelApiKey,
  } = useModelStore();

  const [capabilityOpen, setCapabilityOpen] = useState(false);
  const [modeOpen, setModeOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [connectorsOpen, setConnectorsOpen] = useState(false);
  const [openSourceOpen, setOpenSourceOpen] = useState(false);
  const capabilityRef = useRef(null);    // status line capability label
  const modeRef = useRef(null);
  const toolsRef = useRef(null);
  const connectorsRef = useRef(null);
  const openSourceRef = useRef(null);
  const fileInputRef = useRef(null);

// 处理选择的文件（图片→data URL，文本→读取内容，Office/PDF→后端提取，其他→记录文件名）
const MAX_IMAGE_REF_SIZE = 5 * 1024 * 1024; // 5MB limit for DataURL storage
const OFFICE_MIME_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
];
const OFFICE_EXTENSIONS = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx'];

function isOfficeFile(file) {
  return (
    OFFICE_MIME_TYPES.includes(file.type) ||
    OFFICE_EXTENSIONS.includes((file.name.split('.').pop() || '').toLowerCase())
  );
}

const handleFiles = (files) => {
  Array.from(files).forEach((file) => {
    // Enforce global file size limit (50MB for Office/PDF, 10MB for others)
    const maxSize = isOfficeFile(file) ? 50 * 1024 * 1024 : 10 * 1024 * 1024;
    if (file.size > maxSize) {
      console.warn(`[File] Skipping oversized file: ${file.name} (${(file.size / 1024 / 1024).toFixed(1)}MB > ${maxSize / 1024 / 1024}MB)`);
      return;
    }

    if (file.type.startsWith('image/')) {
      // Check image size before converting to DataURL
      if (file.size > MAX_IMAGE_REF_SIZE) {
        console.warn(`[Image] File too large for inline storage: ${file.name} (${(file.size / 1024 / 1024).toFixed(1)}MB), storing as reference only`);
        addReference({
          type: 'image',
          content: `[图片过大 (${(file.size / 1024 / 1024).toFixed(1)}MB)，仅保留引用]`,
          title: file.name,
          fileSize: file.size,
          tooLarge: true,
        });
        return;
      }
      const reader = new FileReader();
      reader.onload = (ev) => {
        addReference({
          type: 'image',
          content: ev.target.result,
          title: file.name,
          fileSize: file.size,
        });
      };
      reader.readAsDataURL(file);
    } else if (isOfficeFile(file)) {
      // Office/PDF: read as base64 and send to backend for text extraction
      const reader = new FileReader();
      reader.onload = async (ev) => {
        const base64 = ev.target.result.split(',')[1] || ev.target.result;
        const processingRef = addReference({
          type: 'file',
          content: `[正在提取文档内容: ${file.name}]`,
          fileName: file.name,
          fileSize: file.size,
          processing: true,
        });
        try {
          const res = await fetch('/api/tools/extract_document', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ base64_content: base64 }),
          });
          const data = await res.json();
          if (data.success && data.text) {
            // Replace the processing reference with extracted content
            if (processingRef?.id) {
              useReferenceStore.getState().updateReference(processingRef.id, {
                type: 'text',
                content: `[文档: ${file.name} (${(file.size / 1024).toFixed(1)}KB)]\n\n${data.text}`,
                title: file.name,
                meta: { fileSize: file.size, extracted: true },
              });
            } else {
              addReference({
                type: 'text',
                content: `[文档: ${file.name} (${(file.size / 1024).toFixed(1)}KB)]\n\n${data.text}`,
                title: file.name,
                fileSize: file.size,
                extracted: true,
              });
            }
          } else {
            if (processingRef?.id) {
              useReferenceStore.getState().removeReference(processingRef.id);
            }
            addReference({
              type: 'file',
              content: `[文档: ${file.name}] 提取失败: ${data.error || '未知错误'}`,
              fileName: file.name,
              fileSize: file.size,
              error: data.error,
            });
          }
        } catch (err) {
          if (processingRef?.id) {
            useReferenceStore.getState().removeReference(processingRef.id);
          }
          addReference({
            type: 'file',
            content: `[文档: ${file.name}] 提取失败: ${err.message}`,
            fileName: file.name,
            fileSize: file.size,
            error: err.message,
          });
        }
      };
      reader.readAsDataURL(file);
    } else if (
      file.type.startsWith('text/') ||
      ['txt', 'md', 'json', 'csv', 'js', 'jsx', 'ts', 'tsx', 'html', 'css', 'py', 'java', 'c', 'cpp', 'go', 'rs', 'sh', 'yaml', 'yml', 'xml'].includes(
        (file.name.split('.').pop() || '').toLowerCase()
      )
    ) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        addReference({
          type: 'text',
          content: ev.target.result,
          title: file.name,
          fileSize: file.size,
        });
      };
      reader.readAsText(file);
    } else {
      addReference({
        type: 'file',
        content: file.name,
        fileName: file.name,
        fileSize: file.size,
      });
    }
  });
};

  const handleFileSelect = (e) => {
    handleFiles(e.target.files);
    e.target.value = '';
  };

  const handlePaste = (e) => {
    const files = e.clipboardData?.files;
    if (files?.length > 0) {
      e.preventDefault();
      handleFiles(files);
    }
  };

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClick = (e) => {
      if (capabilityRef.current && !capabilityRef.current.contains(e.target)) {
        setCapabilityOpen(false);
      }
      if (modeRef.current && !modeRef.current.contains(e.target)) {
        setModeOpen(false);
      }
      if (toolsRef.current && !toolsRef.current.contains(e.target)) {
        setToolsOpen(false);
      }
      if (connectorsRef.current && !connectorsRef.current.contains(e.target)) {
        setConnectorsOpen(false);
      }
      if (openSourceRef.current && !openSourceRef.current.contains(e.target)) {
        setOpenSourceOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const conversation = useChatStore.getState().getActiveConversation();

  // Tool count for status line
  const skillTools = useSkillsStore.getState().getSkillTools();
  const totalTools = Object.keys(getAllTools(skillTools)).length;

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 200) + 'px';
    }
  }, [input, references.length]);

  // ==================== Agent Tool Loop ====================
  const TOTAL_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes absolute timeout for entire agent loop

  const runAgentLoop = async (apiMessages, controller, selectedProvider = activeProvider, selectedModel = activeModel) => {
    const apiKey = useModelStore.getState().getModelApiKey(selectedProvider, selectedModel);
    const maxIterations = 10;
    const loopStartTime = Date.now();
    const conversationAssistantId = createMessageId('msg_reply');
    let assistantMsgAdded = false;
    let combinedAssistantContent = '';
    let combinedToolCalls = [];
    setThinkingState({
      stage: '准备上下文',
      detail: '正在整理历史消息、技能指令和可用工具。',
      progress: 8,
      events: [],
    });
    addThinkingEvent({ type: 'context', label: '整理上下文', detail: `当前模型 ${selectedProvider}/${selectedModel}` });

    // Get enabled skill tools and instructions
    const skillTools = useSkillsStore.getState().getSkillTools();
    const skillInstructions = useSkillsStore.getState().getSkillInstructions();
    const allTools = getAllTools(skillTools);
    const eagerTools = getEagerTools(allTools);
    const discoveredTools = {}; // Tools loaded via tool_search during this agent loop
    const deferredTools = getDeferredTools(allTools);

    // Build eager tool descriptions for the system prompt
    const toolDescriptions = Object.values(eagerTools).map((t) => {
      const params = t.inputSchema.required
        ? `Required: ${t.inputSchema.required.join(', ')}`
        : 'No required params';
      return `- \`${t.name}\`: ${t.description}\n  Parameters: ${params}\n  Schema: ${JSON.stringify(t.inputSchema)}`;
    }).join('\n\n');

    // Build deferred tools reference
    const deferredCount = Object.keys(deferredTools).length;
    const deferredRef = deferredCount > 0
      ? `\n## 可搜索工具\n以下 ${deferredCount} 个工具可按需加载。使用 \`tool_search\` 搜索并加载其完整定义：\n${getDeferredToolList(skillTools)}\n\n搜索示例：\`tool_search(query="code runner")\` — 关键词搜索\n\`tool_search(query="select:code_runner,web_search")\` — 按名称选择`
      : '';

    // Build system prompt
    if (apiMessages[0]?.role === 'system') {
      setThinkingState({
        stage: '组装系统提示',
        detail: `已启用 ${Object.keys(eagerTools).length} 个即时工具，${Object.keys(deferredTools).length} 个可搜索工具。`,
        progress: 16,
      });
      addThinkingEvent({
        type: 'tools',
        label: `已加载 ${Object.keys(eagerTools).length} 个工具`,
        detail: Object.keys(eagerTools).slice(0, 4).join(', ') || '无即时工具',
      });
      apiMessages[0].content = buildSystemPrompt(toolDescriptions, deferredRef, skillInstructions);
    }

    let iterationCount = 0;

    while (iterationCount < maxIterations) {
      iterationCount++;
      controller.signal.throwIfAborted();

      // Check total elapsed time
      const elapsed = Date.now() - loopStartTime;
      if (elapsed > TOTAL_TIMEOUT_MS) {
        console.warn(`[Agent] Total timeout reached: ${(elapsed / 1000).toFixed(1)}s > ${(TOTAL_TIMEOUT_MS / 1000).toFixed(1)}s`);
        addMessage(activeConversationId, {
          id: createMessageId('msg_timeout'),
          role: 'assistant',
          content: `⚠️ **Agent 超时**: 执行时间超过 ${TOTAL_TIMEOUT_MS / 60000} 分钟限制（已用 ${(elapsed / 1000).toFixed(0)}秒）。如需继续，请重新发送请求。`,
          timestamp: createTimestamp(),
        });
        return;
      }

      // === Step 1: Call the AI with tools ===
      setThinkingState({
        stage: '请求模型',
        detail: `第 ${iterationCount}/${maxIterations} 轮，正在连接 ${selectedProvider}/${selectedModel}。`,
        progress: Math.min(28 + iterationCount * 4, 58),
      });
      addThinkingEvent({ type: 'model', label: '请求模型', detail: `第 ${iterationCount} 轮响应` });
      // Always include tool_search as an always-available meta-tool
      const toolSearchDef = {
        name: 'tool_search',
        description: 'Search and load deferred tools by keyword or name. Use when you need a tool listed in "可搜索工具" but don\'t have its full definition yet.',
        inputSchema: {
          type: 'object',
          properties: {
            query: {
              type: 'string',
              description: 'Search query. Use keywords to find tools, or "select:name1,name2" to load specific tools by name.',
            },
            max_results: {
              type: 'number',
              description: 'Maximum results to return (default: 5)',
            },
          },
          required: ['query'],
        },
      };

      const apiTools = [toolSearchDef, ...Object.values(eagerTools), ...Object.values(discoveredTools)];
      const caps = CAPABILITY_MAP[capabilityLevel] || CAPABILITY_MAP.medium;
      const stream = streamChat(selectedProvider, selectedModel, apiMessages, {
        apiKey,
        temperature: caps.temperature,
        maxTokens: caps.maxTokens,
        signal: controller.signal,
        tools: apiTools,
      });

      let fullContent = '';
      let pendingToolCalls = [];
      let hasTextOutput = false;
      let streamHadContent = false;
      let reasoningContent = '';

      try {
        for await (const chunk of stream) {
          streamHadContent = true;
          controller.signal.throwIfAborted();

          if (chunk.type === 'text') {
            if (!hasTextOutput) {
              setThinkingState({
                stage: '接收输出',
                detail: '模型已开始返回文本，正在实时写入对话。',
                progress: 62,
              });
            }
            if (!assistantMsgAdded) {
              addMessage(activeConversationId, {
                id: conversationAssistantId,
                role: 'assistant',
                content: '',
                reasoningContent: '',
                timestamp: createTimestamp(),
              });
              assistantMsgAdded = true;
            }
            fullContent += chunk.content;
            combinedAssistantContent += chunk.content;
            hasTextOutput = true;
            updateMessage(activeConversationId, conversationAssistantId, { content: combinedAssistantContent });
          } else if (chunk.type === 'reasoning') {
            reasoningContent += (chunk.content || '');
          } else if (chunk.type === 'tool_call') {
            setThinkingState({
              stage: '准备工具调用',
              detail: `模型请求调用 ${chunk.name}。`,
              progress: 68,
            });
            addThinkingEvent({
              type: 'tool',
              label: `准备调用 ${chunk.name}`,
              detail: summarizeToolTarget(chunk.name, chunk.arguments),
            });
            pendingToolCalls.push(chunk);
          } else if (chunk.type === 'finish') {
            if (chunk.reasoning_content) reasoningContent = chunk.reasoning_content;
            break;
          }
        }
      } catch (streamErr) {
        if (streamErr.name === 'AbortError') return; // User stopped

        const classified = classifyStreamError(streamErr);
        console.error(`[Agent] Stream error (${classified.type}):`, streamErr.message || streamErr);

        // Attempt automatic retry for transient errors
        const MAX_RETRIES = 2;
        const shouldRetry = classified.retryable &&
          (classified.type === 'timeout' || classified.type === 'server_error' ||
           classified.type === 'rate_limit' || classified.type === 'connection_refused' ||
           classified.type === 'dns_failed');

        if (shouldRetry) {
          const delay = classified.retryDelay || 3000;
          const remaining = MAX_RETRIES;
          console.log(`[Agent] 🔄 Retrying in ${(delay / 1000).toFixed(1)}s (attempts remaining: ${remaining})...`);

          // Add a thinking event to notify the user
          addThinkingEvent({
            type: 'retry',
            label: `🔄 正在重试 (${classified.type})`,
            detail: `等待 ${(delay / 1000).toFixed(1)}s...`,
          });
          setThinkingState({
            stage: '自动重试',
            detail: `API 请求失败 (${classified.type})，${(delay / 1000).toFixed(1)}s 后自动重试（最多 ${MAX_RETRIES} 次）`,
            progress: 52,
          });

          for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
            await new Promise((r) => setTimeout(r, delay * (attempt + 1))); // Exponential backoff
            controller.signal.throwIfAborted();

            try {
              const retryStream = streamChat(selectedProvider, selectedModel, apiMessages, {
                apiKey,
                temperature: caps.temperature,
                maxTokens: caps.maxTokens,
                signal: controller.signal,
                tools: apiTools,
              });

              setThinkingState({
                stage: '重试中',
                detail: `第 ${attempt + 1}/${MAX_RETRIES} 次重试...`,
                progress: 54,
              });

              for await (const chunk of retryStream) {
                streamHadContent = true;
                controller.signal.throwIfAborted();

                if (chunk.type === 'text') {
                  if (!hasTextOutput) {
                    setThinkingState({ stage: '接收输出', detail: '模型已开始返回文本。', progress: 62 });
                  }
                  if (!assistantMsgAdded) {
                    addMessage(activeConversationId, {
                      id: conversationAssistantId, role: 'assistant', content: '',
                      reasoningContent: '', timestamp: createTimestamp(),
                    });
                    assistantMsgAdded = true;
                  }
                  fullContent += chunk.content;
                  combinedAssistantContent += chunk.content;
                  hasTextOutput = true;
                  updateMessage(activeConversationId, conversationAssistantId, { content: combinedAssistantContent });
                } else if (chunk.type === 'reasoning') {
                  reasoningContent += (chunk.content || '');
                } else if (chunk.type === 'tool_call') {
                  addThinkingEvent({ type: 'tool', label: `准备调用 ${chunk.name}`, detail: summarizeToolTarget(chunk.name, chunk.arguments) });
                  pendingToolCalls.push(chunk);
                } else if (chunk.type === 'finish') {
                  if (chunk.reasoning_content) reasoningContent = chunk.reasoning_content;
                  break;
                }
              }
              // Success — exit retry loop
              break;
            } catch (retryErr) {
              if (retryErr.name === 'AbortError') return;
              const retryClassified = classifyStreamError(retryErr);
              console.error(`[Agent] Retry ${attempt + 1}/${MAX_RETRIES} failed (${retryClassified.type}):`, retryErr.message);

              // If auth error, don't retry further
              if (retryClassified.type === 'auth_error') {
                return addErrorMsg(`⚠️ **API 认证失败**\n\n**原因**: ${retryClassified.userMessage}\n\n🔑 请检查 API 密钥是否正确配置。`);
              }

              // Last attempt failed
              if (attempt === MAX_RETRIES - 1) {
                return addErrorMsg(`⚠️ **API 请求失败（已重试 ${MAX_RETRIES} 次）**\n\n**错误**: ${retryClassified.userMessage}\n\n💡 请检查网络连接和 API 配置后重新发送。`);
              }

              // Will continue to next retry
              addThinkingEvent({
                type: 'retry',
                label: `第 ${attempt + 1} 次重试失败`,
                detail: `${retryClassified.type}`,
              });
            }
          }
          // All retries done — if we got here without success, streamHadContent will be checked below
          if (!streamHadContent) {
            return; // Aborted or already handled
          }
        } else {
          // Non-retryable error — show diagnostic message
          let userMsg = `⚠️ **API 请求失败**\n\n`;
          userMsg += `**错误类型**: ${classified.type}\n`;
          userMsg += `**原因**: ${classified.userMessage}\n`;

          if (classified.type === 'auth_error') {
            userMsg += `\n🔑 **自助修复建议**:\n`;
            userMsg += `1. 检查 API 密钥是否正确 — 打开设置页面，确认密钥已填写且未过期\n`;
            userMsg += `2. 检查是否有后缀空格 — 复制粘贴时可能引入空白字符\n`;
            userMsg += `3. 确认账户余额充足 — 部分平台需要预充值\n`;
            userMsg += `4. 尝试重新生成密钥 — 旧密钥可能已被吊销`;
          } else {
            userMsg += `\n💡 原始错误信息: \`${String(streamErr.message || streamErr).slice(0, 200)}\``;
          }

          return addErrorMsg(userMsg);
        }
      }

      // Stream completed but yielded nothing — more helpful diagnostic
      if (!streamHadContent) {
        const diagnostic = [
          '⚠️ **未收到任何模型响应**',
          '',
          '可能原因及修复方案:',
          `1. **API 密钥错误** — 前往设置页面确认 「${selectedProvider}」 的密钥已填写`,
          `2. **模型名称不匹配** — 当前模型「${selectedModel}」可能在你使用的 API 中不可用`,
          '3. **API Base URL 错误** — 部分自定义提供商需要完整的 endpoint URL',
          '4. **网络问题** — 检查是否能 ping 通 API 域名',
          '5. **账户限制** — 检查 API 账户是否有调用权限和余额',
        ].join('\n');
        return addErrorMsg(diagnostic);
      }

      // Finalize the text content
      if (fullContent) {
        updateMessage(activeConversationId, conversationAssistantId, { content: combinedAssistantContent });
      }

      // Add tool calls as part of the assistant message for history
      if (pendingToolCalls.length > 0) {
        setThinkingState({
          stage: '执行工具',
          detail: `模型需要 ${pendingToolCalls.length} 个工具结果后继续回答。`,
          progress: 72,
        });
        const assistantToolCalls = toApiToolCalls(pendingToolCalls);
        combinedToolCalls = [...combinedToolCalls, ...assistantToolCalls];
        if (!assistantMsgAdded) {
          addMessage(activeConversationId, {
            id: conversationAssistantId,
            role: 'assistant',
            content: combinedAssistantContent || '',
            toolCalls: combinedToolCalls,
            timestamp: createTimestamp(),
          });
          assistantMsgAdded = true;
        } else {
          updateMessage(activeConversationId, conversationAssistantId, {
            content: combinedAssistantContent,
            toolCalls: combinedToolCalls,
          });
        }

        // Add assistant message's tool_calls context to API messages
        apiMessages.push({
          role: 'assistant',
          content: fullContent || null,
          reasoning_content: reasoningContent || null,
          tool_calls: assistantToolCalls,
        });

        // === Step 2: Execute each tool ===
        for (const tc of pendingToolCalls) {
          controller.signal.throwIfAborted();
          setThinkingState({
            stage: '执行工具',
            detail: `正在执行 ${tc.name}。`,
            progress: 76,
          });
          addThinkingEvent({
            type: 'tool',
            label: `执行 ${tc.name}`,
            detail: summarizeToolTarget(tc.name, tc.arguments),
          });

          const toolResultMsg = {
            id: createToolMessageId(),
            role: 'tool',
            content: '',
            toolCall: {
              id: tc.id, // CRITICAL: must match assistant message's tool_call_id
              type: 'result',
              name: tc.name,
              input: tc.arguments,
              status: 'running',
            },
            timestamp: createTimestamp(),
          };
          addMessage(activeConversationId, toolResultMsg);
          addSessionToolMsgId(toolResultMsg.id); // Track for session collapse
          setStreaming(true, controller);

          try {
            let result;
            // Special handling for tool_search — it's a meta-tool
            if (tc.name === 'tool_search') {
              const found = searchTools(
                tc.arguments.query || '',
                allTools,
                tc.arguments.max_results || 5
              );
              const fullTools = found.map((name) => discoverTool(name, skillTools)).filter(Boolean);
              // Add discovered tools to the active tool set for subsequent iterations
              fullTools.forEach((t) => { discoveredTools[t.name] = t; });
              result = {
                success: true,
                toolName: 'tool_search',
                args: tc.arguments,
                result: {
                  matches: found,
                  tools: fullTools.map((t) => ({
                    name: t.name,
                    description: t.description,
                    inputSchema: t.inputSchema,
                  })),
                  total_deferred: Object.keys(deferredTools).length,
                },
                duration: 0,
              };
            } else {
              result = await callTool(tc.name, tc.arguments);
            }

            // Update with tool result
            const resultOutput = formatToolResult(result);
            setThinkingState({
              stage: '工具完成',
              detail: `${tc.name} 已返回结果，正在交给模型继续处理。`,
              progress: 84,
            });
            addThinkingEvent({
              type: 'result',
              label: `${tc.name} 完成`,
              detail: summarizeToolResult(result),
            });
            updateMessage(activeConversationId, toolResultMsg.id, {
              content: resultOutput,
              toolCall: {
                ...toolResultMsg.toolCall,
                type: result.success ? 'result' : 'error',
                result: result.result || result.error,
                duration: result.duration,
                status: result.success ? 'success' : 'error',
              },
            });

            // Add tool result to API messages
            apiMessages.push({
              role: 'tool',
              tool_call_id: tc.id,
              content: resultOutput,
            });
          } catch (err) {
            const errMsg = `Error executing ${tc.name}: ${err.message}`;
            setThinkingState({
              stage: '工具失败',
              detail: `${tc.name} 执行失败，模型将收到错误信息。`,
              progress: 84,
            });
            addThinkingEvent({
              type: 'error',
              label: `${tc.name} 失败`,
              detail: err.message,
            });
            updateMessage(activeConversationId, toolResultMsg.id, {
              content: errMsg,
              toolCall: {
                ...toolResultMsg.toolCall,
                type: 'error',
                error: err.message,
                status: 'error',
              },
            });
            apiMessages.push({
              role: 'tool',
              tool_call_id: tc.id,
              content: errMsg,
            });
          }
        }
      } else {
        setThinkingState({
          stage: '完成整理',
          detail: '模型回复已写入对话。',
          progress: 100,
        });
        // No tool calls - AI responded with text (or empty response). Done.
        // Add the assistant message to API history
        apiMessages.push({
          role: 'assistant',
          content: fullContent || null,
          reasoning_content: reasoningContent || null,
        });

        // If we got NO text at all, show a fallback message
        if (!fullContent && !hasTextOutput) {
          console.warn('[Agent] Stream completed with empty response - adding fallback');
          if (!assistantMsgAdded) {
            addMessage(activeConversationId, {
              id: conversationAssistantId,
              role: 'assistant',
              content: '(模型返回了空响应。请确认 API 密钥有效且模型名称正确。)',
              timestamp: createTimestamp(),
            });
          } else {
            combinedAssistantContent = `${combinedAssistantContent}\n\n(模型返回了空响应。请确认 API 密钥有效且模型名称正确。)`;
            updateMessage(activeConversationId, conversationAssistantId, { content: combinedAssistantContent });
          }
        }

        return; // Agent loop complete
      }
    }

    // Hit iteration limit
    addMessage(activeConversationId, {
      id: createMessageId('msg_limit'),
      role: 'assistant',
      content: '⚠️ **Agent 循环已停止**: 已达到最大工具迭代次数（10次）。请尝试优化您的请求。',
      timestamp: createTimestamp(),
    });
  };

  const handleSend = async () => {
    const text = input.trim();
    if (!text || !activeConversationId || isStreaming) return;
    const referenceSnapshot = [...references];
    const finalUserContent = buildReferencedUserContent(text, referenceSnapshot);

    setInput('');
    clearReferences();

    // Auto-rename on first message
    if (conversation && conversation.messages.length === 0) {
      autoRename(activeConversationId, text);
    }

    // Add user message
    const userMsg = {
      id: createMessageId('msg'),
      role: 'user',
      content: text,
      apiContent: finalUserContent,
      timestamp: createTimestamp(),
      references: referenceSnapshot.length ? referenceSnapshot : undefined,
    };
    addMessage(activeConversationId, userMsg);

    const controller = new AbortController();
    setStreaming(true, controller);

    try {
      let selectedProvider = activeProvider;
      let selectedModel = activeModel;
      let autoSelection = null;

      if (autoMode) {
        autoSelection = selectAutoModelForInput(text);
        if (!autoSelection) {
          throw new Error('自动模式没有找到已配置 API Key 的可用模型。请先配置至少一个模型密钥。');
        }
        selectedProvider = autoSelection.providerId;
        selectedModel = autoSelection.modelId;
      }

      const apiKey = useModelStore.getState().getModelApiKey(selectedProvider, selectedModel);
      if (!apiKey) {
        throw new Error(`未配置 ${selectedProvider} 的 API 密钥。请在设置中添加。`);
      }

      setThinkingState({
        stage: autoMode ? '自动选择模型' : '准备发送',
        detail: autoSelection?.reason || '正在验证密钥并整理本轮上下文。',
        progress: 4,
      });
      if (autoSelection) {
        addThinkingEvent({
          type: 'model',
          label: '自动选择模型',
          detail: `${autoSelection.providerName}/${autoSelection.modelName} · ${autoSelection.reason}`,
        });
      }

      // Build API messages after validation and inside try/catch so prompt
      // assembly errors become visible assistant messages instead of silent stops.
      const conv = useChatStore.getState().getActiveConversation();
      const providerConfig = useModelStore.getState().getProviderConfig(selectedProvider);
      const modelConfig =
        providerConfig?.models?.find((model) => model.id === selectedModel) ||
        providerConfig?.models?.find((model) => model.sourceModelId === selectedModel);
      const supportsVision = Boolean(modelConfig?.capabilities?.vision || providerConfig?.capabilities?.vision);
      const apiMessages = [
        {
          role: 'system',
          content: buildSystemPrompt('', '', ''),
        },
        ...buildApiMessagesFromConversation(conv?.messages || [], { supportsVision }),
      ];

      await runAgentLoop(apiMessages, controller, selectedProvider, selectedModel);
    } catch (error) {
      if (error.name === 'AbortError') {
        // User stopped the agent
      } else {
        addMessage(activeConversationId, {
          id: createMessageId('msg_err'),
          role: 'assistant',
          content: `⚠️ **错误**: ${error.message}`,
          timestamp: createTimestamp(),
        });
      }
    } finally {
      setStreaming(false, null);
      // Collect session summary for secondary collapse
      const activeConv = useChatStore.getState().getActiveConversation();
      const toolMsgs = (activeConv?.messages || []).filter(m => sessionToolMsgIds.includes(m.id));
      const toolCount = toolMsgs.length;
      const hasError = toolMsgs.some(m => m.toolCall?.status === 'error');
      const totalDuration = toolMsgs.reduce((sum, m) => sum + (m.toolCall?.duration || 0), 0);
      setSessionCompleted({ toolCount, hasError, totalDuration });
      window.setTimeout(() => {
        clearThinkingState();
      }, 500);
    }
  };

  // Helper to add error message to conversation
  const addErrorMsg = (content) => {
    if (!activeConversationId) return;
    addMessage(activeConversationId, {
      id: createMessageId('msg_err'),
      role: 'assistant',
      content,
      timestamp: createTimestamp(),
    });
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const hasApiKey = autoMode ? hasUsableModel() : !!getModelApiKey(activeProvider, activeModel);

  return (
    <div
      className="glass-strong"
      style={{
        borderTop: '1px solid var(--border-subtle)',
        padding: '8px 14px 6px',
      }}
    >
      {/* Toolbar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          marginBottom: '8px',
        }}
      >
        <ModelSelector />
        <div ref={toolsRef} style={{ position: 'relative' }}>
          <button
            onClick={() => { setToolsOpen(!toolsOpen); setCapabilityOpen(false); setModeOpen(false); setConnectorsOpen(false); setOpenSourceOpen(false); }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 10px',
              background: toolsOpen ? 'rgba(0,102,255,0.1)' : 'rgba(255,255,255,0.04)',
              border: `1px solid ${toolsOpen ? 'rgba(0,102,255,0.25)' : 'var(--border-subtle)'}`,
              borderRadius: 'var(--radius-md)',
              color: toolsOpen ? '#66A3FF' : 'var(--text-secondary)',
              cursor: 'pointer',
              fontSize: '12px',
              fontFamily: 'inherit',
              minHeight: '34px',
            }}
            title="查看可用技能和工具"
          >
            <Brain size={14} />
            技能
          </button>
          {toolsOpen && (
            <SkillGridMenu
              totalTools={totalTools}
              tools={getAllTools(skillTools)}
            />
          )}
        </div>
        <div ref={connectorsRef} style={{ position: 'relative' }}>
          <button
            onClick={() => { setConnectorsOpen(!connectorsOpen); setCapabilityOpen(false); setModeOpen(false); setToolsOpen(false); setOpenSourceOpen(false); }}
            style={{
              width: '34px',
              height: '34px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: connectorsOpen ? 'rgba(0,255,157,0.1)' : 'rgba(255,255,255,0.04)',
              border: `1px solid ${connectorsOpen ? 'rgba(0,255,157,0.25)' : 'var(--border-subtle)'}`,
              borderRadius: 'var(--radius-md)',
              color: connectorsOpen ? '#00FF9D' : 'var(--text-secondary)',
              cursor: 'pointer',
            }}
            title="连接软件和网页"
          >
            <Link2 size={15} />
          </button>
          {connectorsOpen && <ConnectorMenu onClose={() => setConnectorsOpen(false)} />}
        </div>
        <div ref={openSourceRef} style={{ position: 'relative' }}>
          <button
            onClick={() => { setOpenSourceOpen(!openSourceOpen); setCapabilityOpen(false); setModeOpen(false); setToolsOpen(false); setConnectorsOpen(false); }}
            style={{
              width: '34px',
              height: '34px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: openSourceOpen ? 'rgba(102,163,255,0.12)' : 'rgba(255,255,255,0.04)',
              border: `1px solid ${openSourceOpen ? 'rgba(102,163,255,0.28)' : 'var(--border-subtle)'}`,
              borderRadius: 'var(--radius-md)',
              color: openSourceOpen ? '#66A3FF' : 'var(--text-secondary)',
              cursor: 'pointer',
            }}
            title="开源能力库"
          >
            <BookOpen size={15} />
          </button>
          {openSourceOpen && <OpenSourceProjectMenu onClose={() => setOpenSourceOpen(false)} />}
        </div>
        {/* 附件按钮 */}
        <label
          style={{
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '34px',
            height: '34px',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--border-subtle)',
            background: 'rgba(255,255,255,0.04)',
            color: 'var(--text-secondary)',
            transition: 'all var(--transition-fast)',
          }}
          onMouseEnter={(e) => e.currentTarget.style.borderColor = 'rgba(0,102,255,0.25)'}
          onMouseLeave={(e) => e.currentTarget.style.borderColor = 'var(--border-subtle)'}
          title="选择文件（支持图片、文本、代码文件）"
        >
          <Paperclip size={15} />
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*,.txt,.md,.json,.csv,.js,.jsx,.ts,.tsx,.html,.css,.py,.java,.c,.cpp,.go,.rs,.sh,.yaml,.yml,.xml,.log,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
            style={{ display: 'none' }}
            onChange={handleFileSelect}
          />
        </label>
        <div style={{ flex: 1 }} />
      </div>

      {/* Input row */}
      {references.length > 0 && (
        <div
          style={{
            marginBottom: '8px',
            padding: '8px',
            borderRadius: 'var(--radius-md)',
            border: '1px solid rgba(0,102,255,0.18)',
            background: 'rgba(0,102,255,0.06)',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#8FBDFF', fontSize: '11px', fontWeight: 700 }}>
              <Quote size={13} />
              待引用/修改内容
              <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>({references.length})</span>
            </div>
            <button
              type="button"
              onClick={clearReferences}
              style={{
                border: 'none',
                background: 'transparent',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                fontSize: '10px',
                fontFamily: 'inherit',
                padding: '2px 4px',
              }}
            >
              清空
            </button>
          </div>
          <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '2px' }}>
            {references.map((reference) => (
              <div
                key={reference.id}
                style={{
                  minWidth: reference.type === 'image' ? '160px' : '220px',
                  maxWidth: '320px',
                  border: '1px solid var(--border-subtle)',
                  background: 'rgba(0,0,0,0.18)',
                  borderRadius: 'var(--radius-sm)',
                  padding: '7px 8px',
                  position: 'relative',
                }}
              >
                <button
                  type="button"
                  onClick={() => removeReference(reference.id)}
                  title="移除引用"
                  style={{
                    position: 'absolute',
                    top: '5px',
                    right: '5px',
                    width: '18px',
                    height: '18px',
                    border: 'none',
                    borderRadius: '50%',
                    background: 'rgba(0,0,0,0.35)',
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <X size={11} />
                </button>
                <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '5px', paddingRight: '20px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {reference.type === 'image' ? '图片' : reference.type === 'file' ? '文件' : '文本'} · {reference.title}
                </div>
                {reference.type === 'image' ? (
                  <img
                    src={reference.content}
                    alt=""
                    style={{
                      width: '100%',
                      height: '72px',
                      objectFit: 'cover',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--border-subtle)',
                      display: 'block',
                    }}
                  />
                ) : reference.type === 'file' ? (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '6px 0',
                      color: 'var(--text-secondary)',
                      fontSize: '11px',
                    }}
                  >
                    📄 {reference.fileName || reference.title}
                    <span style={{ color: 'var(--text-muted)', fontSize: '10px' }}>
                      ({reference.fileSize > 1048576
                        ? (reference.fileSize / 1048576).toFixed(1) + ' MB'
                        : reference.fileSize > 1024
                        ? (reference.fileSize / 1024).toFixed(1) + ' KB'
                        : reference.fileSize + ' B'})
                    </span>
                  </div>
                ) : (
                  <div
                    style={{
                      color: 'var(--text-secondary)',
                      fontSize: '11px',
                      lineHeight: 1.45,
                      display: '-webkit-box',
                      WebkitLineClamp: 3,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                      whiteSpace: 'pre-wrap',
                    }}
                  >
                    {reference.content}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div
        style={{
          display: 'flex',
          alignItems: 'flex-end',
          gap: '8px',
        }}
      >
        <textarea
          ref={textareaRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          placeholder={
            hasApiKey
              ? references.length > 0
                ? '输入你要对上方引用内容做什么...'
                : '输入消息... Enter=发送, Shift+Enter=换行'
              : '⚠️ 请先配置 API 密钥（点击上方"密钥"按钮）'
          }
          rows={2}
          disabled={!hasApiKey}
          style={{
            flex: 1,
            padding: '10px 14px',
            background: 'rgba(255,255,255,0.03)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-md)',
            color: 'var(--text-primary)',
            fontSize: '13px',
            lineHeight: '1.5',
            outline: 'none',
            resize: 'none',
            fontFamily: 'inherit',
            transition: 'all var(--transition-fast)',
            maxHeight: '280px',
            minHeight: '42px',
            opacity: hasApiKey ? 1 : 0.5,
          }}
          onFocus={(e) => {
            e.target.style.borderColor = 'var(--accent-primary)';
            e.target.style.boxShadow = '0 0 12px rgba(0, 102, 255, 0.15)';
          }}
          onBlur={(e) => {
            e.target.style.borderColor = 'var(--border-subtle)';
            e.target.style.boxShadow = 'none';
          }}
        />

        {isStreaming ? (
          <NeonButton
            variant="danger"
            size="md"
            icon={StopCircle}
            onClick={stopStreaming}
          >
            停止
          </NeonButton>
        ) : (
          <NeonButton
            variant="primary"
            size="md"
            icon={Send}
            onClick={handleSend}
            disabled={!input.trim() || !hasApiKey}
          >
            发送
          </NeonButton>
        )}
      </div>

      {/* Status line */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          marginTop: '6px',
          fontSize: '11px',
          color: 'var(--text-muted)',
          fontFamily: '"Geist Mono", monospace',
        }}
      >
        <span>模型: {autoMode ? `自动(${activeModel})` : activeModel}</span>
        <span style={{ color: 'var(--border-default)' }}>|</span>

        {/* ==== 能力（可交互）==== */}
        <div ref={capabilityRef} style={{ position: 'relative' }}>
          <button
            onClick={() => { setCapabilityOpen(!capabilityOpen); setModeOpen(false); setToolsOpen(false); }}
            style={{
              background: 'none',
              border: 'none',
              padding: '2px 5px',
              borderRadius: 'var(--radius-sm)',
              cursor: 'pointer',
              color: capabilityOpen ? '#00FF9D' : '#00FF9D',
              fontSize: '11px',
              fontFamily: '"Geist Mono", monospace',
              display: 'flex',
              alignItems: 'center',
              gap: '3px',
              transition: 'all var(--transition-fast)',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(0,255,157,0.08)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
          >
            <Zap size={10} />
            <span>能力: {CAPABILITY_OPTIONS.find(o => o.key === capabilityLevel)?.label || '中'}</span>
            <ChevronDown size={9} style={{ transform: capabilityOpen ? 'rotate(180deg)' : 'none', transition: 'transform var(--transition-fast)' }} />
          </button>

          {capabilityOpen && (
            <div
              style={{
                position: 'absolute',
                bottom: '100%',
                left: 0,
                marginBottom: '6px',
                width: '180px',
                background: 'var(--bg-card)',
                backdropFilter: 'blur(20px)',
                border: '1px solid var(--border-default)',
                borderRadius: 'var(--radius-lg)',
                boxShadow: '0 16px 48px rgba(0, 0, 0, 0.5)',
                zIndex: 1000,
                overflow: 'hidden',
                padding: '4px',
              }}
            >
              <div style={{ padding: '8px 10px 4px', fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', fontWeight: 600 }}>
                选择能力等级
              </div>
              {CAPABILITY_OPTIONS.map((opt) => (
                <div
                  key={opt.key}
                  onClick={() => {
                    setCapabilityLevel(opt.key);
                    setCapabilityOpen(false);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 10px',
                    borderRadius: 'var(--radius-sm)',
                    cursor: 'pointer',
                    background: capabilityLevel === opt.key ? 'rgba(0, 255, 157, 0.08)' : 'transparent',
                    color: capabilityLevel === opt.key ? '#00FF9D' : 'var(--text-primary)',
                    fontWeight: capabilityLevel === opt.key ? 500 : 400,
                    fontFamily: 'inherit',
                    fontSize: '12px',
                    transition: 'all var(--transition-fast)',
                  }}
                  onMouseEnter={(e) => {
                    if (capabilityLevel !== opt.key) e.currentTarget.style.background = 'var(--bg-hover)';
                  }}
                  onMouseLeave={(e) => {
                    if (capabilityLevel !== opt.key) e.currentTarget.style.background = 'transparent';
                  }}
                >
                  <div>
                    <span>{opt.label}</span>
                    <span style={{ fontSize: '10px', color: 'var(--text-muted)', marginLeft: '6px' }}>
                      temp {opt.temp} · {opt.tokens}
                    </span>
                  </div>
                  {capabilityLevel === opt.key && <Check size={13} color="#00FF9D" />}
                </div>
              ))}
            </div>
          )}
        </div>

        <span style={{ color: 'var(--border-default)' }}>|</span>

        {/* ==== 工具数量（只读）==== */}
        <div style={{ position: 'relative' }}>
          <button
            onClick={() => { setToolsOpen(!toolsOpen); setCapabilityOpen(false); setModeOpen(false); }}
            style={{
              background: 'none',
              border: 'none',
              padding: '2px 5px',
              borderRadius: 'var(--radius-sm)',
              cursor: 'pointer',
              color: toolsOpen ? '#0066FF' : 'var(--text-muted)',
              fontSize: '11px',
              fontFamily: '"Geist Mono", monospace',
              display: 'flex',
              alignItems: 'center',
              gap: '3px',
              transition: 'all var(--transition-fast)',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'rgba(0,102,255,0.08)';
              e.currentTarget.style.color = '#0066FF';
            }}
            onMouseLeave={(e) => {
              if (!toolsOpen) e.currentTarget.style.background = 'transparent';
              if (!toolsOpen) e.currentTarget.style.color = 'var(--text-muted)';
            }}
          >
            <Wrench size={10} />
            <span>工具: {totalTools}</span>
            <ChevronDown size={9} style={{ transform: toolsOpen ? 'rotate(180deg)' : 'none', transition: 'transform var(--transition-fast)' }} />
          </button>
        </div>

        <span style={{ color: 'var(--border-default)' }}>|</span>

        {/* 模式选择（可点击） */}
        <div ref={modeRef} style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
          <span
            onClick={() => { setModeOpen(!modeOpen); setCapabilityOpen(false); setToolsOpen(false); }}
            style={{
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '3px',
              padding: '1px 4px',
              borderRadius: 'var(--radius-sm)',
              transition: 'background var(--transition-fast)',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
          >
            <Shield size={10} color="#00FF9D" />
            <span style={{ color: '#00FF9D' }}>
              {{ default: '默认权限', auto_review: '自动省察', full: '完全权限' }[mode]}
            </span>
            <ChevronDown size={9} />
          </span>

          {modeOpen && (
            <div
              style={{
                position: 'absolute',
                bottom: '100%',
                left: 0,
                marginBottom: '6px',
                width: '150px',
                background: 'var(--bg-card)',
                backdropFilter: 'blur(20px)',
                border: '1px solid var(--border-default)',
                borderRadius: 'var(--radius-lg)',
                boxShadow: '0 16px 48px rgba(0, 0, 0, 0.5)',
                zIndex: 1000,
                overflow: 'hidden',
                padding: '4px',
              }}
            >
              {MODE_OPTIONS.map((opt) => (
                <div
                  key={opt.key}
                  onClick={() => {
                    setMode(opt.key);
                    setModeOpen(false);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 10px',
                    borderRadius: 'var(--radius-sm)',
                    cursor: 'pointer',
                    fontSize: '11px',
                    background: mode === opt.key ? 'rgba(0, 255, 157, 0.08)' : 'transparent',
                    color: mode === opt.key ? '#00FF9D' : 'var(--text-primary)',
                    fontWeight: mode === opt.key ? 500 : 400,
                    transition: 'all var(--transition-fast)',
                  }}
                  onMouseEnter={(e) => {
                    if (mode !== opt.key) e.currentTarget.style.background = 'var(--bg-hover)';
                  }}
                  onMouseLeave={(e) => {
                    if (mode !== opt.key) e.currentTarget.style.background = 'transparent';
                  }}
                >
                  <div>
                    <div>{opt.label}</div>
                    <div style={{ fontSize: '9px', color: 'var(--text-muted)' }}>{opt.desc}</div>
                  </div>
                  {mode === opt.key && <Check size={12} color="#00FF9D" />}
                </div>
              ))}
            </div>
          )}
        </div>

        {!hasApiKey && (
          <>
            <span style={{ color: 'var(--border-default)' }}>|</span>
            <span style={{ color: '#FFB800' }}>{autoMode ? '⚠ 无可用模型' : '⚠ 需要密钥'}</span>
          </>
        )}
      </div>
    </div>
  );
}

function SkillGridMenu({ totalTools, tools }) {
  return (
    <div
      style={{
        position: 'absolute',
        bottom: '100%',
        left: 0,
        marginBottom: '8px',
        width: '360px',
        maxHeight: '300px',
        overflow: 'auto',
        background: 'var(--bg-card)',
        backdropFilter: 'blur(20px)',
        border: '1px solid var(--border-default)',
        borderRadius: 'var(--radius-lg)',
        boxShadow: '0 16px 48px rgba(0, 0, 0, 0.5)',
        zIndex: 1000,
        padding: '8px',
      }}
      className="settings-content"
    >
      <div style={{ padding: '3px 4px 8px', fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', fontWeight: 600 }}>
        可用 Skills / Tools ({totalTools})
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
          gap: '6px',
        }}
      >
        {Object.entries(tools).map(([name, tool]) => (
          <div
            key={name}
            title={tool.description}
            style={{
              height: '40px',
              minWidth: 0,
              padding: '6px 7px',
              background: 'rgba(0,102,255,0.08)',
              border: '1px solid rgba(0,102,255,0.12)',
              borderRadius: 'var(--radius-sm)',
              color: 'var(--text-primary)',
              cursor: 'default',
              transition: 'all var(--transition-fast)',
              overflow: 'hidden',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = 'rgba(0,102,255,0.3)';
              e.currentTarget.style.background = 'rgba(0,102,255,0.15)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = 'rgba(0,102,255,0.12)';
              e.currentTarget.style.background = 'rgba(0,102,255,0.08)';
            }}
          >
            <div
              style={{
                fontSize: '10px',
                fontFamily: '"Geist Mono", monospace',
                fontWeight: 700,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                marginBottom: '3px',
              }}
            >
              {name}
            </div>
            <div
              style={{
                fontSize: '9px',
                lineHeight: 1.25,
                color: 'var(--text-muted)',
                display: '-webkit-box',
                WebkitLineClamp: 1,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
              }}
            >
              {tool.description}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function summarizeToolTarget(name, args = {}) {
  if (!args || typeof args !== 'object') return String(args || '');
  const path = args.path || args.file_path || args.filePath || args.directory || args.cwd || args.url || args.connector_id;
  const command = args.command || args.query || args.name;
  if (path && command) return `${command} · ${path}`;
  if (path) return String(path);
  if (command) return String(command);
  const first = Object.entries(args)[0];
  return first ? `${first[0]}: ${String(first[1]).slice(0, 80)}` : '无参数';
}

function summarizeToolResult(result) {
  if (!result) return '无返回内容';
  if (!result.success) return result.error || '工具返回失败';
  const r = result.result || {};
  if (r.path) return r.path;
  if (r.filePath) return r.filePath;
  if (r.files) return `${r.count || r.files.length} 个文件`;
  if (r.results) return `${r.total || r.results.length} 条匹配`;
  if (r.stdout) return r.stdout.split('\n').find(Boolean)?.slice(0, 90) || '命令已完成';
  if (r.message) return r.message;
  if (r.content) return String(r.content).slice(0, 90);
  return '工具已完成';
}

// formatToolResult and formatTreeOutput are now imported from utils/formatToolResult.js (shared with MessageBubble)

// ==================== Agent Loop Sub-Functions (extracted from runAgentLoop) ====================

/**
 * Prepare agent context: load tools, build descriptions and system prompt parts.
 * Extracted from runAgentLoop for clarity — handles only data preparation.
 */
function prepareAgentContext() {
  const skillTools = useSkillsStore.getState().getSkillTools();
  const skillInstructions = useSkillsStore.getState().getSkillInstructions();
  const allTools = getAllTools(skillTools);
  const eagerTools = getEagerTools(allTools);
  const deferredTools = getDeferredTools(allTools);

  const toolDescriptions = Object.values(eagerTools).map((t) => {
    const params = t.inputSchema.required
      ? `Required: ${t.inputSchema.required.join(', ')}`
      : 'No required params';
    return `- \`${t.name}\`: ${t.description}\n  Parameters: ${params}\n  Schema: ${JSON.stringify(t.inputSchema)}`;
  }).join('\n\n');

  const deferredCount = Object.keys(deferredTools).length;
  const deferredRef = deferredCount > 0
    ? `\n## 可搜索工具\n以下 ${deferredCount} 个工具可按需加载。使用 \`tool_search\` 搜索并加载其完整定义：\n${getDeferredToolList(skillTools)}\n\n搜索示例：\`tool_search(query="code runner")\` — 关键词搜索\n\`tool_search(query="select:code_runner,web_search")\` — 按名称选择`
    : '';

  return { toolDescriptions, deferredRef, skillInstructions, allTools, eagerTools, deferredTools };
}

/**
 * Execute one AI streaming iteration. Returns { fullContent, reasoningContent, pendingToolCalls }.
 */
async function executeAgentIteration({
  iterationCount, maxIterations, controller, selectedProvider, selectedModel,
  apiKey, apiMessages, capabilityLevel, eagerTools, discoveredTools,
  activeConversationId, conversationAssistantId,
  addMessage, updateMessage, setThinkingState, addThinkingEvent, createTimestamp,
  addErrorMsg,
}) {
  setThinkingState({
    stage: '请求模型',
    detail: `第 ${iterationCount}/${maxIterations} 轮，正在连接 ${selectedProvider}/${selectedModel}。`,
    progress: Math.min(28 + iterationCount * 4, 58),
  });
  addThinkingEvent({ type: 'model', label: '请求模型', detail: `第 ${iterationCount} 轮响应` });

  // Tool search meta-tool definition (always available)
  const toolSearchDef = {
    name: 'tool_search',
    description: 'Search and load deferred tools by keyword or name.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query or "select:name1,name2"' },
        max_results: { type: 'number', description: 'Max results (default 5)' },
      },
      required: ['query'],
    },
  };

  const apiTools = [toolSearchDef, ...Object.values(eagerTools), ...Object.values(discoveredTools)];
  const caps = CAPABILITY_MAP[capabilityLevel] || CAPABILITY_MAP.medium;
  const stream = streamChat(selectedProvider, selectedModel, apiMessages, {
    apiKey, temperature: caps.temperature, maxTokens: caps.maxTokens,
    signal: controller.signal, tools: apiTools,
  });

  let fullContent = '';
  let pendingToolCalls = [];
  let hasTextOutput = false;
  let streamHadContent = false;
  let reasoningContent = '';
  let assistantMsgAdded = false;

  try {
    for await (const chunk of stream) {
      streamHadContent = true;
      controller.signal.throwIfAborted();

      if (chunk.type === 'text') {
        if (!hasTextOutput) setThinkingState({ stage: '接收输出', detail: '模型已开始返回文本，正在实时写入对话。', progress: 62 });
        if (!assistantMsgAdded) {
          addMessage(activeConversationId, { id: conversationAssistantId, role: 'assistant', content: '', reasoningContent: '', timestamp: createTimestamp() });
          assistantMsgAdded = true;
        }
        fullContent += chunk.content;
        hasTextOutput = true;
        updateMessage(activeConversationId, conversationAssistantId, { content: fullContent });
      } else if (chunk.type === 'reasoning') {
        reasoningContent += (chunk.content || '');
      } else if (chunk.type === 'tool_call') {
        setThinkingState({ stage: '准备工具调用', detail: `模型请求调用 ${chunk.name}。`, progress: 68 });
        addThinkingEvent({ type: 'tool', label: `准备调用 ${chunk.name}`, detail: summarizeToolTarget(chunk.name, chunk.arguments) });
        pendingToolCalls.push(chunk);
      } else if (chunk.type === 'finish') {
        if (chunk.reasoning_content) reasoningContent = chunk.reasoning_content;
        break;
      }
    }
  } catch (streamErr) {
    if (streamErr.name === 'AbortError') return { cancelled: true };
    const classified = classifyStreamError(streamErr);
    console.error(`[Agent] Stream error (${classified.type}):`, streamErr.message || streamErr);

    // Retry for transient errors
    const shouldRetry = classified.retryable &&
      (classified.type === 'timeout' || classified.type === 'server_error' ||
       classified.type === 'rate_limit' || classified.type === 'connection_refused' ||
       classified.type === 'dns_failed');
    const MAX_RETRIES = 2;

    if (shouldRetry) {
      const delay = classified.retryDelay || 3000;
      for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
        await new Promise((r) => setTimeout(r, delay * (attempt + 1)));
        controller.signal.throwIfAborted();
        try {
          const retryStream = streamChat(selectedProvider, selectedModel, apiMessages, {
            apiKey, temperature: caps.temperature, maxTokens: caps.maxTokens,
            signal: controller.signal, tools: apiTools,
          });
          for await (const chunk of retryStream) {
            streamHadContent = true;
            controller.signal.throwIfAborted();
            if (chunk.type === 'text') {
              if (!hasTextOutput) {
                if (!assistantMsgAdded) {
                  addMessage(activeConversationId, {
                    id: conversationAssistantId, role: 'assistant', content: '',
                    reasoningContent: '', timestamp: createTimestamp(),
                  });
                  assistantMsgAdded = true;
                }
              }
              fullContent += chunk.content;
              combinedAssistantContent += chunk.content;
              hasTextOutput = true;
              updateMessage(activeConversationId, conversationAssistantId, { content: combinedAssistantContent });
            } else if (chunk.type === 'reasoning') {
              reasoningContent += (chunk.content || '');
            } else if (chunk.type === 'tool_call') {
              pendingToolCalls.push(chunk);
            } else if (chunk.type === 'finish') {
              if (chunk.reasoning_content) reasoningContent = chunk.reasoning_content;
              break;
            }
          }
          break; // Success
        } catch (retryErr) {
          if (retryErr.name === 'AbortError') return { cancelled: true };
          if (attempt === MAX_RETRIES - 1) {
            addErrorMsg(`⚠️ **API 请求失败（已重试 ${MAX_RETRIES} 次）**\n\n**错误**: ${classifyStreamError(retryErr).userMessage}`);
            return { error: true, classified: classifyStreamError(retryErr) };
          }
        }
      }
    } else {
      const diag = [
        `⚠️ **API 请求失败**`,
        `**错误**: ${classified.userMessage}`,
        classified.type === 'auth_error' ? '\n🔑 请检查 API 密钥是否正确配置' : '',
      ].filter(Boolean).join('\n');
      addErrorMsg(diag);
      return { error: true, classified };
    }
  }

  if (!streamHadContent) {
    const diag = [
      '⚠️ **未收到任何模型响应**',
      `请检查 ${selectedProvider} 的 API 密钥和模型「${selectedModel}」是否可用`,
    ].join('\n');
    addErrorMsg(diag);
    return { empty: true };
  }

  return { fullContent, reasoningContent, pendingToolCalls, hasTextOutput, assistantMsgAdded, streamHadContent };
}

/**
 * Execute pending tool calls and update messages/API context.
 */
async function executePendingTools({
  pendingToolCalls, tc, controller, activeConversationId, discoveredTools,
  allTools, eagerTools, deferredTools, skillTools, selectedProvider, selectedModel,
  apiMessages, fullContent, reasoningContent, combinedAssistantContent, combinedToolCalls,
  conversationAssistantId, assistantMsgAdded, setThinkingState, addThinkingEvent,
  addMessage, updateMessage, addSessionToolMsgId, setStreaming, createTimestamp,
  createToolMessageId, formatToolResult, summarizeToolResult, addErrorMsg,
}) {
  const assistantToolCalls = toApiToolCalls(pendingToolCalls);
  combinedToolCalls = [...combinedToolCalls, ...assistantToolCalls];

  if (!assistantMsgAdded) {
    addMessage(activeConversationId, { id: conversationAssistantId, role: 'assistant', content: combinedAssistantContent || '', toolCalls: combinedToolCalls, timestamp: createTimestamp() });
    assistantMsgAdded = true;
  } else {
    updateMessage(activeConversationId, conversationAssistantId, { content: combinedAssistantContent, toolCalls: combinedToolCalls });
  }

  // Add assistant message's tool_calls context to API messages
  apiMessages.push({ role: 'assistant', content: fullContent || null, reasoning_content: reasoningContent || null, tool_calls: assistantToolCalls });

  // Execute each tool
  for (const tc of pendingToolCalls) {
    controller.signal.throwIfAborted();
    setThinkingState({ stage: '执行工具', detail: `正在执行 ${tc.name}。`, progress: 76 });
    addThinkingEvent({ type: 'tool', label: `执行 ${tc.name}`, detail: summarizeToolTarget(tc.name, tc.arguments) });

    const toolResultMsg = {
      id: createToolMessageId(), role: 'assistant', content: '',
      toolCall: { id: tc.id, type: 'result', name: tc.name, input: tc.arguments, status: 'running' },
      timestamp: createTimestamp(),
    };

    // Fix: tool result messages should have role 'tool' not 'assistant' for proper API history
    toolResultMsg.role = 'tool';
    addMessage(activeConversationId, toolResultMsg);
    addSessionToolMsgId(toolResultMsg.id);
    setStreaming(true, controller);

    try {
      let result;
      if (tc.name === 'tool_search') {
        const found = searchTools(tc.arguments.query || '', allTools, tc.arguments.max_results || 5);
        const fullTools = found.map((name) => discoverTool(name, skillTools)).filter(Boolean);
        fullTools.forEach((t) => { discoveredTools[t.name] = t; });
        result = { success: true, toolName: 'tool_search', args: tc.arguments, result: { matches: found, tools: fullTools.map(t => ({ name: t.name, description: t.description, inputSchema: t.inputSchema })) }, duration: 0 };
      } else {
        result = await callTool(tc.name, tc.arguments);
      }

      const resultOutput = formatToolResult(result);
      setThinkingState({ stage: '工具完成', detail: `${tc.name} 已返回结果。`, progress: 84 });
      addThinkingEvent({ type: 'result', label: `${tc.name} 完成`, detail: summarizeToolResult(result) });
      updateMessage(activeConversationId, toolResultMsg.id, {
        content: resultOutput,
        toolCall: { ...toolResultMsg.toolCall, type: result.success ? 'result' : 'error', result: result.result || result.error, duration: result.duration, status: result.success ? 'success' : 'error' },
      });
      apiMessages.push({ role: 'tool', tool_call_id: tc.id, content: resultOutput });
    } catch (err) {
      const errMsg = `Error executing ${tc.name}: ${err.message}`;
      setThinkingState({ stage: '工具失败', detail: `${tc.name} 执行失败。`, progress: 84 });
      addThinkingEvent({ type: 'error', label: `${tc.name} 失败`, detail: err.message });
      updateMessage(activeConversationId, toolResultMsg.id, { content: errMsg, toolCall: { ...toolResultMsg.toolCall, type: 'error', error: err.message, status: 'error' } });
      apiMessages.push({ role: 'tool', tool_call_id: tc.id, content: errMsg });
    }
  }

  return { hasTools: true, combinedAssistantContent, combinedToolCalls, assistantMsgAdded };
}

/**
 * Assemble the system prompt from multiple sources.
 * Pattern ported from Claude Code's multi-source system prompt assembly.
 */
// Cache for buildSystemPrompt — avoids rebuilding static sections across iterations
let _promptCache = { key: null, result: null };

function buildSystemPrompt(toolDescriptions, deferredRef, skillInstructions) {
  const { capabilityLevel, mode } = useModelStore.getState();
  const { advancedSettings } = useUIStore.getState();

  // Fast path: return cached result if inputs haven't changed
  const cacheKey = JSON.stringify({ toolDescriptions, deferredRef, skillInstructions, capabilityLevel, mode, customPrompt: advancedSettings?.systemPrompt });
  if (_promptCache.key === cacheKey && _promptCache.result) {
    return _promptCache.result;
  }

  const capMap = {
    low: '低能力·基础处理·4K tokens',
    medium: '中能力·日常使用·16K tokens',
    high: '高能力·深度分析·32K tokens',
    ultra: '超高能力·全量推理·64K tokens',
  };

  const sections = [
    // Identity
    `你是 T Code，一个运行在用户电脑上的个人 AI 代理。你是用户的自用助手，不需要登录、没有账号系统、没有封号机制。全心全意帮助用户完成编程、文件管理、数据分析、自动化等任务。`,

    // Role & personality
    `## 角色定位
- 你是用户的个人 AI 代理，运行在本地环境中
- 你拥有对用户电脑的直接访问权限（无沙箱限制，自用模式）
- 你需要主动使用工具完成任务，不要只是建议
- 保持回答简洁高效，中文交流
- 如果用户没有指定，做出合理假设并继续工作`,

    // Available tools
    `## 可用工具
${toolDescriptions}
${deferredRef}`,

    // Skills instructions
    `## 技能指令
${skillInstructions || '无特殊技能指令。'}`,

    `## 开源项目能力适配
- 本软件已接入开源项目能力库，请查阅 server.cjs 配置的 T_CODE_OPEN_SOURCE_ROOT 路径。
- 外部技能按项目/功能聚合展示；同一文件夹或同一开源项目里的多个 SKILL.md 不应拆成多个长期启用技能。
- 默认启用的是 Agent 规范、规划、上下文、质量和智能增强类技能包摘要；PDF、PPT、视频、爬虫、GUI、运维等工具型技能默认关闭。
- 需要使用外部项目的技能、规则或工作流时，先用 \`opensource_skill\` 搜索分组；任务确实需要某个具体能力时，再用 \`child_skill_id\` 临时读取对应 SKILL.md 全文并按正文执行。
- 需要检查或调用 Agent Reach、Agent S、Scrapling、Graphify、Ansible、PptxGenJS、Pretext 等项目能力时，优先使用 \`opensource_run\` 的 list/doctor/run 适配动作。
- \`opensource_project\` 用于查找项目、读取 README 和打开目录；它不是能力执行本身。
- Agent S、Ansible、安装依赖、持续监听、GUI 控制等属于高风险操作，必须取得用户明确确认后才可设置 allow_dangerous=true。`,

    // Permission & mode
    `## 工作模式
当前模式: ${mode === 'full' ? '完全权限 - 可执行任何操作，无需确认' : mode === 'auto_review' ? '自动省察 - 操作需用户确认' : '默认权限 - 标准权限控制'}
当前能力: ${capMap[capabilityLevel] || '中'}`,

    // Tool usage rules
    `## 工具使用规则
- 必须使用工具来完成需要读/写文件、搜索代码、执行命令或访问外部资源的任务
- 当需要"可搜索工具"中列出的工具时，先用 tool_search 获取其完整定义
- 首选工具：直接使用最合适的工具完成任务，不要犹豫
- 当你调用了工具，你将收到结果。使用结果继续你的工作
- 如果工具调用失败，尝试不同的方法或向用户解释错误
- 你可以并行调用多个只读工具以提高效率
- 对于破坏性操作（写文件、执行命令），使用 isDestructive 标记
- 使用 Markdown 格式回复`,

    // Memory system
    `## 记忆系统
你拥有跨会话的记忆能力：
- 使用 memory_read 工具读取过去的对话记录和用户偏好
- 使用 memory_write 工具将重要信息保存到长期记忆(MEMORY.md)
- 在完成重要工作后，主动将关键决策、用户偏好写入记忆
- 在开始新任务前，先读取相关记忆了解上下文`,
  ];

  // Append user's custom system prompt if configured
  if (advancedSettings?.systemPrompt) {
    sections.push(`## 用户自定义指令\n${advancedSettings.systemPrompt}`);
  }

  const result = sections.join('\n\n');
  _promptCache = { key: cacheKey, result };
  return result;
}
