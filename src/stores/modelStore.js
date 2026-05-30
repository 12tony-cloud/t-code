import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// ==================== API Key Obfuscation ====================
// Simple encoding to prevent plain-text exposure in localStorage/DevTools.
// NOT cryptographic security — prevents casual inspection only.
// For production, integrate with electron-safeStorage or keytar.

const KEY_OBFUSCATOR = {
  _key: undefined,
  VERSION: 2, // Bump on obfuscation changes; old keys auto-migrated

  _derive() {
    // Derive a stable key from more resilient machine-specific entropy.
    // Uses only properties that rarely change: timezone + platform + language family.
    // Screen resolution and full userAgent removed (breaks on monitor change / browser update).
    const languageFamily = (navigator.language || 'en').slice(0, 2); // 'zh', 'en', etc.
    const platform = navigator.platform || 'unknown';
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const raw = [
      platform,
      languageFamily,
      timeZone,
      't-code-key-salt-v2',
    ].join('|');
    let hash = 0;
    for (let i = 0; i < raw.length; i++) {
      const ch = raw.charCodeAt(i);
      hash = ((hash << 5) - hash + ch) | 0;
    }
    this._key = Math.abs(hash).toString(36).padStart(8, '0');
    return this._key;
  },

  encode(plaintext) {
    if (!plaintext) return '';
    const key = this._derive();
    const encoded = Array.from(plaintext, (ch, i) =>
      String.fromCharCode(ch.charCodeAt(0) ^ key.charCodeAt(i % key.length))
    ).join('');
    // Prefix with version marker so we can detect stale encodings
    return 'v' + this.VERSION + ':' + btoa(encodeURIComponent(encoded));
  },

  decode(encoded) {
    if (!encoded) return '';
    try {
      // Handle versioned encoding
      let payload = encoded;
      if (encoded.startsWith('v')) {
        const colonIdx = encoded.indexOf(':');
        if (colonIdx > 0) {
          const version = parseInt(encoded.slice(1, colonIdx), 10);
          if (version >= 1) {
            payload = encoded.slice(colonIdx + 1);
          }
        }
      }
      const key = this._derive();
      const decoded = decodeURIComponent(atob(payload));
      return Array.from(decoded, (_, i) =>
        String.fromCharCode(decoded.charCodeAt(i) ^ key.charCodeAt(i % key.length))
      ).join('');
    } catch {
      // If decoding fails (e.g., browser fingerprint changed), return empty
      // The user will need to re-enter their key — but we don't corrupt state
      console.warn('[ModelStore] Failed to decode API key — fingerprint may have changed');
      return '';
    }
  },
};

