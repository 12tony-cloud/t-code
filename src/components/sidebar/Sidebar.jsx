import { useMemo, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock3,
  FolderOpen,
  FolderPlus,
  Layers3,
  MessageSquare,
  MoreHorizontal,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useChatStore } from '../../stores/chatStore';
import { useUIStore } from '../../stores/uiStore';
import { useWorkspaceStore } from '../../stores/workspaceStore';

const now = () => Date.now();

function formatRelativeTime(timestamp) {
  if (!timestamp) return '无活动';
  const diff = Math.max(0, now() - timestamp);
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return '刚刚';
  if (minutes < 60) return `${minutes} 分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} 小时前`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} 天前`;
  return new Date(timestamp).toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' });
}

function getTimeGroup(timestamp) {
  const date = new Date(timestamp || 0);
  const today = new Date();
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const startOfYesterday = startOfToday - 86400000;
  const startOfWeek = startOfToday - 6 * 86400000;

  if (date.getTime() >= startOfToday) return '今天';
  if (date.getTime() >= startOfYesterday) return '昨天';
  if (date.getTime() >= startOfWeek) return '最近 7 天';
  return '更早';
}

function getConversationPreview(conversation) {
  const last = [...(conversation.messages || [])].reverse().find((message) => message.content);
  return last?.content?.replace(/\s+/g, ' ').slice(0, 72) || '还没有消息';
}

function getProjectMeta(project, conversations, workspaces) {
  const isDefault = project.id === 'default';
  const ids = new Set(project.conversationIds || []);
  const projectConversations = isDefault
    ? conversations
    : conversations.filter((conversation) => ids.has(conversation.id));
  const messageCount = projectConversations.reduce((sum, conversation) => sum + (conversation.messages?.length || 0), 0);
  const lastActivity = projectConversations.reduce(
    (latest, conversation) => Math.max(latest, conversation.updatedAt || conversation.createdAt || 0),
    project.updatedAt || project.createdAt || 0
  );
  const workspace = project.workspacePath
    ? workspaces.find((item) => item.path === project.workspacePath)
    : null;

  return {
    conversationCount: projectConversations.length,
    messageCount,
    lastActivity,
    workspaceName: workspace?.name || (project.workspacePath ? project.workspacePath.split(/[\\/]/).pop() : ''),
  };
}

function SectionHeader({ icon: Icon, title, count, expanded, onToggle, actionIcon: ActionIcon, actionTitle, onAction }) {
  return (
    <div
      onClick={onToggle}
      style={sectionHeaderStyle}
      onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--text-primary)'; }}
      onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-secondary)'; }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0 }}>
        <Icon size={13} />
        <span>{title}</span>
        {typeof count === 'number' && <span style={countPillStyle}>{count}</span>}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
        {ActionIcon && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onAction?.();
            }}
            style={iconButtonStyle}
            title={actionTitle}
          >
            <ActionIcon size={13} />
          </button>
        )}
        {expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
      </div>
    </div>
  );
}

export default function Sidebar() {
  const {
    conversations,
    activeConversationId,
    setActiveConversation,
    createConversation,
    deleteConversation,
    renameConversation,
  } = useChatStore();

  const {
    projects,
    activeProjectId,
    setActiveProject,
    createProject,
    deleteProject,
    renameProject,
    addConversationToProject,
    removeConversationFromAllProjects,
    setProjectWorkspace,
  } = useUIStore();

  const {
    workspaces,
    activeWorkspacePath,
    addWorkspace,
    removeWorkspace,
    setActiveWorkspace,
    renameWorkspace,
  } = useWorkspaceStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [projectsExpanded, setProjectsExpanded] = useState(true);
  const [workspacesExpanded, setWorkspacesExpanded] = useState(false);
  const [showNewProject, setShowNewProject] = useState(false);
  const [showAddWorkspace, setShowAddWorkspace] = useState(false);
  const [autoCreateWorkspace, setAutoCreateWorkspace] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [newWorkspacePath, setNewWorkspacePath] = useState('');
  const [editingProjectId, setEditingProjectId] = useState(null);
  const [editingProjectName, setEditingProjectName] = useState('');
  const [editingWorkspacePath, setEditingWorkspacePath] = useState(null);
  const [editingWorkspaceName, setEditingWorkspaceName] = useState('');
  const [editingConversationId, setEditingConversationId] = useState(null);
  const [editingConversationTitle, setEditingConversationTitle] = useState('');

  const activeProject = projects.find((project) => project.id === activeProjectId) || projects[0];
  const activeWorkspace = workspaces.find((workspace) => workspace.path === activeWorkspacePath);

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const visibleConversations = useMemo(() => {
    const projectConversationIds = new Set(activeProject?.conversationIds || []);
    return conversations
      .filter((conversation) => {
        const inProject =
          !activeProject ||
          activeProject.id === 'default' ||
          projectConversationIds.has(conversation.id);
        const matchesSearch =
          !normalizedSearch ||
          conversation.title.toLowerCase().includes(normalizedSearch) ||
          getConversationPreview(conversation).toLowerCase().includes(normalizedSearch);
        return inProject && matchesSearch;
      })
      .sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
  }, [activeProject, conversations, normalizedSearch]);

  const groupedConversations = visibleConversations.reduce((groups, conversation) => {
    const group = getTimeGroup(conversation.updatedAt || conversation.createdAt);
    if (!groups[group]) groups[group] = [];
    groups[group].push(conversation);
    return groups;
  }, {});

  const projectRows = useMemo(() => {
    return projects
      .map((project) => ({
        ...project,
        meta: getProjectMeta(project, conversations, workspaces),
      }))
      .sort((a, b) => {
        if (a.id === 'default') return -1;
        if (b.id === 'default') return 1;
        return (b.meta.lastActivity || 0) - (a.meta.lastActivity || 0);
      });
  }, [conversations, projects, workspaces]);

  const activeProjectMeta = activeProject ? getProjectMeta(activeProject, conversations, workspaces) : null;

  const handleNewChat = () => {
    const conversation = createConversation('新对话');
    if (activeProject && activeProject.id !== 'default') {
      addConversationToProject(activeProject.id, conversation.id);
    }
    if (!activeProject || activeProject.id === 'default') {
      setActiveProject('default');
    }
  };

  const handleCreateProject = () => {
    const name = newProjectName.trim();
    if (!name) return;
    createProject(name, activeWorkspacePath || '');
    setNewProjectName('');
    setShowNewProject(false);
  };

  const handleCreateWorkspace = () => {
    const path = newWorkspacePath.trim();
    if (!path) return;
    addWorkspace(path);
    setNewWorkspacePath('');
    setShowAddWorkspace(false);
    setAutoCreateWorkspace(false);
  };

  const handleSelectDirectory = async () => {
    try {
      // 优先使用 Electron API（如果在 Electron 环境中）
      if (window.electronAPI?.selectDirectory) {
        const path = await window.electronAPI.selectDirectory();
        if (path) {
          setNewWorkspacePath(path);
        }
        return;
      }

      // 尝试使用 HTML5 File System Access API 选择目录
      if (window.showDirectoryPicker) {
        const directoryHandle = await window.showDirectoryPicker();
        // 注意：showDirectoryPicker 返回的是 DirectoryHandle，无法直接获取完整路径
        // 在 Electron 环境中，建议通过 window.electronAPI 调用主进程来获取路径
        setNewWorkspacePath(directoryHandle.name);
        // 提示用户：在 Web 环境中无法获取完整路径
        alert('提示：在浏览器中无法获取完整目录路径。如需完整路径，请在 Electron 应用中使用此功能。');
      } else {
        // fallback: 使用隐藏的 input 元素（只能获取文件名，无法获取完整路径）
        const input = document.createElement('input');
        input.type = 'file';
        input.webkitdirectory = true;
        input.style.display = 'none';
        input.onchange = (event) => {
          // 在 Electron 环境中，event.target.files[0].path 可能包含完整路径
          // 在 Web 环境中，只有文件名
          const file = event.target.files[0];
          const filePath = file?.path || '';
          if (filePath) {
            // 从文件路径中提取目录路径
            const lastSlash = Math.max(filePath.lastIndexOf('/'), filePath.lastIndexOf('\\'));
            const dirPath = lastSlash > 0 ? filePath.substring(0, lastSlash) : filePath;
            setNewWorkspacePath(dirPath);
          } else {
            alert('无法获取目录路径，请在 Electron 应用中使用此功能。');
          }
        };
        document.body.appendChild(input);
        input.click();
        // 延迟移除，确保 change 事件已经触发
        setTimeout(() => document.body.removeChild(input), 1000);
      }
    } catch (error) {
      // 用户取消了选择或发生错误
      if (error.name !== 'AbortError') {
        console.error('目录选择失败', error);
      }
    }
  };

  const handleAutoCreateWorkspace = () => {
    // 在用户文档目录下创建新的 TCode 工作文件夹
    const now = new Date();
    const ts = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;
    let basePath;
    const platform = window.electronAPI?.platform || 'win32';
    if (platform === 'win32') {
      basePath = localStorage.getItem('tcode-workspace-base') || 'C:\\Users\\Public\\Documents\\TCodeWorkspace';
    } else if (platform === 'darwin') {
      basePath = localStorage.getItem('tcode-workspace-base') || '/Users/Shared/Documents/TCodeWorkspace';
    } else {
      basePath = localStorage.getItem('tcode-workspace-base') || '/home/TCodeWorkspace';
    }
    const sep = platform === 'win32' ? '\\' : '/';
    const newPath = `${basePath}${sep}${ts}`;
    addWorkspace(newPath);
    setNewWorkspacePath('');
    setShowAddWorkspace(false);
    setAutoCreateWorkspace(false);
  };

  const handleProjectRename = (id) => {
    const name = editingProjectName.trim();
    if (name) renameProject(id, name);
    setEditingProjectId(null);
    setEditingProjectName('');
  };

  const handleWorkspaceRename = (path) => {
    const name = editingWorkspaceName.trim();
    if (name) renameWorkspace(path, name);
    setEditingWorkspacePath(null);
    setEditingWorkspaceName('');
  };

  const handleConversationRename = (id) => {
    const title = editingConversationTitle.trim();
    if (title) renameConversation(id, title);
    setEditingConversationId(null);
    setEditingConversationTitle('');
  };

  const handleDeleteConversation = (id) => {
    removeConversationFromAllProjects(id);
    deleteConversation(id);
  };

  const handleActivateProject = (project) => {
    setActiveProject(project.id);
    if (project.workspacePath) setActiveWorkspace(project.workspacePath);
  };

  return (
    <aside style={sidebarStyle}>
      <div style={topBarStyle}>
        <button
          type="button"
          onClick={() => useUIStore.getState().openChat()}
          style={brandButtonStyle}
          title="返回对话"
        >
          <Layers3 size={17} />
          <span>T Code</span>
        </button>
        <button type="button" onClick={handleNewChat} style={newChatButtonStyle} title="新建对话">
          <Plus size={14} />
          <span>新对话</span>
        </button>
      </div>

      <div style={summaryPanelStyle}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
          <div style={{ minWidth: 0 }}>
            <div style={eyebrowStyle}>当前项目</div>
            <div style={activeProjectTitleStyle}>{activeProject?.name || '全部项目'}</div>
          </div>
          <span style={statusBadgeStyle}>
            <CheckCircle2 size={11} />
            就绪
          </span>
        </div>
        <div style={summaryGridStyle}>
          <div>
            <div style={metricValueStyle}>{activeProjectMeta?.conversationCount || 0}</div>
            <div style={metricLabelStyle}>会话</div>
          </div>
          <div>
            <div style={metricValueStyle}>{activeProjectMeta?.messageCount || 0}</div>
            <div style={metricLabelStyle}>消息</div>
          </div>
          <div>
            <div style={metricValueStyle}>{formatRelativeTime(activeProjectMeta?.lastActivity)}</div>
            <div style={metricLabelStyle}>最近活动</div>
          </div>
        </div>
        <div style={workspaceLineStyle}>
          <FolderOpen size={12} />
          <span>{activeWorkspace?.name || activeProjectMeta?.workspaceName || '未绑定工作区'}</span>
        </div>
      </div>

      <div style={searchWrapStyle}>
        <Search size={14} color="var(--text-muted)" style={searchIconStyle} />
        <input
          type="text"
          placeholder="搜索项目、会话内容..."
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setSearchQuery('');
          }}
          style={searchInputStyle}
        />
        {searchQuery && (
          <button type="button" onClick={() => setSearchQuery('')} style={clearSearchStyle} title="清空搜索">
            <X size={12} />
          </button>
        )}
      </div>

      <div style={scrollAreaStyle}>
        <section style={sectionStyle}>
          <SectionHeader
            icon={Briefcase}
            title="项目队列"
            count={projects.length}
            expanded={projectsExpanded}
            onToggle={() => setProjectsExpanded((value) => !value)}
            actionIcon={FolderPlus}
            actionTitle="新建项目"
            onAction={() => setShowNewProject((value) => !value)}
          />
          {projectsExpanded && (
            <div style={sectionBodyStyle}>
              {showNewProject && (
                <input
                  value={newProjectName}
                  onChange={(event) => setNewProjectName(event.target.value)}
                  onBlur={handleCreateProject}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') handleCreateProject();
                    if (event.key === 'Escape') {
                      setShowNewProject(false);
                      setNewProjectName('');
                    }
                  }}
                  placeholder="项目名称"
                  autoFocus
                  style={inlineInputStyle}
                />
              )}

              {projectRows.map((project) => {
                const active = project.id === activeProjectId;
                const canDelete = project.id !== 'default' && projects.length > 1;
                return (
                  <div
                    key={project.id}
                    className="sidebar-card-button"
                    role="button"
                    tabIndex={0}
                    onClick={(event) => {
                      handleActivateProject(project);
                      event.currentTarget.focus();
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        handleActivateProject(project);
                        event.currentTarget.focus();
                      }
                    }}
                    style={{
                      ...projectCardStyle,
                      ...(active ? activeProjectCardStyle : {}),
                    }}
                    onMouseEnter={(event) => {
                      if (!active) event.currentTarget.style.background = 'rgba(255,255,255,0.045)';
                    }}
                    onMouseLeave={(event) => {
                      if (!active) event.currentTarget.style.background = 'transparent';
                    }}
                  >
                    <div style={projectMarkerStyle(active)} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={projectTitleRowStyle}>
                        {editingProjectId === project.id ? (
                          <input
                            value={editingProjectName}
                            onChange={(event) => setEditingProjectName(event.target.value)}
                            onBlur={() => handleProjectRename(project.id)}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter') handleProjectRename(project.id);
                              if (event.key === 'Escape') setEditingProjectId(null);
                            }}
                            autoFocus
                            style={inlineInputStyle}
                            onClick={(event) => event.stopPropagation()}
                          />
                        ) : (
                          <span
                            style={{
                              ...projectTitleStyle,
                              color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                            }}
                            onDoubleClick={(event) => {
                              event.stopPropagation();
                              setEditingProjectId(project.id);
                              setEditingProjectName(project.name);
                            }}
                          >
                            {project.name}
                          </span>
                        )}
                        <span style={projectCountStyle}>{project.meta.conversationCount}</span>
                      </div>
                      <div style={projectMetaStyle}>
                        <span>{project.meta.messageCount} 消息</span>
                        <span>{formatRelativeTime(project.meta.lastActivity)}</span>
                      </div>
                      <div style={projectWorkspaceStyle}>
                        <FolderOpen size={10} />
                        <span>{project.meta.workspaceName || '未绑定工作区'}</span>
                      </div>
                    </div>
                    <div style={projectActionsStyle}>
                      {activeWorkspacePath && project.id !== 'default' && (
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            setProjectWorkspace(project.id, activeWorkspacePath);
                          }}
                          style={smallActionButtonStyle}
                          title="绑定当前工作区"
                        >
                          <MoreHorizontal size={12} />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            deleteProject(project.id);
                          }}
                          style={smallActionButtonStyle}
                          title="删除项目"
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section style={sectionStyle}>
          <SectionHeader
            icon={FolderOpen}
            title="工作区"
            count={workspaces.length}
            expanded={workspacesExpanded}
            onToggle={() => setWorkspacesExpanded((value) => !value)}
            actionIcon={FolderPlus}
            actionTitle="添加工作区"
            onAction={() => {
              setWorkspacesExpanded(true);
              setShowAddWorkspace(true);
            }}
          />
          {workspacesExpanded && (
            <div style={sectionBodyStyle}>
              {showAddWorkspace && (
                <div>
                  <div style={{ display: 'flex', gap: '6px', marginBottom: '5px' }}>
                    <button
                      type="button"
                      onClick={handleSelectDirectory}
                      style={{
                        height: '28px',
                        padding: '0 10px',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid rgba(0,102,255,0.28)',
                        background: 'rgba(0,102,255,0.08)',
                        color: '#0066FF',
                        cursor: 'pointer',
                        fontSize: '11px',
                        fontFamily: 'inherit',
                        fontWeight: 600,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '5px',
                        whiteSpace: 'nowrap',
                      }}
                      title="选择已有目录作为工作区"
                    >
                      <FolderOpen size={11} />
                      选择目录
                    </button>
                    <button
                      type="button"
                      onClick={(e) => { e.preventDefault(); handleAutoCreateWorkspace(); }}
                      style={{
                        height: '28px',
                        padding: '0 10px',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid rgba(0, 255, 157, 0.28)',
                        background: 'rgba(0, 255, 157, 0.08)',
                        color: '#00FF9D',
                        cursor: 'pointer',
                        fontSize: '11px',
                        fontFamily: 'inherit',
                        fontWeight: 600,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '5px',
                        whiteSpace: 'nowrap',
                      }}
                      title="在用户文档目录自动新建一个时间戳命名的文件夹作为工作区"
                    >
                      <Plus size={11} />
                      自动新建
                    </button>
                  </div>
                  {newWorkspacePath && (
                    <div style={{ fontSize: '10px', color: 'var(--text-secondary)', marginBottom: '5px', fontFamily: '"Geist Mono", monospace' }}>
                      已选择: {newWorkspacePath}
                    </div>
                  )}
                  <div style={inputHintStyle}>点击「选择目录」从浏览器选择已有目录，或点击「自动新建」创建新目录</div>
                </div>
              )}

              {workspaces.length === 0 && (
                <div style={emptyLineStyle}>还没有工作区，点击 + 添加目录。</div>
              )}

              {workspaces.map((workspace) => {
                const active = workspace.path === activeWorkspacePath;
                return (
                  <div
                    key={workspace.id}
                    className="sidebar-card-button"
                    role="button"
                    tabIndex={0}
                    onClick={(event) => {
                      setActiveWorkspace(workspace.path);
                      event.currentTarget.focus();
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        setActiveWorkspace(workspace.path);
                        event.currentTarget.focus();
                      }
                    }}
                    style={{
                      ...workspaceRowStyle,
                      ...(active ? activeWorkspaceRowStyle : {}),
                    }}
                  >
                    <FolderOpen size={13} color={active ? '#00FF9D' : 'var(--text-muted)'} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      {editingWorkspacePath === workspace.path ? (
                        <input
                          value={editingWorkspaceName}
                          onChange={(event) => setEditingWorkspaceName(event.target.value)}
                          onBlur={() => handleWorkspaceRename(workspace.path)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') handleWorkspaceRename(workspace.path);
                            if (event.key === 'Escape') setEditingWorkspacePath(null);
                          }}
                          autoFocus
                          style={inlineInputStyle}
                          onClick={(event) => event.stopPropagation()}
                        />
                      ) : (
                        <div
                          style={workspaceNameStyle(active)}
                          onDoubleClick={(event) => {
                            event.stopPropagation();
                            setEditingWorkspacePath(workspace.path);
                            setEditingWorkspaceName(workspace.name);
                          }}
                        >
                          {workspace.name}
                        </div>
                      )}
                      <div style={workspacePathStyle}>{workspace.path}</div>
                    </div>
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        removeWorkspace(workspace.path);
                      }}
                      style={smallActionButtonStyle}
                      title="移除工作区"
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section style={{ ...sectionStyle, paddingBottom: '12px' }}>
          <div style={conversationHeaderStyle}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
              <MessageSquare size={13} />
              <span>会话</span>
              <span style={countPillStyle}>{visibleConversations.length}</span>
            </div>
            <button type="button" onClick={handleNewChat} style={iconButtonStyle} title="新建对话">
              <Plus size={13} />
            </button>
          </div>

          {visibleConversations.length === 0 && (
            <div style={emptyStateStyle}>
              {searchQuery ? '没有匹配的会话。' : '该项目还没有会话。'}
            </div>
          )}

          {['今天', '昨天', '最近 7 天', '更早'].map((groupName) => {
            const items = groupedConversations[groupName] || [];
            if (items.length === 0) return null;
            return (
              <div key={groupName} style={conversationGroupStyle}>
                <div style={conversationGroupLabelStyle}>{groupName}</div>
                {items.map((conversation) => {
                  const active = conversation.id === activeConversationId;
                  return (
                    <div
                      key={conversation.id}
                      className="sidebar-card-button"
                      role="button"
                      tabIndex={0}
                      onClick={(event) => {
                        setActiveConversation(conversation.id);
                        event.preventDefault();
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          setActiveConversation(conversation.id);
                        }
                      }}
                      style={{
                        ...conversationCardStyle,
                        ...(active ? activeConversationCardStyle : {}),
                      }}
                      onMouseEnter={(event) => {
                        if (!active) event.currentTarget.style.background = 'rgba(255,255,255,0.04)';
                      }}
                      onMouseLeave={(event) => {
                        if (!active) event.currentTarget.style.background = 'transparent';
                      }}
                    >
                      <div style={conversationIconStyle(active)}>
                        <MessageSquare size={13} />
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        {editingConversationId === conversation.id ? (
                          <input
                            value={editingConversationTitle}
                            onChange={(event) => setEditingConversationTitle(event.target.value)}
                            onBlur={() => handleConversationRename(conversation.id)}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter') handleConversationRename(conversation.id);
                              if (event.key === 'Escape') setEditingConversationId(null);
                            }}
                            autoFocus
                            style={inlineInputStyle}
                            onClick={(event) => event.stopPropagation()}
                          />
                        ) : (
                          <div
                            style={conversationTitleStyle(active)}
                            onDoubleClick={(event) => {
                              event.stopPropagation();
                              setEditingConversationId(conversation.id);
                              setEditingConversationTitle(conversation.title);
                            }}
                          >
                            {conversation.title}
                          </div>
                        )}
                        <div style={conversationPreviewStyle}>{getConversationPreview(conversation)}</div>
                        <div style={conversationMetaStyle}>
                          <span>{conversation.messages?.length || 0} 条消息</span>
                          <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <Clock3 size={10} />
                            {formatRelativeTime(conversation.updatedAt || conversation.createdAt)}
                          </span>
                        </div>
                      </div>
                      {active && (
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            if (visibleConversations.length > 1 || conversations.length > 1) {
                              handleDeleteConversation(conversation.id);
                            }
                          }}
                          style={smallActionButtonStyle}
                          title="删除对话"
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </section>
      </div>
    </aside>
  );
}

const sidebarStyle = {
  width: '100%',
  height: '100%',
  display: 'flex',
  flexDirection: 'column',
  borderRight: '1px solid var(--border-subtle)',
  background: 'linear-gradient(180deg, rgba(12,16,28,0.96), rgba(8,11,19,0.94))',
  flexShrink: 0,
};

const topBarStyle = {
  padding: '12px',
  borderBottom: '1px solid var(--border-subtle)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '8px',
};

const brandButtonStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  border: 'none',
  background: 'transparent',
  color: 'var(--text-primary)',
  fontSize: '15px',
  fontWeight: 700,
  cursor: 'pointer',
  padding: '6px 4px',
  letterSpacing: 0,
};

const newChatButtonStyle = {
  height: '30px',
  display: 'flex',
  alignItems: 'center',
  gap: '5px',
  border: '1px solid rgba(0,102,255,0.28)',
  background: 'rgba(0,102,255,0.16)',
  color: 'var(--text-primary)',
  borderRadius: 'var(--radius-sm)',
  fontSize: '12px',
  fontWeight: 600,
  padding: '0 9px',
  cursor: 'pointer',
};

const summaryPanelStyle = {
  margin: '10px 10px 8px',
  padding: '11px',
  borderRadius: 'var(--radius-md)',
  background: 'rgba(255,255,255,0.035)',
  border: '1px solid var(--border-subtle)',
};

const eyebrowStyle = {
  fontSize: '10px',
  color: 'var(--text-muted)',
  marginBottom: '3px',
};

const activeProjectTitleStyle = {
  fontSize: '14px',
  fontWeight: 650,
  color: 'var(--text-primary)',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
};

const statusBadgeStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: '4px',
  color: '#00FF9D',
  background: 'rgba(0,255,157,0.08)',
  border: '1px solid rgba(0,255,157,0.18)',
  borderRadius: '999px',
  padding: '3px 7px',
  fontSize: '10px',
  flexShrink: 0,
};

const summaryGridStyle = {
  display: 'grid',
  gridTemplateColumns: '0.8fr 0.8fr 1.4fr',
  gap: '8px',
  marginTop: '12px',
};

const metricValueStyle = {
  color: 'var(--text-primary)',
  fontSize: '12px',
  fontWeight: 600,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
};

const metricLabelStyle = {
  color: 'var(--text-muted)',
  fontSize: '9px',
  marginTop: '2px',
};

const workspaceLineStyle = {
  marginTop: '10px',
  display: 'flex',
  alignItems: 'center',
  gap: '6px',
  color: 'var(--text-muted)',
  fontSize: '10px',
  minWidth: 0,
};

const searchWrapStyle = {
  position: 'relative',
  padding: '0 10px 10px',
};

const searchIconStyle = {
  position: 'absolute',
  left: '20px',
  top: '50%',
  transform: 'translateY(-50%)',
  pointerEvents: 'none',
};

const searchInputStyle = {
  width: '100%',
  height: '34px',
  padding: '0 30px 0 30px',
  background: 'rgba(255,255,255,0.045)',
  border: '1px solid var(--border-subtle)',
  borderRadius: 'var(--radius-md)',
  color: 'var(--text-primary)',
  fontSize: '12px',
  outline: 'none',
  fontFamily: 'inherit',
  boxSizing: 'border-box',
};

const clearSearchStyle = {
  position: 'absolute',
  right: '18px',
  top: '50%',
  transform: 'translateY(-50%)',
  border: 'none',
  background: 'transparent',
  color: 'var(--text-muted)',
  cursor: 'pointer',
  display: 'flex',
};

const scrollAreaStyle = {
  flex: 1,
  overflow: 'auto',
  padding: '0 8px 10px',
};

const sectionStyle = {
  borderTop: '1px solid var(--border-subtle)',
  paddingTop: '8px',
  marginTop: '8px',
};

const sectionHeaderStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '6px 4px 7px',
  cursor: 'pointer',
  fontSize: '11px',
  fontWeight: 650,
  color: 'var(--text-secondary)',
  transition: 'color var(--transition-fast)',
};

const sectionBodyStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: '5px',
};

const countPillStyle = {
  color: 'var(--text-muted)',
  background: 'rgba(255,255,255,0.045)',
  border: '1px solid var(--border-subtle)',
  borderRadius: '999px',
  padding: '1px 6px',
  fontSize: '10px',
  fontWeight: 500,
};

const iconButtonStyle = {
  width: '24px',
  height: '24px',
  border: 'none',
  borderRadius: 'var(--radius-sm)',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: 'var(--text-muted)',
  background: 'transparent',
  cursor: 'pointer',
};

const inlineInputStyle = {
  width: '100%',
  minHeight: '28px',
  padding: '5px 8px',
  borderRadius: 'var(--radius-sm)',
  border: '1px solid var(--accent-primary)',
  background: 'rgba(255,255,255,0.06)',
  color: 'var(--text-primary)',
  fontSize: '12px',
  outline: 'none',
  fontFamily: 'inherit',
  boxSizing: 'border-box',
};

const projectCardStyle = {
  position: 'relative',
  width: '100%',
  display: 'flex',
  alignItems: 'stretch',
  gap: '9px',
  padding: '9px 8px 9px 9px',
  borderRadius: 'var(--radius-md)',
  border: '1px solid transparent',
  background: 'transparent',
  color: 'inherit',
  cursor: 'pointer',
  textAlign: 'left',
  outline: 'none',
  WebkitTapHighlightColor: 'transparent',
  transition: 'background var(--transition-fast), border-color var(--transition-fast)',
};

const activeProjectCardStyle = {
  background: 'rgba(0,102,255,0.13)',
  borderColor: 'rgba(0,102,255,0.24)',
};

const projectMarkerStyle = (active) => ({
  width: '3px',
  borderRadius: '999px',
  background: active ? 'var(--accent-primary)' : 'rgba(255,255,255,0.08)',
  flexShrink: 0,
});

const projectTitleRowStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '8px',
};

const projectTitleStyle = {
  fontSize: '12px',
  fontWeight: 600,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
};

const projectCountStyle = {
  color: 'var(--text-muted)',
  fontSize: '10px',
  background: 'rgba(255,255,255,0.045)',
  borderRadius: '999px',
  padding: '1px 6px',
  flexShrink: 0,
};

const projectMetaStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  marginTop: '4px',
  color: 'var(--text-muted)',
  fontSize: '10px',
};

const projectWorkspaceStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: '4px',
  marginTop: '5px',
  color: 'var(--text-muted)',
  fontSize: '10px',
  overflow: 'hidden',
};

const projectActionsStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: '4px',
};

const smallActionButtonStyle = {
  width: '24px',
  height: '24px',
  border: 'none',
  borderRadius: 'var(--radius-sm)',
  color: 'var(--text-muted)',
  background: 'rgba(0,0,0,0.16)',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  cursor: 'pointer',
  flexShrink: 0,
};

const inputHintStyle = {
  fontSize: '10px',
  color: 'var(--text-muted)',
  marginTop: '4px',
  paddingLeft: '2px',
};

const emptyLineStyle = {
  color: 'var(--text-muted)',
  fontSize: '11px',
  padding: '8px 4px',
};

const workspaceRowStyle = {
  width: '100%',
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  padding: '7px 8px',
  borderRadius: 'var(--radius-md)',
  border: '1px solid transparent',
  background: 'transparent',
  color: 'inherit',
  cursor: 'pointer',
  textAlign: 'left',
  outline: 'none',
  WebkitTapHighlightColor: 'transparent',
};

const activeWorkspaceRowStyle = {
  background: 'rgba(0,255,157,0.07)',
  borderColor: 'rgba(0,255,157,0.16)',
};

const workspaceNameStyle = (active) => ({
  color: active ? '#00FF9D' : 'var(--text-secondary)',
  fontSize: '12px',
  fontWeight: active ? 600 : 500,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});

const workspacePathStyle = {
  color: 'var(--text-muted)',
  fontSize: '9px',
  marginTop: '2px',
  fontFamily: '"Geist Mono", monospace',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
};

const conversationHeaderStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '6px 4px 8px',
  color: 'var(--text-secondary)',
  fontSize: '11px',
  fontWeight: 650,
};

const emptyStateStyle = {
  color: 'var(--text-muted)',
  fontSize: '12px',
  textAlign: 'center',
  padding: '26px 12px',
};

const conversationGroupStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: '3px',
  marginBottom: '10px',
};

const conversationGroupLabelStyle = {
  color: 'var(--text-muted)',
  fontSize: '10px',
  fontWeight: 600,
  padding: '3px 4px',
};

const conversationCardStyle = {
  width: '100%',
  display: 'flex',
  alignItems: 'flex-start',
  gap: '8px',
  padding: '6px 8px',
  border: '1px solid transparent',
  borderRadius: 'var(--radius-md)',
  background: 'transparent',
  color: 'inherit',
  cursor: 'pointer',
  textAlign: 'left',
  outline: 'none',
  WebkitTapHighlightColor: 'transparent',
  transition: 'background var(--transition-fast), border-color var(--transition-fast)',
};

const activeConversationCardStyle = {
  background: 'rgba(0,102,255,0.12)',
  borderColor: 'rgba(0,102,255,0.22)',
};

const conversationIconStyle = (active) => ({
  width: '24px',
  height: '24px',
  borderRadius: 'var(--radius-sm)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
  color: active ? 'var(--accent-primary)' : 'var(--text-muted)',
  background: active ? 'rgba(0,102,255,0.12)' : 'rgba(255,255,255,0.035)',
});

const conversationTitleStyle = (active) => ({
  color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
  fontSize: '12px',
  fontWeight: active ? 600 : 500,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});

const conversationPreviewStyle = {
  color: 'var(--text-muted)',
  fontSize: '10px',
  lineHeight: 1.3,
  marginTop: '2px',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
};

const conversationMetaStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '8px',
  marginTop: '3px',
  color: 'var(--text-muted)',
  fontSize: '9px',
};
