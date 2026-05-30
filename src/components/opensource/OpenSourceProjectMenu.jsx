import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  ExternalLink,
  FileText,
  FolderOpen,
  Layers,
  Search,
  X,
} from 'lucide-react';

const categoryLabels = {
  'internet-access': '联网访问',
  'computer-use': '电脑操作',
  'web-scraping': '网页抓取',
  'memory-knowledge': '记忆知识',
  'codebase-knowledge': '代码图谱',
  'automation-devops': '自动化运维',
  'agent-skills': 'Agent 技能',
  academic: '学术研究',
  'pkm-docs': '知识文档',
  'agent-workflow': '工作流',
  'autonomous-coding': '自治开发',
  'document-generation': '文档生成',
  'frontend-ui': '前端 UI',
};

const categoryColors = {
  'internet-access': '#66A3FF',
  'computer-use': '#00FF9D',
  'web-scraping': '#FFB800',
  'memory-knowledge': '#B47CFF',
  'codebase-knowledge': '#00C2FF',
  'automation-devops': '#FF7A7A',
  'agent-skills': '#7CFFCB',
  academic: '#E0B3FF',
  'pkm-docs': '#A8D8FF',
  'agent-workflow': '#C9FF7A',
  'autonomous-coding': '#FF9F66',
  'document-generation': '#FFD166',
  'frontend-ui': '#9AA8FF',
};