export const PROVIDERS = {
  openai: {
    id: 'openai',
    name: 'OpenAI',
    models: [
      { id: 'gpt-4o', name: 'GPT-4o', maxTokens: 128000, capabilities: { vision: true, tools: true, reasoning: false } },
      { id: 'gpt-4o-mini', name: 'GPT-4o Mini', maxTokens: 128000, capabilities: { vision: true, tools: true, reasoning: false } },
      { id: 'gpt-4-turbo', name: 'GPT-4 Turbo', maxTokens: 128000, capabilities: { vision: false, tools: true, reasoning: false } },
      { id: 'o1', name: 'o1', maxTokens: 200000, capabilities: { vision: false, tools: false, reasoning: true } },
      { id: 'o3-mini', name: 'o3-mini', maxTokens: 200000, capabilities: { vision: false, tools: false, reasoning: true } },
    ],
    defaultModel: 'gpt-4o',
    apiBase: 'https://api.openai.com/v1',
    requiresAuth: true,
  },
  anthropic: {
    id: 'anthropic',
    name: 'Anthropic',
    models: [
      { id: 'claude-sonnet-4-20250514', name: 'Claude Sonnet 4', maxTokens: 200000, capabilities: { vision: true, tools: true, reasoning: true } },
      { id: 'claude-3-5-sonnet-20241022', name: 'Claude 3.5 Sonnet', maxTokens: 200000, capabilities: { vision: true, tools: true, reasoning: true } },
      { id: 'claude-3-5-haiku-20241022', name: 'Claude 3.5 Haiku', maxTokens: 200000, capabilities: { vision: true, tools: true, reasoning: false } },
      { id: 'claude-opus-4-20250514', name: 'Claude Opus 4', maxTokens: 200000, capabilities: { vision: true, tools: true, reasoning: true } },
    ],
    defaultModel: 'claude-sonnet-4-20250514',
    apiBase: 'https://api.anthropic.com/v1',
    requiresAuth: true,
  },
  google: {
    id: 'google',
    name: 'Google',
    models: [
      { id: 'gemini-2.5-pro-exp-03-25', name: 'Gemini 2.5 Pro', maxTokens: 1048576, capabilities: { vision: true, tools: true, reasoning: false } },
      { id: 'gemini-2.0-flash', name: 'Gemini 2.0 Flash', maxTokens: 1048576, capabilities: { vision: true, tools: true, reasoning: false } },
    ],
    defaultModel: 'gemini-2.5-pro-exp-03-25',
    apiBase: 'https://generativelanguage.googleapis.com/v1beta',
    requiresAuth: true,
  },
  deepseek: {
    id: 'deepseek',
    name: 'DeepSeek',
    models: [
      { id: 'deepseek-chat', name: 'DeepSeek-V3', maxTokens: 65536, capabilities: { vision: false, tools: true, reasoning: false } },
      { id: 'deepseek-reasoner', name: 'DeepSeek-R1', maxTokens: 65536, capabilities: { vision: false, tools: true, reasoning: true } },
      { id: 'deepseek-v4-pro', name: 'DeepSeek-V4 Pro', maxTokens: 65536, capabilities: { vision: true, tools: true, reasoning: false } },
      { id: 'deepseek-v4-flash', name: 'DeepSeek-V4 Flash', maxTokens: 65536, capabilities: { vision: true, tools: true, reasoning: false } },
    ],
    defaultModel: 'deepseek-chat',
    apiBase: 'https://api.deepseek.com/v1',
    requiresAuth: true,
  },
  qwen: {
    id: 'qwen',
    name: '通义千问',
    models: [
      { id: 'qwen-max', name: 'Qwen-Max', maxTokens: 32768, capabilities: { vision: false, tools: true, reasoning: false } },
      { id: 'qwen-plus', name: 'Qwen-Plus', maxTokens: 131072, capabilities: { vision: false, tools: true, reasoning: false } },
      { id: 'qwen-turbo', name: 'Qwen-Turbo', maxTokens: 131072, capabilities: { vision: false, tools: true, reasoning: false } },
    ],
    defaultModel: 'qwen-max',
    apiBase: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    requiresAuth: true,
  },
  zhipu: {
    id: 'zhipu',
    name: '智谱GLM',
    models: [
      { id: 'glm-4', name: 'GLM-4', maxTokens: 128000, capabilities: { vision: false, tools: true, reasoning: false } },
      { id: 'glm-4-flash', name: 'GLM-4 Flash', maxTokens: 128000, capabilities: { vision: false, tools: true, reasoning: false } },
    ],
    defaultModel: 'glm-4',
    apiBase: 'https://open.bigmodel.cn/api/paas/v4',
    requiresAuth: true,
  },
  moonshot: {
    id: 'moonshot',
    name: '月之暗面',
    models: [
      { id: 'moonshot-v1-8k', name: 'Moonshot v1 (8K)', maxTokens: 8192, capabilities: { vision: false, tools: true, reasoning: false } },
      { id: 'moonshot-v1-32k', name: 'Moonshot v1 (32K)', maxTokens: 32768, capabilities: { vision: false, tools: true, reasoning: false } },
      { id: 'moonshot-v1-128k', name: 'Moonshot v1 (128K)', maxTokens: 131072, capabilities: { vision: false, tools: true, reasoning: false } },
    ],
    defaultModel: 'moonshot-v1-32k',
    apiBase: 'https://api.moonshot.cn/v1',
    requiresAuth: true,
  },
  custom: {
    id: 'custom',
    name: '自定义',
    models: [],
    defaultModel: '',
    apiBase: '',
    requiresAuth: true,
  },
};

const DEFAULT_CUSTOM_CAPABILITIES = {
  tools: true,
  vision: false,
  reasoning: false,
  customProtocol: false,
};

const BUILT_IN_TOOL_PROVIDERS = new Set(['openai', 'deepseek', 'qwen', 'moonshot', 'zhipu']);

function stripTrailingSlash(value = '') {
  return String(value || '').trim().replace(/\/+$/, '');
}

