import { create } from 'zustand';
import { persist } from 'zustand/middleware';

const createDefaultProject = () => ({
  id: 'default',
  name: '全部项目',
  conversationIds: [],
  createdAt: Date.now(),
  updatedAt: Date.now(),
  workspacePath: '',
});

const normalizeProject = (project = {}, index = 0) => {
  const now = Date.now();
  const id = String(project.id || (index === 0 ? 'default' : `project-${now}-${index}`));
  return {
    id,
    name: id === 'default' && (!project.name || project.name === 'Default Project')
      ? '全部项目'
      : project.name || `项目 ${index + 1}`,
    conversationIds: Array.isArray(project.conversationIds) ? project.conversationIds.map(String) : [],
    createdAt: project.createdAt || now,
    updatedAt: project.updatedAt || project.createdAt || now,
    workspacePath: project.workspacePath || '',
  };
};

const normalizeProjects = (projects = []) => {
  const normalized = projects.map(normalizeProject);
  if (!normalized.some((project) => project.id === 'default')) {
    normalized.unshift(createDefaultProject());
  }
  return normalized;
};

export const useUIStore = create(
  persist(
    (set, get) => ({
      // Panel visibility
      sidebarOpen: true,
      rightPanelOpen: true,

      // Theme
      theme: 'cyberpunk', // 'cyberpunk' | 'dark' | 'light'
      appearance: {
        backgroundImage: '',
        backgroundImageOpacity: 0.18,
        themeColor: '#0066FF',
        themeColorOpacity: 0.16,
        assistantAvatar: '',
        userAvatar: '',
      },

      // View mode: 'chat' | 'settings'
      viewMode: 'chat',

      // Settings dialog (legacy, replaced by viewMode)
      settingsOpen: false,

      // Provider config dialog
      providerConfigOpen: false,
      providerConfigTarget: null,

      // Projects management
      projects: [createDefaultProject()],
      activeProjectId: 'default',

      // ===== New Settings State =====

      // Notification settings
      notifications: {
        soundEnabled: true,
        desktopEnabled: false,
        streamComplete: true,
      },

      // Chat settings
      chatSettings: {
        sendOnEnter: true,       // Enter 发送，Shift+Enter 换行
        showTimestamp: true,      // 显示消息时间戳
        showTokenCount: false,    // 显示 Token 用量
        autoScroll: true,         // 自动滚动到底部
        codeCopyButton: true,     // 代码块复制按钮
        fontSize: 14,             // 消息字体大小
      },

      // Keyboard shortcuts
      shortcuts: {
        toggleSidebar: 'Ctrl+B',
        togglePreview: 'Ctrl+P',
        newChat: 'Ctrl+N',
        openSettings: 'Ctrl+,',
        focusInput: 'Ctrl+/',
        toggleTheme: 'Ctrl+Shift+T',
      },

      // Advanced settings
      advancedSettings: {
        streamMode: true,          // 流式输出
        systemPrompt: '',          // 自定义系统提示词
        maxContextMessages: 20,    // 最大上下文消息数
        retryOnError: true,        // 错误自动重试
        showThinking: false,       // 显示思考过程
      },

      // Actions - Panels
      toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
      toggleRightPanel: () => set((s) => ({ rightPanelOpen: !s.rightPanelOpen })),
      setSidebarOpen: (open) => set({ sidebarOpen: open }),
      setRightPanelOpen: (open) => set({ rightPanelOpen: open }),

      // Reset layout to default (both panels open, chat view)
      resetLayout: () => set({ sidebarOpen: true, rightPanelOpen: true, viewMode: 'chat' }),

      // Actions - View Mode
      setViewMode: (mode) => set({ viewMode: mode }),
      openSettings: () => set({ viewMode: 'settings' }),
      openChat: () => set({ viewMode: 'chat' }),

      // Legacy - Settings dialog
      setSettingsOpen: (open) => set({ settingsOpen: open }),
      setProviderConfigOpen: (open) => set({ providerConfigOpen: open }),
      setProviderConfigTarget: (target) => set({ providerConfigTarget: target }),

      // Actions - Theme
      setTheme: (theme) => set({ theme }),
      updateAppearance: (updates) => {
        // Guard against storing large data URLs in localStorage
        if (updates.backgroundImage && updates.backgroundImage.length > 200 * 1024) {
          console.warn('[UIStore] Background image too large for localStorage (' +
            (updates.backgroundImage.length / 1024).toFixed(0) + 'KB). ' +
            'Consider using a smaller image or external URL. Image stored but may exceed quota.');
        }
        set((s) => ({ appearance: { ...s.appearance, ...updates } }));
      },
      cycleTheme: () => {
        const themes = ['cyberpunk', 'dark', 'light'];
        const current = get().theme;
        const nextIndex = (themes.indexOf(current) + 1) % themes.length;
        set({ theme: themes[nextIndex] });
      },

      // Actions - Notifications
      updateNotifications: (updates) =>
        set((s) => ({ notifications: { ...s.notifications, ...updates } })),

      // Actions - Chat Settings
      updateChatSettings: (updates) =>
        set((s) => ({ chatSettings: { ...s.chatSettings, ...updates } })),

      // Actions - Keyboard Shortcuts
      updateShortcuts: (updates) =>
        set((s) => ({ shortcuts: { ...s.shortcuts, ...updates } })),

      // Actions - Advanced Settings
      updateAdvancedSettings: (updates) =>
        set((s) => ({ advancedSettings: { ...s.advancedSettings, ...updates } })),

      // Actions - Projects
      createProject: (name, workspacePath = '') => {
        const now = Date.now();
        const project = {
          id: `project-${now}`,
          name,
          conversationIds: [],
          createdAt: now,
          updatedAt: now,
          workspacePath,
        };
        set((s) => ({
          projects: [...s.projects, project],
          activeProjectId: project.id,
        }));
        return project;
      },

      setActiveProject: (id) => set({ activeProjectId: id }),

      deleteProject: (id) =>
        set((s) => {
          if (s.projects.length <= 1) return s;
          const filtered = s.projects.filter((p) => p.id !== id);
          const newActive =
            s.activeProjectId === id ? filtered[0]?.id || 'default' : s.activeProjectId;
          return { projects: filtered, activeProjectId: newActive };
        }),

      renameProject: (id, name) =>
        set((s) => ({
          projects: s.projects.map((p) =>
            p.id === id ? { ...p, name, updatedAt: Date.now() } : p
          ),
        })),

      addConversationToProject: (projectId, conversationId) =>
        set((s) => ({
          projects: s.projects.map((p) =>
            p.id === projectId
              ? {
                  ...p,
                  conversationIds: [...new Set([...(p.conversationIds || []), String(conversationId)])],
                  updatedAt: Date.now(),
                }
              : p
          ),
        })),

      removeConversationFromProject: (projectId, conversationId) =>
        set((s) => ({
          projects: s.projects.map((p) =>
            p.id === projectId
              ? {
                  ...p,
                  conversationIds: (p.conversationIds || []).filter((id) => id !== String(conversationId)),
                  updatedAt: Date.now(),
                }
              : p
          ),
        })),

      removeConversationFromAllProjects: (conversationId) =>
        set((s) => ({
          projects: s.projects.map((p) => ({
            ...p,
            conversationIds: (p.conversationIds || []).filter((id) => id !== String(conversationId)),
          })),
        })),

      setProjectWorkspace: (projectId, workspacePath) =>
        set((s) => ({
          projects: s.projects.map((p) =>
            p.id === projectId ? { ...p, workspacePath, updatedAt: Date.now() } : p
          ),
        })),

      // Actions - Reset all settings
      resetAllSettings: () =>
        set({
          theme: 'cyberpunk',
          notifications: {
            soundEnabled: true,
            desktopEnabled: false,
            streamComplete: true,
          },
          chatSettings: {
            sendOnEnter: true,
            showTimestamp: true,
            showTokenCount: false,
            autoScroll: true,
            codeCopyButton: true,
            fontSize: 14,
          },
          shortcuts: {
            toggleSidebar: 'Ctrl+B',
            togglePreview: 'Ctrl+P',
            newChat: 'Ctrl+N',
            openSettings: 'Ctrl+,',
            focusInput: 'Ctrl+/',
            toggleTheme: 'Ctrl+Shift+T',
          },
          advancedSettings: {
            streamMode: true,
            systemPrompt: '',
            maxContextMessages: 20,
            retryOnError: true,
            showThinking: false,
          },
          appearance: {
            backgroundImage: '',
            backgroundImageOpacity: 0.18,
            themeColor: '#0066FF',
            themeColorOpacity: 0.16,
            assistantAvatar: '',
            userAvatar: '',
          },
        }),
    }),
    {
      name: 't-code-ui-store',
      partialize: (state) => {
        // Strip oversized background image to prevent localStorage quota errors
        const MAX_BG_SIZE = 500 * 1024; // 500KB
        const safeAppearance = { ...state.appearance };
        if (safeAppearance.backgroundImage && safeAppearance.backgroundImage.length > MAX_BG_SIZE) {
          console.warn('[UIStore] Background image stripped from persisted state — too large for localStorage');
          safeAppearance.backgroundImage = '';
        }
        return {
          theme: state.theme,
          appearance: safeAppearance,
          notifications: state.notifications,
          chatSettings: state.chatSettings,
          shortcuts: state.shortcuts,
          advancedSettings: state.advancedSettings,
          projects: state.projects,
          activeProjectId: state.activeProjectId,
          sidebarOpen: state.sidebarOpen,
          rightPanelOpen: state.rightPanelOpen,
        };
      },
      merge: (persisted, current) => {
        const projects = normalizeProjects(persisted?.projects || current.projects);
        const activeProjectId = projects.some((project) => project.id === persisted?.activeProjectId)
          ? persisted.activeProjectId
          : 'default';

        return {
          ...current,
          ...(persisted || {}),
          appearance: { ...current.appearance, ...(persisted?.appearance || {}) },
          notifications: { ...current.notifications, ...(persisted?.notifications || {}) },
          chatSettings: { ...current.chatSettings, ...(persisted?.chatSettings || {}) },
          shortcuts: { ...current.shortcuts, ...(persisted?.shortcuts || {}) },
          advancedSettings: { ...current.advancedSettings, ...(persisted?.advancedSettings || {}) },
          projects,
          activeProjectId,
          sidebarOpen: true,
          rightPanelOpen: true,
        };
      },
    }
  )
);