export default function OpenSourceProjectMenu({ onClose }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [projects, setProjects] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selectedProject, setSelectedProject] = useState(null);
  const [readme, setReadme] = useState('');
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (query.trim()) params.set('query', query.trim());
        if (category) params.set('category', category);
        const response = await fetch(`/api/open-source-projects?${params.toString()}`, {
          signal: controller.signal,
        });
        const result = await response.json();
        if (!result.success) throw new Error(result.error || '读取项目失败');
        setProjects(result.projects || []);
        setCategories(result.categories || []);
        setStatus('');
      } catch (err) {
        if (err.name !== 'AbortError') setStatus(`读取失败：${err.message}`);
      } finally {
        setLoading(false);
      }
    };

    const timer = window.setTimeout(load, 120);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, category]);

  const groupedProjects = useMemo(() => {
    const groups = {};
    projects.forEach((project) => {
      const key = project.category || 'other';
      groups[key] = groups[key] || [];
      groups[key].push(project);
    });
    return groups;
  }, [projects]);

  const describeProject = async (project) => {
    setSelectedProject(project);
    setReadme('');
    setStatus(`正在读取 ${project.name}...`);
    try {
      const response = await fetch(`/api/open-source-projects/${project.id}`);
      const result = await response.json();
      if (!result.success) throw new Error(result.error || '读取说明失败');
      setSelectedProject(result.project);
      setReadme(result.readme || '');
      setStatus('');
    } catch (err) {
      setStatus(`读取失败：${err.message}`);
    }
  };

  const openProject = async (project) => {
    setStatus(`正在打开 ${project.name}...`);
    try {
      const response = await fetch('/api/open-source-projects/open', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ project_id: project.id }),
      });
      const result = await response.json();
      if (!result.success) throw new Error(result.error || '打开失败');
      setStatus(`已打开 ${project.name}`);
    } catch (err) {
      setStatus(`打开失败：${err.message}`);
    }
  };

  return (
    <div
      style={{
        position: 'absolute',
        bottom: '100%',
        left: 0,
        marginBottom: '7px',
        width: 'min(460px, calc(100vw - 28px))',
        maxHeight: '560px',
        background: 'rgba(12, 16, 28, 0.98)',
        backdropFilter: 'blur(22px)',
        border: '1px solid var(--border-default)',
        borderRadius: '14px',
        boxShadow: '0 18px 56px rgba(0, 0, 0, 0.55)',
        zIndex: 1000,
        overflow: 'hidden',
      }}
    >
      <div style={{ padding: '12px', borderBottom: '1px solid var(--border-subtle)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
          <BookOpen size={15} color="#66A3FF" />
          <span style={{ color: 'var(--text-primary)', fontWeight: 700, fontSize: '13px' }}>开源能力库</span>
          <span style={{ color: 'var(--text-muted)', fontSize: '10px' }}>{projects.length} 项</span>
          <button
            onClick={onClose}
            title="关闭"
            style={{
              marginLeft: 'auto',
              width: '26px',
              height: '26px',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border-subtle)',
              background: 'rgba(255,255,255,0.04)',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={13} />
          </button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 136px', gap: '8px' }}>
          <div style={{ position: 'relative' }}>
            <Search size={12} color="var(--text-muted)" style={{ position: 'absolute', left: '10px', top: '9px' }} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索 Agent、爬虫、PPT、知识图谱..."
              style={inputStyle}
            />
          </div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            style={{
              ...inputStyle,
              paddingLeft: '9px',
              appearance: 'none',
            }}
          >
            <option value="">全部类型</option>
            {categories.map((item) => (
              <option key={item} value={item}>
                {categoryLabels[item] || item}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="settings-content" style={{ maxHeight: selectedProject ? '238px' : '398px', overflow: 'auto', padding: '8px' }}>
        {loading && projects.length === 0 ? (
          <EmptyState text="正在读取开源项目..." />
        ) : projects.length === 0 ? (
          <EmptyState text="没有匹配的项目" />
        ) : (
          Object.entries(groupedProjects).map(([group, items]) => (
            <div key={group}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 7px 5px',
                  color: 'var(--text-muted)',
                  fontSize: '10px',
                  fontWeight: 700,
                }}
              >
                <Layers size={11} />
                {categoryLabels[group] || group}
              </div>
              {items.map((project) => (
                <ProjectRow
                  key={project.id}
                  project={project}
                  active={selectedProject?.id === project.id}
                  onDescribe={() => describeProject(project)}
                  onOpen={() => openProject(project)}
                />
              ))}
            </div>
          ))
        )}
      </div>

      {selectedProject && (
        <div style={{ borderTop: '1px solid var(--border-subtle)', padding: '10px 12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
            <FileText size={13} color={categoryColors[selectedProject.category] || '#66A3FF'} />
            <span style={{ color: 'var(--text-primary)', fontSize: '12px', fontWeight: 700 }}>
              {selectedProject.name}
            </span>
            <span style={{ color: 'var(--text-muted)', fontSize: '10px' }}>
              {selectedProject.type}
            </span>
          </div>
          <div style={{ color: 'var(--text-secondary)', fontSize: '11px', lineHeight: 1.55, marginBottom: '8px' }}>
            {selectedProject.summary}
          </div>
          <div
            className="settings-content"
            style={{
              maxHeight: '108px',
              overflow: 'auto',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border-subtle)',
              background: 'rgba(0,0,0,0.2)',
              color: 'var(--text-muted)',
              fontSize: '10px',
              lineHeight: 1.5,
              padding: '8px',
              whiteSpace: 'pre-wrap',
            }}
          >
            {readme ? readme.slice(0, 2600) : selectedProject.notes || '暂无说明'}
          </div>
        </div>
      )}

      <div style={{ padding: '9px 12px', borderTop: '1px solid var(--border-subtle)' }}>
        {status && (
          <div style={{ color: status.includes('失败') ? '#FFB800' : '#00FF9D', fontSize: '10px' }}>
            {status}
          </div>
        )}
        {!status && (
          <div style={{ color: 'var(--text-muted)', fontSize: '10px' }}>
            模型也可调用 `opensource_project` 工具搜索、读取或打开这些项目。
          </div>
        )}
      </div>
    </div>
  );
}

function ProjectRow({ project, active, onDescribe, onOpen }) {
  const color = categoryColors[project.category] || '#66A3FF';
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '9px',
        padding: '8px 9px',
        borderRadius: 'var(--radius-md)',
        border: `1px solid ${active ? `${color}44` : 'transparent'}`,
        background: active ? `${color}12` : 'transparent',
      }}
    >
      <div
        style={{
          width: '28px',
          height: '28px',
          borderRadius: '8px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color,
          background: `${color}18`,
          border: `1px solid ${color}30`,
          flexShrink: 0,
        }}
      >
        <BookOpen size={14} />
      </div>
      <button
        onClick={onDescribe}
        style={{
          flex: 1,
          minWidth: 0,
          border: 'none',
          background: 'transparent',
          color: 'var(--text-primary)',
          textAlign: 'left',
          cursor: 'pointer',
          fontFamily: 'inherit',
          padding: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
          <span style={{ fontSize: '12px', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {project.name}
          </span>
          <span style={{ color, fontSize: '9px', flexShrink: 0 }}>
            {categoryLabels[project.category] || project.category}
          </span>
        </div>
        <div
          style={{
            color: 'var(--text-muted)',
            fontSize: '10px',
            lineHeight: 1.35,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            marginTop: '2px',
          }}
        >
          {project.summary}
        </div>
      </button>
      <button title="查看说明" onClick={onDescribe} style={iconButtonStyle}>
        <FileText size={12} />
      </button>
      <button title="打开项目目录" onClick={onOpen} style={iconButtonStyle}>
        <ExternalLink size={12} />
      </button>
    </div>
  );
}

function EmptyState({ text }) {
  return (
    <div
      style={{
        margin: '6px',
        padding: '22px 12px',
        borderRadius: 'var(--radius-md)',
        border: '1px dashed var(--border-subtle)',
        color: 'var(--text-muted)',
        fontSize: '11px',
        textAlign: 'center',
      }}
    >
      <FolderOpen size={18} style={{ marginBottom: '6px' }} />
      <div>{text}</div>
    </div>
  );
}

const inputStyle = {
  width: '100%',
  padding: '8px 10px 8px 30px',
  borderRadius: 'var(--radius-md)',
  border: '1px solid var(--border-subtle)',
  background: 'rgba(0,0,0,0.22)',
  color: 'var(--text-primary)',
  fontSize: '12px',
  outline: 'none',
  fontFamily: 'inherit',
};

const iconButtonStyle = {
  width: '28px',
  height: '28px',
  borderRadius: 'var(--radius-sm)',
  border: '1px solid var(--border-subtle)',
  background: 'rgba(255,255,255,0.035)',
  color: 'var(--text-muted)',
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
};