const MODEL_ID_ALIASES = {
  gpt4o: 'gpt-4o',
  gpt4omini: 'gpt-4o-mini',
  gpt4turbo: 'gpt-4-turbo',
  o1: 'o1',
  o3mini: 'o3-mini',
  claudesonnet4: 'claude-sonnet-4-20250514',
  claudeopus4: 'claude-opus-4-20250514',
  claude35sonnet: 'claude-3-5-sonnet-20241022',
  claude35haiku: 'claude-3-5-haiku-20241022',
  gemini25pro: 'gemini-2.5-pro-exp-03-25',
  gemini25proexp0325: 'gemini-2.5-pro-exp-03-25',
  gemini20flash: 'gemini-2.0-flash',
  deepseekv3: 'deepseek-chat',
  deepseekchat: 'deepseek-chat',
  deepseekr1: 'deepseek-reasoner',
  deepseekreasoner: 'deepseek-reasoner',
  deepseekv4pro: 'deepseek-v4-pro',
  deepseekv4flash: 'deepseek-v4-flash',
  qwenmax: 'qwen-max',
  qwenplus: 'qwen-plus',
  qwenturbo: 'qwen-turbo',
  glm4: 'glm-4',
  glm4flash: 'glm-4-flash',
  moonshotv18k: 'moonshot-v1-8k',
  moonshotv132k: 'moonshot-v1-32k',
  moonshotv1128k: 'moonshot-v1-128k',
};

export function normalizeApiModelId(providerHint = '', value = '') {
  const raw = String(value || '').trim();
  if (!raw) return '';

  const compact = raw.toLowerCase().replace(/[^a-z0-9]+/g, '');
  const alias = MODEL_ID_ALIASES[compact];

  if (!alias) return raw;
  void providerHint;
  return alias;
}

function isCustomProviderId(providerId) {
  return String(providerId || '').startsWith('custom-');
}

function getModelApiKeyId(providerId, modelId) {
  return `${providerId}::${modelId}`;
}

function findProviderModel(provider, modelId) {
  const requested = String(modelId || '').trim();
  if (!provider || !requested) return null;

  const providerHint = `${provider.id || ''} ${provider.name || ''} ${provider.apiBase || ''}`;
  const normalized = normalizeApiModelId(providerHint, requested);
  return (provider.models || []).find((model) => {
    const modelNameId = normalizeApiModelId(providerHint, model.name);
    return (
      model.id === requested ||
      model.id === normalized ||
      model.sourceModelId === requested ||
      model.sourceModelId === normalized ||
      model.name === requested ||
      modelNameId === normalized
    );
  }) || null;
}

function inferModelCapabilities(provider, model = {}) {
  const haystack = `${provider?.id || ''} ${provider?.name || ''} ${model.id || ''} ${model.name || ''}`.toLowerCase();
  const isProviderOpenAI = provider?.id === 'openai';
  const isO1Like = isProviderOpenAI && /^o[13]/.test(model.id || model.name);
  const isGpt4oLike = isProviderOpenAI && /gpt-4o/i.test(model.id || model.name);
  const isClaudeModel = provider?.id === 'anthropic' || /claude/i.test(haystack);
  const isGeminiModel = provider?.id === 'google' || /gemini/i.test(haystack);
  const isDeepSeekVision = provider?.id === 'deepseek' && /v4|vision/i.test(model.id || model.name);

  return {
    tools: Boolean(
      model.capabilities?.tools ??
      provider?.capabilities?.tools ??
      (BUILT_IN_TOOL_PROVIDERS.has(provider?.id) && !isO1Like)
    ),
    vision: Boolean(
      model.capabilities?.vision ??
      provider?.capabilities?.vision ??
      (isGpt4oLike || isClaudeModel || isGeminiModel || isDeepSeekVision ||
       /vision|vl|image|视觉|图片/.test(haystack))
    ),
    reasoning: Boolean(
      model.capabilities?.reasoning ??
      provider?.capabilities?.reasoning ??
      /reason|thinking|r1|o1|o3|opus|推理|思考/.test(haystack)
    ),
    customProtocol: Boolean(model.capabilities?.customProtocol ?? provider?.capabilities?.customProtocol ?? false),
  };
}

function mergeProviderWithOverrides(provider, override = {}) {
  if (!provider) return null;

  const modelOverrides = override.models || {};
  const models = (provider.models || []).map((model) => {
    const modelOverride = modelOverrides[model.id] || {};
    const providerHint = `${provider.id || ''} ${provider.name || ''} ${override.name || ''} ${modelOverride.providerName || ''} ${modelOverride.apiBase || override.apiBase || provider.apiBase || ''}`;
    const modelId = normalizeApiModelId(providerHint, modelOverride.id || modelOverride.modelId || model.id);
    const contextTokens = Number(modelOverride.contextTokens || modelOverride.maxTokens || model.contextTokens || model.maxTokens || 65536);
    const outputTokens = Number(modelOverride.outputTokens || model.outputTokens || 8192);

    return {
      ...model,
      ...modelOverride,
      id: modelId,
      name: modelOverride.name || modelOverride.modelName || model.name || modelId,
      providerName: modelOverride.providerName || override.name || provider.name,
      apiBase: stripTrailingSlash(modelOverride.apiBase ?? override.apiBase ?? provider.apiBase),
      maxTokens: contextTokens,
      contextTokens,
      outputTokens,
      capabilities: {
        ...inferModelCapabilities(provider, model),
        ...(model.capabilities || {}),
        ...(modelOverride.capabilities || {}),
      },
      sourceModelId: model.id,
      isOverridden: Object.keys(modelOverride).length > 0,
    };
  });

  const defaultModel =
    models.find((model) => model.sourceModelId === provider.defaultModel)?.id ||
    models.find((model) => model.id === provider.defaultModel)?.id ||
    models[0]?.id ||
    '';

  return {
    ...provider,
    ...override,
    id: provider.id,
    name: override.name || provider.name,
    apiBase: stripTrailingSlash(override.apiBase ?? provider.apiBase),
    models,
    defaultModel,
    requiresAuth: override.requiresAuth ?? provider.requiresAuth,
    capabilities: {
      ...(provider.capabilities || {}),
      ...(override.capabilities || {}),
    },
  };
}

