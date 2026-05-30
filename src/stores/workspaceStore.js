import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const useWorkspaceStore = create(
  persist(
    (set, get) => ({
      // 工作空间列表
      workspaces: [],
      // 当前活跃的工作空间路径
      activeWorkspacePath: '',

      // 添加工作空间
      addWorkspace: (path, name) => {
        const existing = get().workspaces.find((w) => w.path === path);
        if (existing) {
          // 如果已存在，切换到它
          set({ activeWorkspacePath: path });
          return;
        }
        set((s) => ({
          workspaces: [
            ...s.workspaces,
            {
              id: `ws-${Date.now()}`,
              name: name || path.split(/[\\/]/).pop() || '未命名',
              path,
              addedAt: Date.now(),
            },
          ],
          activeWorkspacePath: path,
        }));
      },

      // 移除工作空间
      removeWorkspace: (path) => {
        const { workspaces, activeWorkspacePath } = get();
        const filtered = workspaces.filter((w) => w.path !== path);
        let newActive = activeWorkspacePath;
        if (activeWorkspacePath === path) {
          newActive = filtered.length > 0 ? filtered[0].path : '';
        }
        set({ workspaces: filtered, activeWorkspacePath: newActive });
      },

      // 切换工作空间
      setActiveWorkspace: (path) => {
        set({ activeWorkspacePath: path });
      },

      // 重命名工作空间（仅改显示名）
      renameWorkspace: (path, newName) => {
        set((s) => ({
          workspaces: s.workspaces.map((w) =>
            w.path === path ? { ...w, name: newName } : w
          ),
        }));
      },

      // 获取当前工作空间信息
      getActiveWorkspace: () => {
        const { workspaces, activeWorkspacePath } = get();
        return workspaces.find((w) => w.path === activeWorkspacePath) || null;
      },

      // 获取当前工作空间名称
      getActiveWorkspaceName: () => {
        const ws = get().getActiveWorkspace();
        return ws ? ws.name : '未选择工作空间';
      },
    }),
    {
      name: 't-code-workspace-store',
      partialize: (state) => ({
        workspaces: state.workspaces,
        activeWorkspacePath: state.activeWorkspacePath,
      }),
    }
  )
);
