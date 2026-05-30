import { useState, useCallback, useEffect, useRef } from 'react';
import {
  Folder,
  FolderOpen,
  FileCode,
  FileText,
  FileJson,
  FileImage,
  File,
  ChevronRight,
  ChevronDown,
  Loader,
  Plus,
  FolderPlus,
  RefreshCw,
  Trash2,
  Edit3,
} from 'lucide-react';
import { usePreviewStore } from '../../stores/previewStore';
import { useWorkspaceStore } from '../../stores/workspaceStore';

// ==================== 工具函数 ====================
function getFileIcon(name) {
  const ext = name.split('.').pop()?.toLowerCase();
  switch (ext) {
    case 'js': case 'jsx': return <FileCode size={14} color="#0066FF" />;
    case 'ts': case 'tsx': return <FileCode size={14} color="#3388FF" />;
    case 'json': return <FileJson size={14} color="#FFB800" />;
    case 'md': return <FileText size={14} color="#00FF9D" />;
    case 'txt': return <FileText size={14} color="var(--text-secondary)" />;
    case 'png': case 'jpg': case 'jpeg': case 'svg': case 'gif': case 'webp':
      return <FileImage size={14} color="#9944FF" />;
    case 'css': case 'scss': case 'less': return <FileCode size={14} color="#9944FF" />;
    case 'html': return <FileCode size={14} color="#FF6B6B" />;
    case 'py': return <FileCode size={14} color="#3572A5" />;
    case 'cjs': case 'mjs': return <FileCode size={14} color="#6B7280" />;
    default: return <File size={14} color="var(--text-muted)" />;
  }
}

function getFileLanguage(name) {
  const ext = name.split('.').pop()?.toLowerCase();
  const langMap = {
    js: 'javascript', jsx: 'jsx', ts: 'typescript', tsx: 'tsx',
    json: 'json', md: 'markdown', css: 'css', html: 'html',
    py: 'python', rb: 'ruby', go: 'go', rs: 'rust',
    yml: 'yaml', yaml: 'yaml', toml: 'toml',
    sh: 'bash', bash: 'bash', zsh: 'bash', cjs: 'javascript', mjs: 'javascript',
  };
  return langMap[ext] || '';
}

function isImageFile(name) {
  return ['png', 'jpg', 'jpeg', 'svg', 'gif', 'webp', 'ico'].includes(name.split('.').pop()?.toLowerCase());
}

// ==================== 右键菜单 ====================
function ContextMenu({ x, y, items, onClose }) {
  const ref = useRef(null);

  useEffect(() => {
    const handleClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) onClose();
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [onClose]);

  return (
    <div
      ref={ref}
      style={{
        position: 'fixed',
        left: x,
        top: y,
        zIndex: 5000,
        background: 'var(--bg-card)',
        backdropFilter: 'blur(20px)',
        border: '1px solid var(--border-default)',
        borderRadius: 'var(--radius-md)',
        boxShadow: '0 16px 48px rgba(0, 0, 0, 0.6)',
        padding: '4px',
        minWidth: '160px',
      }}
    >
      {items.map((item, i) =>
        item.divider ? (
          <div key={`d-${i}`} style={{ height: '1px', background: 'var(--border-subtle)', margin: '4px 0' }} />
        ) : (
          <button
            key={item.label}
            onClick={() => { item.onClick(); onClose(); }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              width: '100%',
              padding: '6px 10px',
              background: 'none',
              border: 'none',
              borderRadius: 'var(--radius-sm)',
              color: item.danger ? '#FF4444' : 'var(--text-secondary)',
              cursor: 'pointer',
              fontSize: '12px',
              fontFamily: 'inherit',
              transition: 'all var(--transition-fast)',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'var(--bg-hover)';
              if (!item.danger) e.currentTarget.style.color = 'var(--text-primary)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'none';
              e.currentTarget.style.color = item.danger ? '#FF4444' : 'var(--text-secondary)';
            }}
          >
            {item.icon && <item.icon size={13} />}
            {item.label}
          </button>
        )
      )}
    </div>
  );
}

// ==================== 内联重命名输入框 ====================
function InlineInput({ defaultValue, onConfirm, onCancel }) {
  const [value, setValue] = useState(defaultValue);
  const inputRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') onConfirm(value);
    if (e.key === 'Escape') onCancel();
  };

  return (
    <input
      ref={inputRef}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onKeyDown={handleKeyDown}
      onBlur={() => onConfirm(value)}
      style={{
        flex: 1,
        background: 'rgba(0, 102, 255, 0.1)',
        border: '1px solid rgba(0, 102, 255, 0.4)',
        borderRadius: '3px',
        color: 'var(--text-primary)',
        fontSize: '12px',
        fontFamily: 'inherit',
        padding: '1px 4px',
        outline: 'none',
        minWidth: 0,
      }}
    />
  );
}

