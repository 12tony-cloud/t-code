import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// ==================== 内置技能定义 ====================
export const BUILTIN_SKILLS = [
  {
    id: 'web-search',
    name: '网络搜索',
    description: '允许 AI 搜索互联网获取最新信息，实时查找资料、新闻、数据等',
    icon: 'Search',
    category: '网络',
    version: '1.0.0',
    builtin: true,
    instructions:
      'You have web search capabilities. When the user asks about current events, recent information, or anything that requires up-to-date data, use the web_search tool to find the latest information from the internet. Present the results in a clear, organized manner with citations.',
    tools: [
      {
        name: 'web_search',
        description: 'Search the internet for information. Returns search results with titles, snippets, and URLs.',
        inputSchema: {
          type: 'object',
          properties: {
            query: {
              type: 'string',
              description: 'The search query string',
            },
            count: {
              type: 'number',
              description: 'Number of results to return (1-10, default 5)',
            },
          },
          required: ['query'],
        },
      },
    ],
  },
  {
    id: 'web-fetch',
    name: '网页抓取',
    description: '允许 AI 获取并分析网页内容，阅读文章、文档、API 响应等',
    icon: 'Globe',
    category: '网络',
    version: '1.0.0',
    builtin: true,
    instructions:
      'You can fetch and analyze web page content. When the user wants to read a specific URL, access an API, or extract information from a web page, use the web_fetch tool to retrieve the content and present the relevant information.',
    tools: [
      {
        name: 'web_fetch',
        description: 'Fetch the content of a URL. Returns the page content as markdown text.',
        inputSchema: {
          type: 'object',
          properties: {
            url: {
              type: 'string',
              description: 'The URL to fetch',
            },
            prompt: {
              type: 'string',
              description: 'Optional instruction for what to extract from the page',
            },
          },
          required: ['url'],
        },
      },
    ],
  },
  {
    id: 'code-runner',
    name: '代码运行器',
    description: '允许 AI 在隔离环境中运行 Python 代码片段，用于计算、数据处理等',
    icon: 'Terminal',
    category: '开发',
    version: '1.0.0',
    builtin: true,
    instructions:
      'You can run Python code in an isolated environment. When the user asks you to perform calculations, data analysis, or execute Python scripts, use the code_runner tool. The code will execute in a sandboxed environment and return the output.',
    tools: [
      {
        name: 'code_runner',
        description: 'Run Python code in an isolated sandbox. Returns stdout, stderr, and execution time.',
        inputSchema: {
          type: 'object',
          properties: {
            code: {
              type: 'string',
              description: 'The Python code to execute',
            },
          },
          required: ['code'],
        },
      },
    ],
  },
  {
    id: 'text-analysis',
    name: '文本分析',
    description: '提供文本统计、字数分析、关键词提取等辅助功能',
    icon: 'FileText',
    category: '工具',
    version: '1.0.0',
    builtin: true,
    instructions:
      'You have text analysis capabilities. Use the text_analyze tool for text statistics, word counting, and content analysis tasks.',
    tools: [
      {
        name: 'text_analyze',
        description: 'Analyze text content. Returns character count, word count, line count, and other statistics.',
        inputSchema: {
          type: 'object',
          properties: {
            text: {
              type: 'string',
              description: 'The text to analyze',
            },
            analysis_type: {
              type: 'string',
              description: 'Type of analysis: "stats" (basic stats), "freq" (word frequency), "sentences" (sentence extraction)',
              enum: ['stats', 'freq', 'sentences'],
            },
          },
          required: ['text'],
        },
      },
    ],
  },
];