function findSourceModelId(provider, override, modelId) {
  if (!provider) return modelId;
  const providerHint = `${provider.id || ''} ${provider.name || ''} ${provider.apiBase || ''}`;
  const normalizedModelId = normalizeApiModelId(providerHint, modelId);
  if ((provider.models || []).some((model) => model.id === modelId || model.id === normalizedModelId)) {
    return normalizedModelId;
  }

  const match = Object.entries(override?.models || {}).find(([, modelOverride]) =>
    modelOverride.id === modelId ||
    normalizeApiModelId(providerHint, modelOverride.id) === normalizedModelId ||
    modelOverride.modelId === modelId ||
    normalizeApiModelId(providerHint, modelOverride.modelId) === normalizedModelId ||
    modelOverride.name === modelId ||
    normalizeApiModelId(providerHint, modelOverride.name) === normalizedModelId
  );

  return match?.[0] || modelId;
}

function getProviderConfigFromState(state, providerId) {
  const builtInProvider = PROVIDERS[providerId];
  if (builtInProvider) {
    return mergeProviderWithOverrides(builtInProvider, state.providerOverrides?.[providerId]);
  }

  const customProvider = state.customProviders.find((p) => p.id === providerId);
  return customProvider ? normalizeCustomProvider(customProvider) : null;
}

function getAllProvidersFromState(state) {
  return [
    ...Object.values(PROVIDERS)
      .filter((provider) => provider.id !== 'custom')
      .map((provider) => mergeProviderWithOverrides(provider, state.providerOverrides?.[provider.id]))
      .map((provider) => provider && {
        ...provider,
        models: (provider.models || []).filter((model) => !(state.hiddenModels?.[provider.id] || []).includes(model.sourceModelId || model.id)),
      }),
    ...state.customProviders.map(normalizeCustomProvider),
  ];
}

function getApiKeyFromState(state, providerId, modelId = '') {
  const provider = getProviderConfigFromState(state, providerId);
  const model = findProviderModel(provider, modelId);
  const sourceModelId = model?.sourceModelId || modelId;
  const modelKey = sourceModelId ? state.apiKeys[getModelApiKeyId(providerId, sourceModelId)] : '';
  const visibleModelKey = model?.id ? state.apiKeys[getModelApiKeyId(providerId, model.id)] : '';
  return modelKey || visibleModelKey || state.apiKeys[providerId] || '';
}

function detectInputIntent(input = '') {
  const text = String(input || '').toLowerCase();
  const length = text.length;
  return {
    vision: /图片|图像|截图|照片|视觉|ocr|看图|image|photo|screenshot|vision/.test(text),
    tools: /文件|目录|代码|运行|执行|命令|终端|修复|bug|网页|网站|浏览器|软件|打开|连接|自动化|file|code|run|shell|terminal|browser|web|app|tool/.test(text),
    reasoning: /分析|推理|规划|计划|方案|架构|复杂|为什么|证明|比较|判断|review|reason|think|analy/.test(text),
    longContext: length > 2400 || /长文|文档|报告|论文|资料|总结|归纳|pdf|document|report|paper|summar/.test(text),
    simple: length < 180 && !/文件|代码|修复|分析|图片|截图|网页|软件|执行|命令|tool|code|file|image|browser/.test(text),
  };
}

