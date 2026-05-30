import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const usePreviewStore = create(persist((set) => ({
  // Preview state
  previewOpen: true,
  previewContent: '',
  previewType: 'markdown', // 'markdown' | 'html' | 'code' | 'none'
  previewTitle: '',
  previewLanguage: '',

  // Actions
  setPreviewContent: (content, type = 'markdown', title = '', language = '') =>
    set({
      previewContent: content,
      previewType: type || 'markdown',
      previewTitle: title,
      previewLanguage: language,
      previewOpen: true,
    }),

  clearPreview: () =>
    set({
      previewContent: '',
      previewType: 'none',
      previewTitle: '',
      previewLanguage: '',
      previewOpen: false,
    }),

  togglePreview: () =>
    set((s) => ({ previewOpen: !s.previewOpen })),

  setPreviewOpen: (open) => set({ previewOpen: open }),
}), {
  name: 't-code-preview-store',
  partialize: (state) => ({
    previewOpen: state.previewOpen,
    previewContent: state.previewContent,
    previewType: state.previewType,
  }),
  merge: (persisted, current) => ({
    ...current,
    ...(persisted || {}),
    previewOpen: true,
  }),
}));