export const useSkillsStore = create(
  persist(
    (set, get) => ({
      // 已安装/启用的技能状态
      skills: BUILTIN_SKILLS.map((s) => ({
        ...s,
        enabled: true, // 默认全部启用
        config: {},
      })),

      // 用户自定义技能
      customSkills: [],

      // ====== WorkBuddy External Skills ======
      workbuddySkills: [],          // 扫描到的技能元数据
      workbuddySkillContents: {},   // 已加载的技能内容缓存 { skillId: { content, references } }
      workbuddyLoading: false,      // 是否正在扫描
      externalSkillStates: {},      // { skillId: { enabled } }
      externalSkillsNeedRefresh: false, // 旧版原子技能缓存需要刷新为分组技能包

      // ====== Actions ======

      // 切换技能启用/禁用
      toggleSkill: (skillId) =>
        set((state) => ({
          skills: state.skills.map((s) =>
            s.id === skillId ? { ...s, enabled: !s.enabled } : s
          ),
        })),

      // ====== WorkBuddy Skill Actions ======

      // 扫描 WorkBuddy 技能目录
      scanWorkbuddySkills: async () => {
        set({ workbuddyLoading: true });
        try {
          const res = await fetch('/api/skills/scan', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: '{}',
          });
          const data = await res.json();
          if (data.success) {
            const states = get().externalSkillStates || {};
            const groupedIds = new Set((data.skills || []).map((skill) => skill.id));
            set({
              workbuddySkills: (data.skills || []).map((skill) => ({
                ...skill,
                enabled: states[skill.id]?.enabled ?? skill.defaultEnabled ?? skill.enabled ?? false,
              })),
              workbuddySkillContents: Object.fromEntries(
                Object.entries(get().workbuddySkillContents || {}).filter(([id]) => groupedIds.has(id))
              ),
              externalSkillsNeedRefresh: false,
            });
          }
        } catch (e) {
          console.error('Failed to scan skills:', e);
        }
        set({ workbuddyLoading: false });
      },

      // 切换 WorkBuddy 技能启用/禁用
      toggleWorkbuddySkill: (skillId) => {
        const state = get();
        const current = state.workbuddySkills.find((s) => s.id === skillId);
        if (!current) return;
        const newEnabled = !current.enabled;

        // 启用时自动加载聚合摘要。具体子技能由模型按需通过 opensource_skill 临时读取。
        if (newEnabled && !state.workbuddySkillContents[skillId]) {
          fetch('/api/skills/read', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ skill_id: skillId }),
          })
            .then((res) => res.json())
            .then((data) => {
              if (data.success) {
                set((s) => ({
                  workbuddySkillContents: {
                    ...s.workbuddySkillContents,
                    [skillId]: {
                      content: data.skill.content,
                      references: data.skill.references,
                      children: data.skill.children || [],
                    },
                  },
                }));
              }
            })
            .catch(console.error);
        }

        set((state) => ({
          workbuddySkills: state.workbuddySkills.map((s) =>
            s.id === skillId ? { ...s, enabled: newEnabled } : s
          ),
          externalSkillStates: {
            ...state.externalSkillStates,
            [skillId]: {
              ...(state.externalSkillStates[skillId] || {}),
            enabled: newEnabled,
              touched: true,
            },
          },
        }));
      },

      // 设置技能启用状态
      setSkillEnabled: (skillId, enabled) =>
        set((state) => ({
          skills: state.skills.map((s) =>
            s.id === skillId ? { ...s, enabled } : s
          ),
        })),

      // 重置为默认状态
      resetSkills: () =>
        set((state) => ({
          skills: BUILTIN_SKILLS.map((s) => ({
            ...s,
            enabled: true,
            config: {},
          })),
          customSkills: [],
          externalSkillStates: {},
          workbuddySkills: state.workbuddySkills.map((skill) => ({
            ...skill,
            enabled: skill.defaultEnabled ?? skill.enabled ?? false,
          })),
          workbuddySkillContents: {},
        })),

      // 添加自定义技能
      addCustomSkill: (skill) =>
        set((state) => ({
          customSkills: [
            ...state.customSkills,
            {
              ...skill,
              id: `custom-${Date.now()}`,
              builtin: false,
              enabled: true,
              config: {},
              createdAt: Date.now(),
            },
          ],
        })),

      // 删除自定义技能
      removeCustomSkill: (skillId) =>
        set((state) => ({
          customSkills: state.customSkills.filter((s) => s.id !== skillId),
        })),

      // 更新自定义技能
      updateCustomSkill: (skillId, updates) =>
        set((state) => ({
          customSkills: state.customSkills.map((s) =>
            s.id === skillId ? { ...s, ...updates } : s
          ),
        })),

      // ====== Getters ======

      // 获取所有已启用的技能
      getEnabledSkills: () => {
        const { skills, customSkills } = get();
        return [
          ...skills.filter((s) => s.enabled),
          ...customSkills.filter((s) => s.enabled),
        ];
      },

      // 获取所有已启用技能的 tools（用于发送给 AI）
      getSkillTools: () => {
        return get()
          .getEnabledSkills()
          .flatMap((s) => s.tools || []);
      },

      // 获取所有已启用技能的 instructions（追加到系统提示词）
      getSkillInstructions: () => {
        const state = get();
        const builtinInst = state.skills
          .filter((s) => s.enabled)
          .map((s) => s.instructions || '')
          .filter(Boolean)
          .join('\n\n');

        // Collect WorkBuddy skill instructions
        const wbParts = [];
        state.workbuddySkills
          .filter((s) => s.enabled)
          .forEach((s) => {
            const cached = state.workbuddySkillContents[s.id];
            if (cached) {
              wbParts.push(`### Skill Group: ${s.name}\n${cached.content}\n`);
            } else if (s.instructions) {
              wbParts.push(`### Skill Group: ${s.name}\n${s.instructions}\n`);
            }
          });

        const wbInst = wbParts.join('\n\n');
        if (builtinInst && wbInst) return builtinInst + '\n\n## 外部技能指令\n\n' + wbInst;
        if (wbInst) return '## 外部技能指令\n\n' + wbInst;
        return builtinInst;
      },

      // 获取某个技能
      getSkill: (skillId) => {
        const { skills, customSkills } = get();
        return (
          skills.find((s) => s.id === skillId) ||
          customSkills.find((s) => s.id === skillId)
        );
      },
    }),
    {
      name: 't-code-skills-store',
      partialize: (state) => ({
        skills: state.skills.map((s) => ({
          id: s.id,
          enabled: s.enabled,
          config: s.config,
        })),
        customSkills: state.customSkills,
        externalSkillStates: state.externalSkillStates,
        externalSkillsNeedRefresh: state.externalSkillsNeedRefresh,
        workbuddySkills: state.workbuddySkills.map((s) => ({
          ...s,
          content: undefined,
          references: undefined,
        })),
        // NOTE: workbuddySkillContents intentionally excluded from persistence.
        // SKILL.md files can be several MB — storing them in localStorage (5-10MB limit)
        // would quickly overflow. Instead, they are loaded on-demand from the backend API.
      }),
      // 合并持久化数据与内置技能定义
      merge: (persisted, current) => {
        // Defensive merge — handle corrupted persisted data
        try {
          if (!persisted || typeof persisted !== 'object') return { ...current };
        // 从持久化中提取启用的技能 ID 和配置
        const enabledMap = {};
        (persisted.skills || []).forEach((s) => {
          enabledMap[s.id] = { enabled: s.enabled, config: s.config || {} };
        });

        // 重新构建技能列表，以 BUILTIN_SKILLS 为准但合并启用状态
        const mergedSkills = BUILTIN_SKILLS.map((builtin) => {
          const saved = enabledMap[builtin.id];
          return {
            ...builtin,
            enabled: saved ? saved.enabled : true,
            config: saved ? saved.config : {},
          };
        });

        const externalSkillStates = persisted.externalSkillStates || {};
        const rawPersistedExternalSkills = persisted.workbuddySkills || [];
        const persistedExternalSkills = rawPersistedExternalSkills
          .filter((skill) => skill.grouped || String(skill.id || '').startsWith('project:') || String(skill.id || '').startsWith('workbuddy:'))
          .map((skill) => ({
          ...skill,
          enabled: externalSkillStates[skill.id]?.enabled ?? skill.defaultEnabled ?? skill.enabled ?? false,
        }));
        const groupedIds = new Set(persistedExternalSkills.map((skill) => skill.id));
        const persistedExternalContents = Object.fromEntries(
          Object.entries(persisted.workbuddySkillContents || {}).filter(([id]) => groupedIds.has(id))
        );
        const staleExternalSkillCache =
          rawPersistedExternalSkills.length > 0 && persistedExternalSkills.length !== rawPersistedExternalSkills.length;

        return {
          ...current,  // 保留所有 actions/getters
          skills: mergedSkills,
          customSkills: persisted.customSkills || current.customSkills || [],
          externalSkillStates,
          workbuddySkills: persistedExternalSkills,
          workbuddySkillContents: persistedExternalContents,
          externalSkillsNeedRefresh: staleExternalSkillCache || persisted.externalSkillsNeedRefresh || false,
        };
        } catch (err) {
          console.warn('[skillsStore] Merge failed, using current state:', err);
          return { ...current };
        }
      },
    }
  )
);
