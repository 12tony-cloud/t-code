/**
 * Cost tracking utility for T Code.
 * Estimates API costs per provider/model based on pricing data.
 * Pattern inspired by claude-code src/cost-tracker.ts
 */

// Pricing per million tokens (input/output) in USD
// Prices as of 2026-05. Update regularly.
const PRICING = {
  openai: {
    'gpt-4o': { input: 2.50, output: 10.00, cacheRead: 1.25 },
    'gpt-4o-mini': { input: 0.15, output: 0.60, cacheRead: 0.075 },
    'gpt-4-turbo': { input: 10.00, output: 30.00 },
    'o1': { input: 15.00, output: 60.00 },
    'o3-mini': { input: 1.10, output: 4.40 },
    'default': { input: 2.50, output: 10.00 },
  },
  anthropic: {
    'claude-sonnet-4-20250514': { input: 3.00, output: 15.00, cacheWrite: 3.75, cacheRead: 0.30 },
    'claude-opus-4-20250514': { input: 15.00, output: 75.00, cacheWrite: 18.75, cacheRead: 1.50 },
    'claude-3-5-sonnet-20241022': { input: 3.00, output: 15.00, cacheWrite: 3.75, cacheRead: 0.30 },
    'claude-3-5-haiku-20241022': { input: 0.80, output: 4.00, cacheWrite: 1.00, cacheRead: 0.08 },
    'default': { input: 3.00, output: 15.00 },
  },
  deepseek: {
    'deepseek-chat': { input: 0.27, output: 1.10 },
    'deepseek-reasoner': { input: 0.55, output: 2.19 },
    'default': { input: 0.27, output: 1.10 },
  },
  google: {
    'gemini-2.5-pro-exp-03-25': { input: 0, output: 0, free: true },
    'gemini-2.0-flash': { input: 0, output: 0, free: true },
    'default': { input: 0, output: 0, free: true },
  },
  qwen: {
    'qwen-max': { input: 2.80, output: 11.20 },
    'qwen-plus': { input: 0.80, output: 3.20 },
    'qwen-turbo': { input: 0.20, output: 0.80 },
    'default': { input: 0.80, output: 3.20 },
  },
  zhipu: {
    'glm-4': { input: 1.40, output: 1.40 },
    'glm-4-flash': { input: 0, output: 0, free: true },
    'default': { input: 1.40, output: 1.40 },
  },
  moonshot: {
    'moonshot-v1-8k': { input: 1.60, output: 1.60 },
    'moonshot-v1-32k': { input: 3.20, output: 3.20 },
    'moonshot-v1-128k': { input: 6.40, output: 6.40 },
    'default': { input: 3.20, output: 3.20 },
  },
};

/**
 * Estimate cost for a provider/model combination.
 * @param {string} providerId - Provider ID
 * @param {string} modelId - Model ID
 * @param {object} usage - Token usage { inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens }
 * @returns {object} { costUSD, breakdown }
 */
export function estimateCost(providerId, modelId, usage = {}) {
  const pricing = PRICING[providerId] || {};
  const modelPricing = pricing[modelId] || pricing['default'] || { input: 0, output: 0 };

  const inputTokens = usage.inputTokens || 0;
  const outputTokens = usage.outputTokens || 0;
  const cacheReadTokens = usage.cacheReadTokens || 0;
  const cacheWriteTokens = usage.cacheWriteTokens || 0;

  if (modelPricing.free) {
    return { costUSD: 0, breakdown: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, free: true };
  }

  const inputCost = (inputTokens / 1_000_000) * (modelPricing.input || 0);
  const outputCost = (outputTokens / 1_000_000) * (modelPricing.output || 0);
  const cacheReadCost = (cacheReadTokens / 1_000_000) * (modelPricing.cacheRead || 0);
  const cacheWriteCost = (cacheWriteTokens / 1_000_000) * (modelPricing.cacheWrite || 0);
  const total = inputCost + outputCost + cacheReadCost + cacheWriteCost;

  return {
    costUSD: Math.round(total * 10000) / 10000, // 4 decimal places
    breakdown: {
      input: Math.round(inputCost * 10000) / 10000,
      output: Math.round(outputCost * 10000) / 10000,
      cacheRead: Math.round(cacheReadCost * 10000) / 10000,
      cacheWrite: Math.round(cacheWriteCost * 10000) / 10000,
    },
  };
}

/**
 * Format a cost value for display.
 * @param {number} cost - Cost in USD
 * @returns {string}
 */
export function formatCost(cost) {
  if (cost === 0) return '$0.00';
  if (cost < 0.01) return '<$0.01';
  if (cost < 1) return '$' + cost.toFixed(2);
  if (cost < 100) return '$' + cost.toFixed(2);
  return '$' + cost.toFixed(2);
}

/**
 * Accumulate session costs across multiple API calls.
 */
export class SessionCostTracker {
  constructor() {
    this.totalInputTokens = 0;
    this.totalOutputTokens = 0;
    this.totalCacheReadTokens = 0;
    this.totalCacheWriteTokens = 0;
    this.totalCostUSD = 0;
    this.callCount = 0;
    this.providerCosts = {}; // { providerId: { calls, cost } }
  }

  trackCall(providerId, modelId, usage = {}) {
    const { costUSD } = estimateCost(providerId, modelId, usage);
    this.totalInputTokens += usage.inputTokens || 0;
    this.totalOutputTokens += usage.outputTokens || 0;
    this.totalCacheReadTokens += usage.cacheReadTokens || 0;
    this.totalCacheWriteTokens += usage.cacheWriteTokens || 0;
    this.totalCostUSD += costUSD;
    this.callCount++;

    if (!this.providerCosts[providerId]) {
      this.providerCosts[providerId] = { calls: 0, cost: 0, inputTokens: 0, outputTokens: 0 };
    }
    this.providerCosts[providerId].calls++;
    this.providerCosts[providerId].cost += costUSD;
    this.providerCosts[providerId].inputTokens += usage.inputTokens || 0;
    this.providerCosts[providerId].outputTokens += usage.outputTokens || 0;
  }

  getSummary() {
    return {
      totalInputTokens: this.totalInputTokens,
      totalOutputTokens: this.totalOutputTokens,
      totalCostUSD: Math.round(this.totalCostUSD * 10000) / 10000,
      callCount: this.callCount,
      providerCosts: this.providerCosts,
    };
  }

  reset() {
    this.totalInputTokens = 0;
    this.totalOutputTokens = 0;
    this.totalCacheReadTokens = 0;
    this.totalCacheWriteTokens = 0;
    this.totalCostUSD = 0;
    this.callCount = 0;
    this.providerCosts = {};
  }
}