// ==================== 树节点 ====================
function TreeNode({ name, type, children: nodeChildren, depth = 0, parentPath, onRefresh }) {
  const [expanded, setExpanded] = useState(depth < 1);
  const [loading, setLoading] = useState(false);
  const [children, setChildren] = useState(nodeChildren || []);
  const [contextMenu, setContextMenu] = useState(null);
  const [renaming, setRenaming] = useState(false);
  const [addingType, setAddingType] = useState(null); // 'file' | 'folder' | null
  const { setPreviewContent } = usePreviewStore();

  const isDir = type === 'directory';
  const nodePath = parentPath ? `${parentPath}/${name}` : name;

  const loadChildren = useCallback(async () => {
    if (!isDir) return;
    setLoading(true);
    try {
      const res = await fetch('/api/tools/ls', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ directory: nodePath }),
      });
      const data = await res.json();
      if (data.success) {
        setChildren(data.items.map((item) => ({
          name: item.name,
          type: item.type,
          children: [],
        })));
      }
    } catch {
      // 加载失败
    }
    setLoading(false);
  }, [isDir, nodePath]);

  // 展开目录时动态加载子项
  const handleToggle = useCallback(async () => {
    if (!isDir) {
      // 文件点击 → 预览
      setLoading(true);
      try {
        const res = await fetch(`/api/read-file?path=${encodeURIComponent(nodePath)}`);
        if (res.ok) {
          if (isImageFile(name)) {
            const data = await res.json();
            setPreviewContent(data.dataUrl, 'image', name, data.mimeType || '');
            setLoading(false);
            return;
          }
          const data = await res.text();
          const lang = getFileLanguage(name);
          setPreviewContent(data, lang === 'markdown' ? 'markdown' : 'code', name, lang);
        } else {
          setPreviewContent(`// 无法读取文件: ${res.status}`, 'code', name, 'text');
        }
      } catch (e) {
        setPreviewContent(`// 读取文件错误: ${e.message}`, 'code', name, 'text');
      }
      setLoading(false);
      return;
    }

    // 目录展开 → 动态加载
    if (!expanded && children.length === 0) {
      await loadChildren();
    }
    setExpanded((e) => !e);
  }, [isDir, expanded, children.length, name, nodePath, setPreviewContent, loadChildren]);

  // 右键菜单
  const handleContextMenu = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({ x: e.clientX, y: e.clientY });
  };

  // 创建文件
  const handleCreateFile = async (fileName) => {
    if (!fileName) { setAddingType(null); return; }
    const filePath = isDir ? `${nodePath}/${fileName}` : `${parentPath ? parentPath + '/' : ''}${fileName}`;
    try {
      await fetch('/api/tools/touch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ file_path: filePath }),
      });
      // 刷新子项
      if (isDir) {
        setChildren((prev) => [...prev, { name: fileName, type: 'file', children: [] }]);
      } else {
        onRefresh();
      }
    } catch { /* ignore */ }
    setAddingType(null);
  };

  // 创建文件夹
  const handleCreateFolder = async (folderName) => {
    if (!folderName) { setAddingType(null); return; }
    const folderPath = isDir ? `${nodePath}/${folderName}` : `${parentPath ? parentPath + '/' : ''}${folderName}`;
    try {
      await fetch('/api/tools/mkdir', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ directory_path: folderPath }),
      });
      if (isDir) {
        setChildren((prev) => [...prev, { name: folderName, type: 'directory', children: [] }]);
        setExpanded(true);
      } else {
        onRefresh();
      }
    } catch { /* ignore */ }
    setAddingType(null);
  };

  // 删除
  const handleDelete = async () => {
    if (!window.confirm(`确定要删除 "${name}" 吗？`)) return;
    try {
      await fetch('/api/tools/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target_path: nodePath }),
      });
      onRefresh();
    } catch { /* ignore */ }
  };

  // 重命名
  const handleRename = async (newName) => {
    if (!newName || newName === name) { setRenaming(false); return; }
    const newPath = parentPath ? `${parentPath}/${newName}` : newName;
    try {
      await fetch('/api/tools/rename', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ old_path: nodePath, new_path: newPath }),
      });
      onRefresh();
    } catch { /* ignore */ }
    setRenaming(false);
  };

  const menuItems = [
    isDir && { icon: Plus, label: '新建文件', onClick: () => setAddingType('file') },
    isDir && { icon: FolderPlus, label: '新建文件夹', onClick: () => setAddingType('folder') },
    isDir && { icon: RefreshCw, label: '刷新', onClick: async () => { await loadChildren(); setExpanded(true); } },
    { icon: Edit3, label: '重命名', onClick: () => setRenaming(true) },
    { divider: true },
    { icon: Trash2, label: '删除', onClick: handleDelete, danger: true },
  ].filter(Boolean);

  return (
    <div>
      <div
        onClick={handleToggle}
        onContextMenu={handleContextMenu}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '4px',
          padding: '3px 4px 3px 0',
          paddingLeft: `${depth * 16 + 4}px`,
          borderRadius: 'var(--radius-sm)',
          cursor: 'pointer',
          fontSize: '12px',
          color: 'var(--text-secondary)',
          transition: 'all var(--transition-fast)',
          userSelect: 'none',
          position: 'relative',
        }}
        onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-hover)')}
        onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
      >
        {isDir ? (
          expanded ? (
            <ChevronDown size={12} color="var(--text-muted)" style={{ flexShrink: 0 }} />
          ) : (
            <ChevronRight size={12} color="var(--text-muted)" style={{ flexShrink: 0 }} />
          )
        ) : (
          <span style={{ width: '12px', flexShrink: 0 }} />
        )}
        {isDir ? (
          expanded ? (
            <FolderOpen size={14} color="#0066FF" style={{ flexShrink: 0 }} />
          ) : (
            <Folder size={14} color="#8899AA" style={{ flexShrink: 0 }} />
          )
        ) : (
          getFileIcon(name)
        )}
        {renaming ? (
          <InlineInput
            defaultValue={name}
            onConfirm={handleRename}
            onCancel={() => setRenaming(false)}
          />
        ) : (
          <span
            style={{
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              color: type === 'directory' ? 'var(--text-secondary)' : 'var(--text-muted)',
            }}
          >
            {name}
          </span>
        )}
        {loading && <Loader size={10} color="var(--text-muted)" className="animate-rotate" />}
      </div>

      {/* 右键菜单 */}
      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          items={menuItems}
          onClose={() => setContextMenu(null)}
        />
      )}

      {/* 新建文件/文件夹内联输入 */}
      {addingType && isDir && expanded && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            paddingLeft: `${(depth + 1) * 16 + 4}px`,
            paddingRight: '4px',
            paddingY: '2px',
          }}
        >
          <span style={{ width: '12px', flexShrink: 0 }} />
          {addingType === 'file' ? getFileIcon('untitled.txt') : <Folder size={14} color="#8899AA" />}
          <InlineInput
            defaultValue={addingType === 'file' ? 'untitled.txt' : 'new-folder'}
            onConfirm={addingType === 'file' ? handleCreateFile : handleCreateFolder}
            onCancel={() => setAddingType(null)}
          />
        </div>
      )}

      {/* 子节点 */}
      {isDir && expanded && children.length > 0 && (
        <div>
          {children.map((child, i) => (
            <TreeNode
              key={child.name + i}
              name={child.name}
              type={child.type}
              children={child.children}
              depth={depth + 1}
              parentPath={nodePath}
              onRefresh={onRefresh}
            />
          ))}
        </div>
      )}

      {isDir && expanded && children.length === 0 && !loading && !addingType && (
        <div
          style={{
            paddingLeft: `${(depth + 1) * 16 + 12}px`,
            fontSize: '10px',
            color: 'var(--text-muted)',
            fontStyle: 'italic',
            padding: '4px 0',
          }}
        >
          空目录
        </div>
      )}
    </div>
  );
}

