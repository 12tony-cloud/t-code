import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const DEFAULT_CONNECTORS = [
  { id: 'qq-mail', name: 'QQ邮箱', type: 'web', url: 'https://mail.qq.com', category: '办公' },
  { id: 'lexiang', name: '腾讯乐享', type: 'web', url: 'https://lexiangla.com', category: '办公' },
  { id: 'tencent-docs', name: '腾讯文档', type: 'web', url: 'https://docs.qq.com', category: '文档' },
  { id: 'tencent-meeting', name: '腾讯会议', type: 'web', url: 'https://meeting.tencent.com', category: '会议' },
  { id: 'tapd', name: 'TAPD', type: 'web', url: 'https://www.tapd.cn', category: '项目' },
  { id: 'weiyun', name: '微云', type: 'web', url: 'https://www.weiyun.com', category: '文件' },
  { id: 'tencent-survey', name: '腾讯问卷', type: 'web', url: 'https://wj.qq.com', category: '表单' },
  { id: 'fubangshou', name: '福帮手', type: 'web', url: 'https://fuwu.qq.com', category: '工具' },
  { id: 'kingsoft-docs', name: '金山文档', type: 'web', url: 'https://www.kdocs.cn', category: '文档' },
  { id: 'github', name: 'GitHub', type: 'web', url: 'https://github.com', category: '开发' },
  { id: 'notion', name: 'Notion', type: 'web', url: 'https://www.notion.so', category: '知识' },
];

const mergeConnectors = (customConnectors = []) => {
  const customIds = new Set(customConnectors.map((connector) => connector.id));
  return [
    ...DEFAULT_CONNECTORS.filter((connector) => !customIds.has(connector.id)),
    ...customConnectors,
  ];
};

export const useConnectorStore = create(
  persist(
    (set, get) => ({
      customConnectors: [],
      connectorState: {},

      getAllConnectors: () => mergeConnectors(get().customConnectors),

      getConnector: (id) =>
        mergeConnectors(get().customConnectors).find((connector) => connector.id === id) || null,

      connectConnector: (id, updates = {}) =>
        set((state) => ({
          connectorState: {
            ...state.connectorState,
            [id]: {
              ...(state.connectorState[id] || {}),
              ...updates,
              connected: true,
              lastConnectedAt: Date.now(),
            },
          },
        })),

      disconnectConnector: (id) =>
        set((state) => ({
          connectorState: {
            ...state.connectorState,
            [id]: {
              ...(state.connectorState[id] || {}),
              connected: false,
              lastDisconnectedAt: Date.now(),
            },
          },
        })),

      addCustomConnector: (connector) =>
        set((state) => ({
          customConnectors: [
            ...state.customConnectors,
            {
              id: connector.id || `custom-connector-${Date.now()}`,
              name: connector.name || '自定义连接器',
              type: connector.type || 'web',
              url: connector.url || '',
              appPath: connector.appPath || '',
              category: connector.category || '自定义',
              createdAt: Date.now(),
            },
          ],
        })),

      removeCustomConnector: (id) =>
        set((state) => {
          const connectorState = { ...state.connectorState };
          delete connectorState[id];
          return {
            customConnectors: state.customConnectors.filter((connector) => connector.id !== id),
            connectorState,
          };
        }),
    }),
    {
      name: 't-code-connector-store',
      partialize: (state) => ({
        customConnectors: state.customConnectors,
        connectorState: state.connectorState,
      }),
    }
  )
);
