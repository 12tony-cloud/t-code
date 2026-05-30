import { create } from 'zustand';
import { persist } from 'zustand/middleware';

let idCounter = Date.now();
const generateId = () => `auto_${++idCounter}_${Math.random().toString(36).slice(2, 8)}`;

/**
 * 自动化任务 Store
 * 管理定时任务：创建、修改、删除、运行状态跟踪
 */
export const useAutomationStore = create(
  persist(
    (set, get) => ({
      // ===== 任务列表 =====
      tasks: [],

      // ===== 运行状态（不持久化） =====
      runningTasks: {},   // { [taskId]: true/false }
      lastResults: {},    // { [taskId]: { success, output, timestamp } }

      // ===== 操作 =====

      /** 创建新任务 */
      addTask: (task) => {
        const newTask = {
          id: generateId(),
          name: '新任务',
          description: '',
          enabled: true,
          schedule: {
            type: 'daily',    // 'once' | 'daily' | 'weekly' | 'custom'
            hour: 8,
            minute: 0,
            day: 1,           // weekly: 0-6, monthly: 1-31
            cron: '',         // 自定义 cron 表达式
          },
          action: {
            type: 'prompt',   // 'prompt' | 'command' | 'url'
            value: '',
          },
          createdAt: Date.now(),
          updatedAt: Date.now(),
          lastRun: null,      // timestamp
          nextRun: null,      // timestamp
          runCount: 0,
          ...task,
        };
        // 计算下次运行时间
        newTask.nextRun = computeNextRun(newTask.schedule);
        set((s) => ({ tasks: [...s.tasks, newTask] }));
        return newTask.id;
      },

      /** 更新任务 */
      updateTask: (id, updates) => {
        set((s) => ({
          tasks: s.tasks.map((t) => {
            if (t.id !== id) return t;
            const updated = { ...t, ...updates, updatedAt: Date.now() };
            // 如果更新了调度，重新计算下次运行
            if (updates.schedule || updates.enabled !== undefined) {
              updated.nextRun = updated.enabled ? computeNextRun(updated.schedule) : null;
            }
            return updated;
          }),
        }));
      },

      /** 删除任务 */
      removeTask: (id) => {
        set((s) => ({
          tasks: s.tasks.filter((t) => t.id !== id),
        }));
      },

      /** 切换启用/禁用 */
      toggleTask: (id) => {
        set((s) => ({
          tasks: s.tasks.map((t) => {
            if (t.id !== id) return t;
            const enabled = !t.enabled;
            return {
              ...t,
              enabled,
              nextRun: enabled ? computeNextRun(t.schedule) : null,
              updatedAt: Date.now(),
            };
          }),
        }));
      },

      /** 设置运行状态 */
      setTaskRunning: (id, running) => {
        set((s) => ({
          runningTasks: { ...s.runningTasks, [id]: running },
        }));
      },

      /** 记录运行结果 */
      setTaskResult: (id, result) => {
        set((s) => ({
          lastResults: { ...s.lastResults, [id]: result },
          tasks: s.tasks.map((t) => {
            if (t.id !== id) return t;
            return {
              ...t,
              lastRun: result.timestamp || Date.now(),
              nextRun: t.enabled ? computeNextRun(t.schedule) : null,
              runCount: t.runCount + 1,
              updatedAt: Date.now(),
            };
          }),
        }));
      },

      /** 检查是否有到期的任务 */
      getDueTasks: () => {
        const now = Date.now();
        return get().tasks.filter(
          (t) => t.enabled && t.nextRun && t.nextRun <= now && !get().runningTasks[t.id]
        );
      },

      /** 重置计算下次运行 */
      recalculateAllNextRuns: () => {
        set((s) => ({
          tasks: s.tasks.map((t) => ({
            ...t,
            nextRun: t.enabled ? computeNextRun(t.schedule) : null,
          })),
        }));
      },
    }),
    {
      name: 't-code-automation-store',
      partialize: (state) => ({
        tasks: state.tasks.map((t) => ({
          id: t.id,
          name: t.name,
          description: t.description,
          enabled: t.enabled,
          schedule: t.schedule,
          action: t.action,
          createdAt: t.createdAt,
          updatedAt: t.updatedAt,
          lastRun: t.lastRun,
          nextRun: t.nextRun,
          runCount: t.runCount,
        })),
      }),
    }
  )
);