// ==================== 主组件 ====================
export default function FileTree() {
  const { activeWorkspacePath, workspaces } = useWorkspaceStore();
  const [tree, setTree] = useState([]);
  const [loading, setLoading] = useState(false);
  const [contextMenu, setContextMenu] = useState(null);
  const [addingType, setAddingType] = useState(null); // 'file' | 'folder' | null at root level

  // 加载文件树
  const loadTree = useCallback(async () => {
    if (!activeWorkspacePath) {
      setTree([]);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/tools/tree', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ directory: activeWorkspacePath }),
      });
      const data = await res.json();
      if (data.success) {
        setTree(data.tree || []);
      } else {
        setTree([]);
      }
    } catch {
      setTree([]);
    }
    setLoading(false);
  }, [activeWorkspacePath]);

  // 初始加载 + 工作空间切换时重新加载
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      loadTree();
      setAddingType(null);
    });
    return () => cancelAnimationFrame(frame);
  }, [loadTree]);

  // 右键菜单（根级别）
  const handleRootContextMenu = (e) => {
    if (!activeWorkspacePath) return;
    e.preventDefault();
    setContextMenu({ x: e.clientX, y: e.clientY });
  };

  // 根级创建文件
  const handleRootCreateFile = async (fileName) => {
    if (!fileName || !activeWorkspacePath) { setAddingType(null); return; }
    try {
      await fetch('/api/tools/touch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ file_path: `${activeWorkspacePath}/${fileName}` }),
      });
      loadTree();
    } catch { /* ignore */ }
    setAddingType(null);
  };

  // 根级创建文件夹
  const handleRootCreateFolder = async (folderName) => {
    if (!folderName || !activeWorkspacePath) { setAddingType(null); return; }
    try {
      await fetch('/api/tools/mkdir', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ directory_path: `${activeWorkspacePath}/${folderName}` }),
      });
      loadTree();
    } catch { /* ignore */ }
    setAddingType(null);
  };

  const rootMenuItems = [
    { icon: Plus, label: '新建文件', onClick: () => setAddingType('file') },
    { icon: FolderPlus, label: '新建文件夹', onClick: () => setAddingType('folder') },
    { divider: true },
    { icon: RefreshCw, label: '刷新文件树', onClick: loadTree },
  ];

  const wsName = workspaces.find((w) => w.path === activeWorkspacePath)?.name || '';

  return (
    <div
      style={{
        padding: '6px 0',
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
      }}
    >
      {/* 头部：工作空间名 + 操作按钮 */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '4px 10px 8px',
          borderBottom: '1px solid var(--border-subtle)',
          marginBottom: '4px',
          flexShrink: 0,
        }}
      >
        <div style={{
          fontSize: '11px',
          fontWeight: 600,
          color: 'var(--text-secondary)',
          textTransform: 'uppercase',
          letterSpacing: '0.5px',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          maxWidth: '60%',
        }}
          title={wsName || activeWorkspacePath}
        >
          {wsName || (activeWorkspacePath ? activeWorkspacePath.split(/[\\/]/).pop() : '项目文件')}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
          <button
            onClick={() => setAddingType('file')}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              padding: '3px',
              borderRadius: 'var(--radius-sm)',
              display: 'flex',
              transition: 'all var(--transition-fast)',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.color = '#00FF9D'; e.currentTarget.style.background = 'var(--bg-hover)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.background = 'none'; }}
            title="新建文件"
          >
            <Plus size={13} />
          </button>
          <button
            onClick={() => setAddingType('folder')}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              padding: '3px',
              borderRadius: 'var(--radius-sm)',
              display: 'flex',
              transition: 'all var(--transition-fast)',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.color = '#0066FF'; e.currentTarget.style.background = 'var(--bg-hover)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.background = 'none'; }}
            title="新建文件夹"
          >
            <FolderPlus size={13} />
          </button>
          <button
            onClick={loadTree}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              padding: '3px',
              borderRadius: 'var(--radius-sm)',
              display: 'flex',
              transition: 'all var(--transition-fast)',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--accent-primary)'; e.currentTarget.style.background = 'var(--bg-hover)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.background = 'none'; }}
            title="刷新"
          >
            <RefreshCw size={13} />
          </button>
        </div>
      </div>

      {/* 文件树内容区 */}
      <div
        style={{ flex: 1, overflow: 'auto', padding: '0 4px' }}
        onContextMenu={handleRootContextMenu}
        className="file-tree-content"
      >
        {loading && tree.length === 0 ? (
          <div style={{ padding: '20px', textAlign: 'center' }}>
            <Loader size={16} color="var(--text-muted)" className="animate-rotate" />
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '8px' }}>加载中...</div>
          </div>
        ) : !activeWorkspacePath ? (
          <div style={{ padding: '20px', textAlign: 'center' }}>
            <Folder size={24} color="var(--text-muted)" style={{ margin: '0 auto 8px', display: 'block', opacity: 0.4 }} />
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              请在左侧选择工作空间
            </div>
          </div>
        ) : tree.length === 0 && !addingType ? (
          <div style={{ padding: '20px', textAlign: 'center' }}>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              空工作空间
            </div>
          </div>
        ) : (
          <>
            {tree.map((node, i) => (
              <TreeNode
                key={node.name + i}
                name={node.name}
                type={node.type}
                children={node.children}
                depth={0}
                parentPath={activeWorkspacePath}
                onRefresh={loadTree}
              />
            ))}
            {/* 根级新建 */}
            {addingType && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', padding: '3px 4px', paddingLeft: '4px' }}>
                <span style={{ width: '12px', flexShrink: 0 }} />
                {addingType === 'file' ? getFileIcon('untitled.txt') : <Folder size={14} color="#8899AA" />}
                <InlineInput
                  defaultValue={addingType === 'file' ? 'untitled.txt' : 'new-folder'}
                  onConfirm={addingType === 'file' ? handleRootCreateFile : handleRootCreateFolder}
                  onCancel={() => setAddingType(null)}
                />
              </div>
            )}
          </>
        )}
      </div>

      {/* 根级右键菜单 */}
      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          items={rootMenuItems}
          onClose={() => setContextMenu(null)}
        />
      )}
    </div>
  );
}
