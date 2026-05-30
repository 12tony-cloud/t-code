import { create } from 'zustand';

const MAX_REFERENCES = 8;

function createReferenceId() {
  return `ref_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function normalizeReference(reference = {}) {
  const content = String(reference.content || reference.src || '').trim();
  if (!content) return null;

  return {
    id: reference.id || createReferenceId(),
    type: reference.type || 'text',
    content,
    title: reference.title || (reference.type === 'image' ? '图片引用' : '文本引用'),
    source: reference.source || 'selection',
    sourceId: reference.sourceId || '',
    meta: reference.meta || {},
    createdAt: reference.createdAt || Date.now(),
  };
}

function summarizeImageReference(ref) {
  const mimeType = ref.meta?.mimeType || ref.content.match(/^data:([^;]+);base64,/)?.[1] || '';
  if (/^data:/i.test(ref.content)) {
    return `图片数据已附加${mimeType ? ` (${mimeType})` : ''}`;
  }
  return ref.content;
}

export const useReferenceStore = create((set, get) => ({
  references: [],

  addReference: (reference) => {
    const normalized = normalizeReference(reference);
    if (!normalized) return null;

    set((state) => {
      const withoutDuplicate = state.references.filter(
        (item) => !(item.type === normalized.type && item.content === normalized.content)
      );
      return {
        references: [normalized, ...withoutDuplicate].slice(0, MAX_REFERENCES),
      };
    });

    return normalized;
  },

  updateReference: (id, updates) =>
    set((state) => {
      const idx = state.references.findIndex((ref) => ref.id === id);
      if (idx === -1) return state;
      const refs = [...state.references];
      refs[idx] = { ...refs[idx], ...updates, id };
      return { references: refs };
    }),

  removeReferenceByContent: (content) => {
    if (!content) return;
    const normalized = String(content).trim();
    set((state) => ({
      references: state.references.filter(
        (ref) => ref.content !== normalized
      ),
    }));
  },

  removeReference: (id) =>
    set((state) => ({
      references: state.references.filter((item) => item.id !== id),
    })),

  clearReferences: () => set({ references: [] }),

  buildReferenceContext: () => {
    const refs = get().references;
    if (!refs.length) return '';

    return [
      '【本轮需要引用或修改的内容】',
      ...refs.map((ref, index) => {
        const label = ref.type === 'image' ? '图片' : '文本';
        if (ref.type === 'image') {
          return `\n[${index + 1}] ${label}｜来源：${ref.title}\n${summarizeImageReference(ref)}`;
        }
        return `\n[${index + 1}] ${label}｜来源：${ref.title}\n${ref.content}`;
      }),
      '\n请优先围绕以上引用内容理解、修改或继续生成。',
    ].join('\n');
  },

  buildReferencedUserContent: (userText = '', refs = get().references) => {
    const text = String(userText || '').trim();
    if (!refs.length) return text;

    return [
      '【本轮需要引用或修改的内容】',
      ...refs.map((ref, index) => {
        const label = ref.type === 'image' ? '图片' : '文本';
        if (ref.type === 'image') {
          return `\n[${index + 1}] ${label}｜来源：${ref.title}\n${summarizeImageReference(ref)}`;
        }
        return `\n[${index + 1}] ${label}｜来源：${ref.title}\n${ref.content}`;
      }),
      '\n请优先围绕以上引用内容理解、修改或继续生成。',
      '',
      '【用户本轮要求】',
      text,
    ].join('\n');
  },
}));