// ==================== 调度计算工具 ====================

/**
 * 根据调度配置计算下次运行时间戳
 */
export function computeNextRun(schedule) {
  if (!schedule) return null;
  const now = new Date();
  let next = new Date(now);

  switch (schedule.type) {
    case 'once': {
      // 指定日期时间
      const d = new Date(schedule.targetDate || now);
      d.setHours(schedule.hour || 0, schedule.minute || 0, 0, 0);
      if (d <= now) return null; // 已过期
      return d.getTime();
    }

    case 'daily': {
      next.setHours(schedule.hour || 8, schedule.minute || 0, 0, 0);
      if (next <= now) {
        next.setDate(next.getDate() + 1);
      }
      return next.getTime();
    }

    case 'weekly': {
      const targetDay = schedule.day || 0; // 0=Sunday
      let diff = targetDay - now.getDay();
      if (diff < 0) diff += 7;
      next.setDate(now.getDate() + diff);
      next.setHours(schedule.hour || 8, schedule.minute || 0, 0, 0);
      if (next <= now) {
        next.setDate(next.getDate() + 7);
      }
      return next.getTime();
    }

    case 'monthly': {
      const targetDate = schedule.day || 1;
      next.setDate(targetDate);
      next.setHours(schedule.hour || 8, schedule.minute || 0, 0, 0);
      if (next <= now) {
        next.setMonth(next.getMonth() + 1);
      }
      return next.getTime();
    }

    case 'interval': {
      // 间隔（分钟）
      const intervalMs = (schedule.intervalMinutes || 60) * 60 * 1000;
      return now.getTime() + intervalMs;
    }

    case 'custom': {
      // 极简 cron 解析: "HH:MM" -> 每天此时
      if (schedule.cron && /^\d{1,2}:\d{2}$/.test(schedule.cron)) {
        const [h, m] = schedule.cron.split(':').map(Number);
        next.setHours(h, m, 0, 0);
        if (next <= now) next.setDate(next.getDate() + 1);
        return next.getTime();
      }
      return null;
    }

    default:
      return null;
  }
}

/**
 * 格式化下次运行时间
 */
export function formatNextRun(timestamp) {
  if (!timestamp) return '未调度';
  const d = new Date(timestamp);
  const now = new Date();
  const diff = d.getTime() - now.getTime();

  if (diff < 0) return '已过期';

  const mins = Math.floor(diff / 60000);
  const hours = Math.floor(mins / 60);
  const days = Math.floor(hours / 24);

  if (mins < 1) return '即将执行';
  if (mins < 60) return `${mins} 分钟后`;
  if (hours < 24) return `${hours} 小时后`;
  if (days < 7) return `${days} 天后`;

  return d.toLocaleDateString('zh-CN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * 格式化调度描述
 */
export function formatSchedule(schedule) {
  if (!schedule) return '';
  const pad = (n) => String(n).padStart(2, '0');
  const time = `${pad(schedule.hour)}:${pad(schedule.minute)}`;

  switch (schedule.type) {
    case 'once':
      return schedule.targetDate
        ? `${new Date(schedule.targetDate).toLocaleDateString('zh-CN')} ${time}`
        : `一次性 ${time}`;
    case 'daily':
      return `每天 ${time}`;
    case 'weekly': {
      const days = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
      return `每${days[schedule.day] || '周日'} ${time}`;
    }
    case 'monthly':
      return `每月 ${schedule.day} 日 ${time}`;
    case 'interval':
      return `每 ${schedule.intervalMinutes || 60} 分钟`;
    case 'custom':
      return schedule.cron || '自定义';
    default:
      return '未知调度';
  }
}
