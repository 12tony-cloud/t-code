import { create } from 'zustand';
import { persist } from 'zustand/middleware';

const VISION_CONFIG_PATH = '~/.workbuddy/vision-config.json';

// 默认推荐配置（千问 VL）
const DEFAULT_CONFIG = {
  apiBase: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
  model: 'qwen-vl-max',
  apiKey: '',
};

/**
 * 将配置写入 ~/.workbuddy/vision-config.json 供 vision.js 读取
 * 这是一个尽力而为的操作，如果写入失败不会影响应用
 */
async function syncConfigToFile(config) {
  try {
    // 通过后端 API 写入文件
    const response = await fetch('/api/write-vision-config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config),
    });
    if (!response.ok) console.warn('[Vision] 配置同步到文件失败:', response.status);
  } catch (err) {
    console.warn('[Vision] 配置同步异常:', err.message);
  }
}

export const useVisionStore = create(
  persist(
    (set, get) => ({
      // Vision API 配置
      apiBase: DEFAULT_CONFIG.apiBase,
      apiKey: '',
      model: DEFAULT_CONFIG.model,

      // 状态
      showKey: false,
      status: '',

      // 保存配置
      setApiBase: (apiBase) => set({ apiBase }),

      setApiKey: (apiKey) => {
        set({ apiKey, status: '' });
      },

      setModel: (model) => set({ model }),

      setShowKey: (showKey) => set({ showKey }),

      // 一键填写预设
      applyPreset: (preset) => {
        set({
          apiBase: preset.apiBase || DEFAULT_CONFIG.apiBase,
          model: preset.model || DEFAULT_CONFIG.model,
          status: `已应用「${preset.label}」预设`,
        });
      },

      // 清除状态
      clearStatus: () => set({ status: '' }),

      // 保存并同步到文件
      saveAndSync: async () => {
        const { apiBase, apiKey, model } = get();
        if (!apiBase.trim()) {
          set({ status: '⚠️ 请填写 API 地址' });
          return false;
        }
        if (!model.trim()) {
          set({ status: '⚠️ 请填写模型名称' });
          return false;
        }
        if (!apiKey.trim()) {
          set({ status: '⚠️ 请填写 API Key' });
          return false;
        }

        // 写入配置文件供 vision.js 读取
        await syncConfigToFile({ apiBase: apiBase.trim(), apiKey: apiKey.trim(), model: model.trim() });

        set({ status: '✅ 视觉识别配置已保存' });
        return true;
      },
    }),
    {
      name: 't-code-vision-store',
      partialize: (state) => ({
        apiBase: state.apiBase,
        model: state.model,
      }),
    }
  )
);