function scoreAutoCandidate(provider, model, intent) {
  const caps = {
    ...inferModelCapabilities(provider, model),
    ...(provider.capabilities || {}),
    ...(model.capabilities || {}),
  };
  const haystack = `${provider.id} ${provider.name} ${model.id} ${model.name}`.toLowerCase();
  const contextTokens = Number(model.contextTokens || model.maxTokens || 0);
  let score = 10;

  if (intent.vision) score += caps.vision ? 95 : -70;
  if (intent.tools) score += caps.tools ? 85 : -45;
  if (intent.reasoning) score += caps.reasoning ? 70 : 12;
  if (intent.longContext) score += Math.min(55, Math.log10(Math.max(contextTokens, 1000)) * 12);
  if (intent.simple) {
    score += /mini|flash|turbo|haiku|plus/.test(haystack) ? 36 : 10;
    if (caps.reasoning) score -= 8;
  }

  if (/deepseek-reasoner|r1|o1|o3/.test(haystack) && (intent.reasoning || intent.tools)) score += 22;
  if (/gpt-4o|claude|gemini/.test(haystack) && intent.vision) score += 18;
  if (/qwen|通义|deepseek|智谱|glm/.test(haystack) && /[\u4e00-\u9fa5]/.test(provider.name + model.name)) score += 8;
  if (isCustomProviderId(provider.id)) score += 6;

  return score;
}

function describeAutoReason(intent, provider, model) {
  const intents = [];
  if (intent.vision) intents.push('图片/视觉');
  if (intent.tools) intents.push('工具/文件/软件操作');
  if (intent.reasoning) intents.push('推理分析');
  if (intent.longContext) intents.push('长上下文');
  if (intent.simple) intents.push('快速对话');

  const capabilityLabels = [];
  const caps = model.capabilities || {};
  if (caps.tools) capabilityLabels.push('工具');
  if (caps.vision) capabilityLabels.push('视觉');
  if (caps.reasoning) capabilityLabels.push('推理');

  const intentText = intents.length ? intents.join('、') : '普通文本';
  const capabilityText = capabilityLabels.length ? `，匹配 ${capabilityLabels.join('、')} 能力` : '';
  return `${intentText} 输入，选择 ${model.providerName || provider.name}/${model.name}${capabilityText}`;
}

const normalizeCustomProvider = (provider) => {
  const now = Date.now();
  const models = Array.isArray(provider.models) ? provider.models : [];
  const providerHint = `${provider.id || ''} ${provider.name || ''} ${provider.apiBase || ''}`;
  const normalizedModels = models.map((model) => ({
    id: normalizeApiModelId(providerHint, model.id || model.name || provider.defaultModel || `model-${now}`),
    name: model.name || model.id || provider.defaultModel || 'Custom Model',
    maxTokens: model.maxTokens || model.contextTokens || 65536,
    contextTokens: model.contextTokens || model.maxTokens || 65536,
    outputTokens: model.outputTokens || 8192,
    capabilities: {
      ...DEFAULT_CUSTOM_CAPABILITIES,
      ...(model.capabilities || provider.capabilities || {}),
    },
    badge: model.badge || '',
    sourceModelId: model.sourceModelId || model.id || model.name || provider.defaultModel || `model-${now}`,
  }));

  return {
    id: provider.id || `custom-${now}`,
    name: provider.name || '自定义模型',
    apiBase: stripTrailingSlash(provider.apiBase),
    apiProtocol: provider.apiProtocol || 'openai-compatible',
    models: normalizedModels,
    defaultModel: normalizeApiModelId(providerHint, provider.defaultModel) || normalizedModels[0]?.id || '',
    requiresAuth: provider.requiresAuth !== false,
    capabilities: {
      ...DEFAULT_CUSTOM_CAPABILITIES,
      ...(provider.capabilities || normalizedModels[0]?.capabilities || {}),
    },
    createdAt: provider.createdAt || now,
    updatedAt: Date.now(),
  };
};

export const useModelStore = create(
  persist(
    (set, get) => ({
      // Active provider and model
      activeProvider: 'deepseek',
      activeModel: 'deepseek-chat',
      autoMode: false,
      // 模型能力等级: low(低), medium(中), high(高), ultra(超高)
      capabilityLevel: 'medium',
      // 模式: default(默认权限), auto_review(自动省察), full(完全权限)
      mode: 'default',

      // API keys (encrypted in localStorage via persist)
      apiKeys: {},

      // Built-in provider/model user overrides
      providerOverrides: {},

      // Custom provider configs
      customProviders: [],

      // Models hidden by user (providerId -> array of model ids)
      hiddenModels: {},

      // Actions
      setActiveProvider: (providerId) => {
        const provider = get().getProviderConfig(providerId);
        if (provider) {
          set({
            activeProvider: providerId,
            activeModel: provider.defaultModel || provider.models[0]?.id || '',
          });
        }
      },

      setActiveModel: (modelId) => set({ activeModel: modelId }),
      setAutoMode: (enabled) => set({ autoMode: enabled }),

      selectModel: (providerId, modelId) => {
        const provider = get().getProviderConfig(providerId);
        const model = findProviderModel(provider, modelId) || provider?.models?.[0];
        if (!provider || !model) return null;
        set({
          activeProvider: providerId,
          activeModel: model.id,
          autoMode: false,
        });
        return { providerId, modelId: model.id };
      },

      setCapabilityLevel: (level) => set({ capabilityLevel: level }),
      setMode: (mode) => set({ mode }),

      setApiKey: (providerId, key) =>
        set((s) => ({ apiKeys: { ...s.apiKeys, [providerId]: key } })),

      removeApiKey: (providerId) =>
        set((s) => {
          const keys = { ...s.apiKeys };
          delete keys[providerId];
          return { apiKeys: keys };
        }),

      addCustomProvider: (provider) =>
        set((s) => ({
          customProviders: [...s.customProviders, normalizeCustomProvider(provider)],
        })),

      addCustomModel: (config) => {
        const modelName = (config.modelName || config.modelId || '').trim();
        const providerName = (config.providerName || config.name || '自定义模型').trim();
        const apiBase = stripTrailingSlash(config.apiBase);
        if (!modelName || !apiBase) return null;
        const apiModelId = normalizeApiModelId(`${providerName} ${apiBase}`, config.modelId || modelName);

        const safeProviderId = providerName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '') || 'model';
        const providerId = `custom-${safeProviderId}-${Date.now()}`;
        const model = {
          id: apiModelId,
          name: modelName,
          maxTokens: Number(config.contextTokens) || 65536,
          contextTokens: Number(config.contextTokens) || 65536,
          outputTokens: Number(config.outputTokens) || 8192,
          capabilities: {
            ...DEFAULT_CUSTOM_CAPABILITIES,
            ...(config.capabilities || {}),
          },
          badge: config.badge || '自定义',
        };
        const provider = normalizeCustomProvider({
          id: providerId,
          name: providerName,
          apiBase,
          apiProtocol: config.apiProtocol || 'openai-compatible',
          models: [model],
          defaultModel: model.id,
          capabilities: model.capabilities,
          requiresAuth: true,
        });

        set((s) => ({
          customProviders: [...s.customProviders, provider],
          apiKeys: config.apiKey
            ? { ...s.apiKeys, [provider.id]: config.apiKey.trim() }
            : s.apiKeys,
          activeProvider: provider.id,
          activeModel: model.id,
        }));

        return provider;
      },

      updateCustomModel: (providerId, config) => {
        const modelName = (config.modelName || config.modelId || '').trim();
        const providerName = (config.providerName || config.name || '自定义模型').trim();
        const apiBase = stripTrailingSlash(config.apiBase);
        if (!providerId || !modelName || !apiBase) return null;
        const apiModelId = normalizeApiModelId(`${providerId} ${providerName} ${apiBase}`, config.modelId || modelName);

        const model = {
          id: apiModelId,
          name: modelName,
          maxTokens: Number(config.contextTokens) || 65536,
          contextTokens: Number(config.contextTokens) || 65536,
          outputTokens: Number(config.outputTokens) || 8192,
          capabilities: {
            ...DEFAULT_CUSTOM_CAPABILITIES,
            ...(config.capabilities || {}),
          },
          badge: config.badge || '自定义',
        };
        let updatedProvider = null;

        set((s) => {
          const existingProvider = s.customProviders.find((provider) => provider.id === providerId);
          if (!existingProvider) return {};

          updatedProvider = normalizeCustomProvider({
            ...existingProvider,
            id: providerId,
            name: providerName,
            apiBase,
            apiProtocol: config.apiProtocol || existingProvider.apiProtocol || 'openai-compatible',
            models: [model],
            defaultModel: model.id,
            capabilities: model.capabilities,
          });

          const nextKeys = { ...s.apiKeys };
          if (Object.prototype.hasOwnProperty.call(config, 'apiKey')) {
            const nextKey = String(config.apiKey || '').trim();
            if (nextKey) {
              nextKeys[providerId] = nextKey;
            } else {
              delete nextKeys[providerId];
            }
          }

          return {
            customProviders: s.customProviders.map((provider) =>
              provider.id === providerId ? updatedProvider : provider
            ),
            apiKeys: nextKeys,
            ...(s.activeProvider === providerId ? { activeModel: updatedProvider.defaultModel } : {}),
          };
        });

        return updatedProvider;
      },

      removeCustomProvider: (id) =>
        set((s) => {
          const keys = { ...s.apiKeys };
          delete keys[id];
          const nextProviders = s.customProviders.filter((p) => p.id !== id);
          const nextActive =
            s.activeProvider === id
              ? { activeProvider: 'deepseek', activeModel: PROVIDERS.deepseek.defaultModel }
              : {};
          return { customProviders: nextProviders, apiKeys: keys, ...nextActive };
        }),

      updateCustomProvider: (id, updates) =>
        set((s) => ({
          customProviders: s.customProviders.map((provider) =>
            provider.id === id
              ? normalizeCustomProvider({ ...provider, ...updates, id })
              : provider
          ),
        })),

      removeProviderModelOverride: (providerId, modelId) => {
        const baseProvider = PROVIDERS[providerId];
        if (!baseProvider) return false;

        set((s) => {
          const existingOverride = s.providerOverrides?.[providerId];
          if (!existingOverride?.models?.[modelId]) return {};

          const nextModels = { ...existingOverride.models };
          delete nextModels[modelId];

          const nextProviderOverride = {
            ...existingOverride,
            models: nextModels,
            updatedAt: Date.now(),
          };

          const nextOverrides = { ...s.providerOverrides };
          if (Object.keys(nextModels).length === 0) {
            delete nextOverrides[providerId];
          } else {
            nextOverrides[providerId] = nextProviderOverride;
          }

          const nextKeys = { ...s.apiKeys };
          const modelKeyId = getModelApiKeyId(providerId, modelId);
          delete nextKeys[modelKeyId];

          const nextActive =
            s.activeProvider === providerId && s.activeModel === modelId
              ? { activeModel: baseProvider.defaultModel }
              : {};

          return { providerOverrides: nextOverrides, apiKeys: nextKeys, ...nextActive };
        });

        return true;
      },

      // Toggle hide/show for a built-in model
      toggleModelHidden: (providerId, modelId) =>
        set((s) => {
          const hidden = s.hiddenModels[providerId] || [];
          const isHidden = hidden.includes(modelId);
          const nextHidden = isHidden
            ? hidden.filter((id) => id !== modelId)
            : [...hidden, modelId];
          const nextHiddenModels = { ...s.hiddenModels };
          if (nextHidden.length > 0) {
            nextHiddenModels[providerId] = nextHidden;
          } else {
            delete nextHiddenModels[providerId];
          }
          return { hiddenModels: nextHiddenModels };
        }),

      restoreAllHiddenModels: () => set({ hiddenModels: {} }),

      isModelHidden: (providerId, modelId) => {
        return (get().hiddenModels[providerId] || []).includes(modelId);
      },

      updateProviderModelConfig: (providerId, modelId, config) => {
        if (isCustomProviderId(providerId) || get().customProviders.some((provider) => provider.id === providerId)) {
          return get().updateCustomModel(providerId, config);
        }

        const baseProvider = PROVIDERS[providerId];
        if (!baseProvider) return null;

        const providerName = (config.providerName || config.name || baseProvider.name).trim();
        const apiBase = stripTrailingSlash(config.apiBase ?? baseProvider.apiBase);
        const modelName = (config.modelName || config.modelId || modelId || '').trim();
        if (!providerName || !apiBase || !modelName) return null;
        const apiModelId = normalizeApiModelId(`${providerId} ${providerName} ${apiBase}`, config.modelId || modelName);

        let savedProvider = null;
        set((s) => {
          const existingProviderOverride = s.providerOverrides?.[providerId] || {};
          const sourceModelId = findSourceModelId(baseProvider, existingProviderOverride, modelId);
          const baseModel = baseProvider.models.find((model) => model.id === sourceModelId) || baseProvider.models[0] || {};
          const existingModelOverride = existingProviderOverride.models?.[sourceModelId] || {};
          const contextTokens = Number(config.contextTokens || existingModelOverride.contextTokens || baseModel.contextTokens || baseModel.maxTokens || 65536);
          const outputTokens = Number(config.outputTokens || existingModelOverride.outputTokens || baseModel.outputTokens || 8192);
          const nextModelOverride = {
            ...existingModelOverride,
            id: apiModelId,
            name: modelName,
            providerName,
            apiBase,
            maxTokens: contextTokens,
            contextTokens,
            outputTokens,
            capabilities: {
              ...inferModelCapabilities(baseProvider, baseModel),
              ...(existingModelOverride.capabilities || {}),
              ...(config.capabilities || {}),
            },
            badge: config.badge || existingModelOverride.badge || baseModel.badge || '',
            sourceModelId,
          };
          const nextProviderOverride = {
            ...existingProviderOverride,
            models: {
              ...(existingProviderOverride.models || {}),
              [sourceModelId]: nextModelOverride,
            },
            updatedAt: Date.now(),
          };
          const nextKeys = { ...s.apiKeys };
          if (Object.prototype.hasOwnProperty.call(config, 'apiKey')) {
            const nextKey = String(config.apiKey || '').trim();
            const modelKeyId = getModelApiKeyId(providerId, sourceModelId);
            if (nextKey) {
              nextKeys[modelKeyId] = nextKey;
            } else {
              delete nextKeys[modelKeyId];
            }
          }

          const previousModelIds = new Set([
            sourceModelId,
            apiModelId,
            existingModelOverride.id,
            existingModelOverride.modelId,
            existingModelOverride.name,
            normalizeApiModelId(`${providerId} ${providerName} ${apiBase}`, existingModelOverride.id),
            normalizeApiModelId(`${providerId} ${providerName} ${apiBase}`, existingModelOverride.name),
          ].filter(Boolean));
          const activeMatches = s.activeProvider === providerId && previousModelIds.has(s.activeModel);
          savedProvider = mergeProviderWithOverrides(baseProvider, nextProviderOverride);
          savedProvider.updatedModelId = apiModelId;

          return {
            providerOverrides: {
              ...(s.providerOverrides || {}),
              [providerId]: nextProviderOverride,
            },
            apiKeys: nextKeys,
            ...(activeMatches ? { activeModel: apiModelId } : {}),
          };
        });

        return savedProvider;
      },

      hasUsableModel: () => {
        const state = get();
        return getAllProvidersFromState(state).some((provider) =>
          provider.models?.length &&
          (provider.requiresAuth === false || provider.models.some((model) =>
            Boolean(getApiKeyFromState(state, provider.id, model.id))
          ))
        );
      },

      chooseBestModelForInput: (input) => {
        const state = get();
        const intent = detectInputIntent(input);
        const candidates = getAllProvidersFromState(state).flatMap((provider) =>
          (provider.models || []).map((model) => ({
            provider,
            model,
            score: scoreAutoCandidate(provider, model, intent),
          }))
        ).filter(({ provider, model }) =>
          provider.requiresAuth === false || Boolean(getApiKeyFromState(state, provider.id, model.id))
        );

        if (candidates.length === 0) return null;

        candidates.sort((a, b) => b.score - a.score);
        const best = candidates[0];
        const modelApiBase = best.model.apiBase || best.provider.apiBase;
        return {
          providerId: best.provider.id,
          modelId: best.model.id,
          providerName: best.model.providerName || best.provider.name,
          modelName: best.model.name,
          apiBase: modelApiBase,
          reason: describeAutoReason(intent, best.provider, best.model),
          score: best.score,
        };
      },

      selectAutoModelForInput: (input) => {
        const selection = get().chooseBestModelForInput(input);
        if (!selection) return null;
        set({
          activeProvider: selection.providerId,
          activeModel: selection.modelId,
          autoMode: true,
        });
        return selection;
      },

      // Get current provider config
      getCurrentProvider: () => {
        const { activeProvider } = get();
        return get().getProviderConfig(activeProvider);
      },

      getProviderConfig: (providerId) => {
        return getProviderConfigFromState(get(), providerId);
      },

      getApiKey: (providerId) => {
        return get().apiKeys[providerId] || '';
      },

      getModelApiKey: (providerId, modelId) => {
        return getApiKeyFromState(get(), providerId, modelId);
      },

      getAllProviders: () => {
        return getAllProvidersFromState(get());
      },
    }),
    {
      name: 't-code-model-store',
      partialize: (state) => {
        // Encode API keys before persisting to localStorage
        const encodedApiKeys = {};
        for (const [k, v] of Object.entries(state.apiKeys || {})) {
          encodedApiKeys[k] = KEY_OBFUSCATOR.encode(v);
        }
        return {
          activeProvider: state.activeProvider,
          activeModel: state.activeModel,
          autoMode: state.autoMode,
          capabilityLevel: state.capabilityLevel,
          mode: state.mode,
          apiKeys: encodedApiKeys,
          providerOverrides: state.providerOverrides,
          customProviders: state.customProviders,
          hiddenModels: state.hiddenModels,
        };
      },
      merge: (persisted, current) => {
        // Decode API keys when restoring from localStorage
        const decodedApiKeys = {};
        for (const [k, v] of Object.entries(persisted?.apiKeys || {})) {
          decodedApiKeys[k] = KEY_OBFUSCATOR.decode(v);
        }
        return {
          ...current,
          ...(persisted || {}),
          apiKeys: { ...current.apiKeys, ...decodedApiKeys },
          hiddenModels: persisted?.hiddenModels || current.hiddenModels || {},
        };
      },
    }
  )
);