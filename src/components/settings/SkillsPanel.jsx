import { useState, useMemo } from 'react';
import { useEffect, useRef } from 'react';
import {
  Search,
  Globe,
  Terminal,
  FileText,
  Code2,
  Plus,
  Trash2,
  X,
  Check,
  Zap,
  BookOpen,
  Cpu,
  Puzzle,
  ChevronDown,
  RefreshCw,
  FolderOpen,
  Edit3,
  MoreHorizontal,
  Eye,
  EyeOff,
} from 'lucide-react';
import { useSkillsStore } from '../../stores/skillsStore';
import ToggleSwitch from '../common/ToggleSwitch';
import NeonButton from '../common/NeonButton';
import TechBadge from '../common/TechBadge';
import SettingSection from './SettingSection';

// 图标颜色池
const iconColors = [
  '#0066FF', '#00FF9D', '#FFB800', '#9944FF', '#FF4444',
  '#33B5E5', '#AA66CC', '#99CC00', '#FF8800', '#2BBBAD',
  '#4285F4', '#EA4335', '#34A853', '#FBBC05', '#7B1FA2',
  '#0097A7', '#E91E63', '#CDDC39', '#00BCD4', '#8BC34A',
];

const iconMap = {
  Search, Globe, Terminal, FileText, Code2, Zap, BookOpen, Cpu, Puzzle,
};

// ==================== 技能图标卡片 ====================
function SkillIconCard({ skill, onToggle, onEdit, onDelete, onView }) {
  const [hovered, setHovered] = useState(false);
  const colorIdx = Math.abs(hashCode(skill.id)) % iconColors.length;
  const accentColor = iconColors[colorIdx];

  const nameLen = 8;
  const shortName = skill.name.length > nameLen ? skill.name.slice(0, nameLen) + '...' : skill.name;
  const firstChar = skill.name.charAt(0).toUpperCase();

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={() => onView?.(skill)}
      style={{
        padding: '14px 10px',
        borderRadius: 'var(--radius-md)',
        background: skill.enabled
          ? `${accentColor}0A`
          : 'rgba(255,255,255,0.02)',
        border: `1px solid ${
          skill.enabled ? `${accentColor}33` : 'var(--border-subtle)'
        }`,
        cursor: 'pointer',
        transition: 'all 0.2s ease',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '8px',
        position: 'relative',
        minHeight: '120px',
      }}
    >
      {/* 操作按钮 (hover 显示) */}
      {hovered && (
        <div
          style={{
            position: 'absolute',
            top: '4px',
            right: '4px',
            display: 'flex',
            gap: '2px',
            zIndex: 10,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={() => onEdit(skill)}
            style={actionBtnStyle}
            onMouseEnter={(e) => { e.currentTarget.style.color = '#0066FF'; e.currentTarget.style.background = 'rgba(0,102,255,0.15)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.background = 'rgba(0,0,0,0.4)'; }}
            title="编辑"
          >
            <Edit3 size={11} />
          </button>
          <button
            onClick={() => onToggle(skill.id)}
            style={actionBtnStyle}
            onMouseEnter={(e) => { e.currentTarget.style.color = skill.enabled ? '#00FF9D' : '#FFB800'; e.currentTarget.style.background = skill.enabled ? 'rgba(0,255,157,0.15)' : 'rgba(255,184,0,0.15)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.background = 'rgba(0,0,0,0.4)'; }}
            title={skill.enabled ? '禁用' : '启用'}
          >
            {skill.enabled ? <EyeOff size={11} /> : <Eye size={11} />}
          </button>
          <button
            onClick={() => onDelete(skill.id)}
            style={actionBtnStyle}
            onMouseEnter={(e) => { e.currentTarget.style.color = '#FF4444'; e.currentTarget.style.background = 'rgba(255,68,68,0.15)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.background = 'rgba(0,0,0,0.4)'; }}
            title="删除"
          >
            <Trash2 size={11} />
          </button>
        </div>
      )}

      {/* 图标 */}
      <div
        style={{
          width: '42px',
          height: '42px',
          borderRadius: 'var(--radius-sm)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: `${accentColor}18`,
          border: `1px solid ${accentColor}3D`,
          fontSize: '18px',
          fontWeight: 700,
          color: accentColor,
          fontFamily: '"Geist Mono", monospace',
          opacity: skill.enabled ? 1 : 0.4,
          transition: 'all 0.2s ease',
        }}
      >
        {firstChar}
      </div>

      {/* 名称 */}
      <div
        style={{
          fontSize: '11px',
          fontWeight: 500,
          color: skill.enabled ? 'var(--text-primary)' : 'var(--text-muted)',
          textAlign: 'center',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          width: '100%',
        }}
        title={skill.name}
      >
        {shortName}
      </div>

      {/* 启用指示器 */}
      <div style={{
        width: '6px',
        height: '6px',
        borderRadius: '50%',
        background: skill.enabled ? accentColor : 'var(--text-muted)',
        boxShadow: skill.enabled ? `0 0 6px ${accentColor}4D` : 'none',
        opacity: skill.enabled ? 1 : 0.3,
      }} />
    </div>
  );
}

// ==================== 详情弹窗 ====================
function SkillDetailModal({ skill, onClose, onToggle }) {
  const { workbuddySkills } = useSkillsStore();
  // 从 store 中获取最新的 skill 数据，解决状态不更新的 bug
  const currentSkill = useMemo(() => {
    return workbuddySkills.find(s => s.id === skill.id) || skill;
  }, [workbuddySkills, skill.id]);

  const colorIdx = Math.abs(hashCode(currentSkill.id)) % iconColors.length;
  const accentColor = iconColors[colorIdx];

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 3000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0,0,0,0.7)',
        backdropFilter: 'blur(8px)',
      }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        className="glass-card"
        style={{
          width: '500px',
          maxHeight: '80vh',
          overflow: 'auto',
          padding: '24px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              width: '36px', height: '36px', borderRadius: 'var(--radius-sm)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: `${accentColor}18`, border: `1px solid ${accentColor}3D`,
              fontSize: '16px', fontWeight: 700, color: accentColor,
            }}>
              {currentSkill.name.charAt(0).toUpperCase()}
            </div>
            <div>
              <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>{currentSkill.name}</div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                {currentSkill.projectName || currentSkill.sourceLabel || (currentSkill.version ? `v${currentSkill.version}` : '外部技能')}
              </div>
            </div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
            <X size={18} />
          </button>
        </div>

        {currentSkill.description && (
          <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '16px', lineHeight: '1.5' }}>
            {currentSkill.description}
          </p>
        )}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '14px' }}>
          {currentSkill.category && <TechBadge variant="blue" size="xs">{currentSkill.category}</TechBadge>}
          {currentSkill.childCount > 0 && <TechBadge variant="green" size="xs">{currentSkill.childCount} 个子技能</TechBadge>}
          {currentSkill.defaultEnabled ? (
            <TechBadge variant="green" size="xs">默认启用</TechBadge>
          ) : (
            <TechBadge variant="yellow" size="xs">按需临时启用</TechBadge>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
          <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>启用</span>
          <ToggleSwitch checked={currentSkill.enabled} onChange={() => onToggle(currentSkill.id)} />
        </div>

        {currentSkill.functions?.length > 0 && (
          <div style={{ marginBottom: '14px' }}>
            <div style={{ fontSize: '11px', color: 'var(--text-primary)', fontWeight: 600, marginBottom: '6px' }}>
              具体功能
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {currentSkill.functions.slice(0, 24).map((item) => (
                <span
                  key={item}
                  style={{
                    fontSize: '10px',
                    color: 'var(--text-secondary)',
                    border: '1px solid var(--border-subtle)',
                    background: 'rgba(255,255,255,0.035)',
                    borderRadius: 'var(--radius-sm)',
                    padding: '3px 6px',
                  }}
                >
                  {item}
                </span>
              ))}
            </div>
          </div>
        )}

        {currentSkill.children?.length > 0 && (
          <div style={{ marginBottom: '14px' }}>
            <div style={{ fontSize: '11px', color: 'var(--text-primary)', fontWeight: 600, marginBottom: '6px' }}>
              包含的技能
            </div>
            <div
              className="settings-content"
              style={{
                maxHeight: '180px',
                overflow: 'auto',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                background: 'rgba(0,0,0,0.18)',
              }}
            >
              {currentSkill.children.slice(0, 80).map((child) => (
                <div
                  key={child.id}
                  style={{
                    padding: '8px 10px',
                    borderBottom: '1px solid var(--border-subtle)',
                  }}
                >
                  <div style={{ fontSize: '11px', color: 'var(--text-primary)', fontWeight: 600 }}>
                    {child.name}
                  </div>
                  <div style={{ fontSize: '10px', color: 'var(--text-muted)', lineHeight: 1.4, marginTop: '2px' }}>
                    {child.description || child.sourceRelativePath}
                  </div>
                </div>
              ))}
              {currentSkill.children.length > 80 && (
                <div style={{ padding: '8px 10px', fontSize: '10px', color: 'var(--text-muted)' }}>
                  还有 {currentSkill.children.length - 80} 个技能，可通过搜索或模型按需读取。
                </div>
              )}
            </div>
          </div>
        )}

        <div style={{ fontSize: '10px', color: 'var(--text-muted)', fontFamily: '"Geist Mono", monospace' }}>
          路径: {currentSkill.path}
        </div>
        {currentSkill.sourceRelativePath && (
          <div style={{ marginTop: '6px', fontSize: '10px', color: 'var(--text-muted)', fontFamily: '"Geist Mono", monospace' }}>
            技能文件: {currentSkill.sourceRelativePath}
          </div>
        )}

        <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'flex-end' }}>
          <NeonButton variant="primary" onClick={onClose}>关闭</NeonButton>
        </div>
      </div>
    </div>
  );
}

// ==================== 内联编辑弹窗 ====================
function EditSkillModal({ skill, onSave, onCancel }) {
  const [name, setName] = useState(skill.name);
  const [desc, setDesc] = useState(skill.description || '');

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 3000,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(8px)',
      }}
      onClick={(e) => { if (e.target === e.currentTarget) onCancel(); }}
    >
      <div className="glass-card" style={{ width: '420px', padding: '24px' }}>
        <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '16px' }}>
          编辑技能
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px' }}>名称</div>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              style={editInputStyle}
              autoFocus
            />
          </div>
          <div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px' }}>描述</div>
            <input
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              style={editInputStyle}
            />
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '16px' }}>
          <NeonButton variant="secondary" onClick={onCancel}>取消</NeonButton>
          <NeonButton variant="primary" onClick={() => onSave(skill.id, name, desc)}>保存</NeonButton>
        </div>
      </div>
    </div>
  );
}

const editInputStyle = {
  width: '100%', padding: '8px 12px',
  background: 'rgba(255,255,255,0.04)', border: '1px solid var(--border-subtle)',
  borderRadius: 'var(--radius-sm)', color: 'var(--text-primary)',
  fontSize: '12px', outline: 'none', fontFamily: 'inherit',
  boxSizing: 'border-box',
};

// ==================== 自定义技能表单 ====================
function CustomSkillForm({ onSave, onCancel }) {
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [toolName, setToolName] = useState('');
  const [toolDesc, setToolDesc] = useState('');
  const [instructions, setInstructions] = useState('');
  const [toolParams, setToolParams] = useState('{}');

  const handleSave = () => {
    if (!name.trim() || !toolName.trim()) return;
    let paramsSchema;
    try { paramsSchema = JSON.parse(toolParams || '{}'); } catch { paramsSchema = {}; }
    onSave({
      name: name.trim(), description: desc.trim() || name.trim(),
      icon: 'Cpu', category: '自定义', version: '1.0.0',
      instructions: instructions.trim(),
      tools: [{ name: toolName.trim(), description: toolDesc.trim() || `${name.trim()} tool`,
        inputSchema: { type: 'object', properties: paramsSchema.properties || {}, required: paramsSchema.required || [] } }],
    });
  };

  return (
    <div style={{ padding: '16px', background: 'rgba(153,68,255,0.03)', border: '1px solid rgba(153,68,255,0.15)', borderRadius: 'var(--radius-md)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <div style={{ fontSize: '13px', fontWeight: 500, color: '#9944FF', display: 'flex', alignItems: 'center', gap: '6px' }}>
        <Plus size={14} /> 新增自定义技能
      </div>
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="技能名称" style={formInputStyle} />
      <input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="技能描述" style={formInputStyle} />
      <input value={toolName} onChange={(e) => setToolName(e.target.value)} placeholder="工具函数名" style={{ ...formInputStyle, fontFamily: '"Geist Mono", monospace' }} />
      <input value={toolDesc} onChange={(e) => setToolDesc(e.target.value)} placeholder="工具描述" style={formInputStyle} />
      <textarea value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="系统指令" style={{ ...formInputStyle, minHeight: '60px', resize: 'vertical' }} />
      <textarea value={toolParams} onChange={(e) => setToolParams(e.target.value)} placeholder='参数 Schema (JSON)' style={{ ...formInputStyle, minHeight: '60px', fontFamily: '"Geist Mono", monospace', resize: 'vertical' }} />
      <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
        <NeonButton variant="secondary" onClick={onCancel}>取消</NeonButton>
        <NeonButton variant="primary" icon={Check} onClick={handleSave}>添加</NeonButton>
      </div>
    </div>
  );
}

const formInputStyle = {
  padding: '8px 12px', background: 'rgba(255,255,255,0.04)',
  border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)',
  color: 'var(--text-primary)', fontSize: '12px', outline: 'none',
  fontFamily: 'inherit', transition: 'all var(--transition-fast)',
};

const actionBtnStyle = {
  background: 'rgba(0,0,0,0.4)', border: 'none',
  color: 'var(--text-muted)', cursor: 'pointer',
  padding: '3px', borderRadius: 'var(--radius-sm)',
  display: 'flex', transition: 'all 0.15s ease',
};

// 简单哈希
function hashCode(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i);
    hash |= 0;
  }
  return hash;
}

// ==================== 主面板 ====================
export default function SkillsPanel() {
  const {
    skills, customSkills, toggleSkill, addCustomSkill, removeCustomSkill, resetSkills,
    workbuddySkills, toggleWorkbuddySkill, scanWorkbuddySkills, workbuddyLoading,
    externalSkillsNeedRefresh,
  } = useSkillsStore();

  const [showAddForm, setShowAddForm] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [detailSkill, setDetailSkill] = useState(null);
  const [editSkill, setEditSkill] = useState(null);
  const autoRefreshAttempted = useRef(false);

  useEffect(() => {
    if (autoRefreshAttempted.current || workbuddyLoading) return;
    if (externalSkillsNeedRefresh || workbuddySkills.length === 0) {
      autoRefreshAttempted.current = true;
      scanWorkbuddySkills();
    }
  }, [externalSkillsNeedRefresh, scanWorkbuddySkills, workbuddyLoading, workbuddySkills.length]);

  const grouped = skills.reduce((acc, skill) => {
    const cat = skill.category || '其他';
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(skill);
    return acc;
  }, {});

  const handleAddCustom = (skillDef) => { addCustomSkill(skillDef); setShowAddForm(false); };

  // 搜索过滤
  const filtered = searchQuery.trim()
    ? workbuddySkills.filter((s) =>
        s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (s.description || '').toLowerCase().includes(searchQuery.toLowerCase())
      )
    : workbuddySkills;

  const displayCount = showAll ? filtered.length : 20;
  const displayed = filtered.slice(0, displayCount);
  const hasMore = filtered.length > 20 && !showAll;

  const enabledCount = skills.filter((s) => s.enabled).length;
  const wbEnabled = workbuddySkills.filter((s) => s.enabled).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* 概览 */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
        <div style={statCardStyle('rgba(0,255,157,0.05)', 'rgba(0,255,157,0.15)')}>
          <div style={{ fontSize: '20px', color: '#00FF9D', fontWeight: 600 }}>{enabledCount}/{skills.length}</div>
          <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>内置已启用</div>
        </div>
        <div style={statCardStyle('rgba(0,102,255,0.05)', 'rgba(0,102,255,0.15)')}>
          <div style={{ fontSize: '20px', color: '#0066FF', fontWeight: 600 }}>{wbEnabled}</div>
          <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>外部技能已启用</div>
        </div>
        <div style={statCardStyle('rgba(153,68,255,0.05)', 'rgba(153,68,255,0.15)')}>
          <div style={{ fontSize: '20px', color: '#9944FF', fontWeight: 600 }}>{customSkills.length}</div>
          <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>自定义</div>
        </div>
      </div>

      {/* ===== 外部技能库 ===== */}
      <div style={{ padding: '16px', background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-lg)' }}>
        {/* 头部 */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ width: '3px', height: '14px', background: '#FFB800', borderRadius: '2px' }} />
            <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>外部技能库</span>
            <TechBadge variant="green" size="xs">{filtered.length} 组</TechBadge>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <NeonButton
              variant="secondary" size="sm" icon={RefreshCw}
              onClick={scanWorkbuddySkills} disabled={workbuddyLoading}
            >
              刷新
            </NeonButton>
          </div>
        </div>

        {/* 搜索栏 */}
        <div style={{ position: 'relative', marginBottom: '14px' }}>
          <Search size={14} color="var(--text-muted)" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }} />
          <input
            type="text"
            placeholder="搜索技能..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              width: '100%', padding: '8px 12px 8px 32px',
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-md)',
              color: 'var(--text-primary)', fontSize: '12px',
              outline: 'none', fontFamily: 'inherit',
              boxSizing: 'border-box',
              transition: 'all var(--transition-fast)',
            }}
            onFocus={(e) => { e.target.style.borderColor = 'var(--accent-primary)'; e.target.style.boxShadow = '0 0 8px rgba(0,102,255,0.15)'; }}
            onBlur={(e) => { e.target.style.borderColor = 'var(--border-subtle)'; e.target.style.boxShadow = 'none'; }}
            onKeyDown={(e) => { if (e.key === 'Escape') setSearchQuery(''); }}
          />
        </div>

        {/* 无数据 */}
        {externalSkillsNeedRefresh && workbuddySkills.length === 0 && !workbuddyLoading && (
          <div style={{ marginBottom: '12px', padding: '10px 12px', background: 'rgba(255,184,0,0.08)', border: '1px solid rgba(255,184,0,0.18)', borderRadius: 'var(--radius-md)', fontSize: '11px', color: 'var(--text-secondary)' }}>
            检测到旧版未分组技能缓存，正在刷新为按项目/功能聚合的技能包。
          </div>
        )}

        {workbuddySkills.length === 0 && !workbuddyLoading && (
          <div style={{ textAlign: 'center', padding: '40px 20px' }}>
            <FolderOpen size={32} color="var(--text-muted)" style={{ margin: '0 auto 12px', display: 'block', opacity: 0.3 }} />
            <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '12px' }}>
              点击「刷新」后按项目/功能聚合技能；同一开源项目里的技能不会拆成大量卡片。
            </p>
          </div>
        )}

        {workbuddyLoading && (
          <div style={{ textAlign: 'center', padding: '40px 20px' }}>
            <RefreshCw size={20} color="var(--text-muted)" className="animate-rotate" style={{ margin: '0 auto 12px', display: 'block' }} />
            <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>正在扫描...</p>
          </div>
        )}

        {/* 图标网格 */}
        {displayed.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(100px, 1fr))', gap: '8px' }}>
            {displayed.map((ws) => (
              <div key={ws.id} style={{ position: 'relative' }}>
                <SkillIconCard
                  skill={ws}
                  onToggle={toggleWorkbuddySkill}
                  onEdit={(s) => setEditSkill(s)}
                  onDelete={(id) => {
                    if (window.confirm('确定要移除此技能？')) {
                      // Toggle off + remove from list behavior
                      toggleWorkbuddySkill(id);
                    }
                  }}
                  onView={(s) => setDetailSkill(s)}
                />
              </div>
            ))}

            {/* 更多按钮 */}
            {hasMore && (
              <div
                onClick={() => setShowAll(true)}
                style={{
                  padding: '14px 10px',
                  borderRadius: 'var(--radius-md)',
                  background: 'rgba(255,255,255,0.02)',
                  border: '1px dashed var(--border-subtle)',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  minHeight: '120px',
                  transition: 'all 0.2s ease',
                }}
                onMouseEnter={(e) => { e.currentTarget.style.borderColor = '#FFB800'; e.currentTarget.style.background = 'rgba(255,184,0,0.05)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border-subtle)'; e.currentTarget.style.background = 'rgba(255,255,255,0.02)'; }}
              >
                <MoreHorizontal size={24} color="#FFB800" />
                <div style={{ fontSize: '11px', color: '#FFB800', fontWeight: 500 }}>
                  更多
                </div>
                <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                  +{filtered.length - 20}
                </div>
              </div>
            )}

            {/* 收起 */}
            {showAll && filtered.length > 20 && (
              <div
                onClick={() => setShowAll(false)}
                style={{
                  padding: '14px 10px', borderRadius: 'var(--radius-md)',
                  background: 'rgba(255,255,255,0.02)', border: '1px dashed var(--border-subtle)',
                  cursor: 'pointer', display: 'flex', flexDirection: 'column',
                  alignItems: 'center', justifyContent: 'center', gap: '8px', minHeight: '120px',
                }}
              >
                <ChevronDown size={24} color="var(--text-muted)" style={{ transform: 'rotate(180deg)' }} />
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>收起</div>
              </div>
            )}
          </div>
        )}

        {/* 搜索无结果 */}
        {searchQuery && displayed.length === 0 && workbuddySkills.length > 0 && (
          <div style={{ textAlign: 'center', padding: '20px' }}>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>未找到匹配 "{searchQuery}" 的技能</p>
          </div>
        )}
      </div>

      {/* 详情弹窗 */}
      {detailSkill && (
        <SkillDetailModal
          skill={detailSkill}
          onClose={() => setDetailSkill(null)}
          onToggle={toggleWorkbuddySkill}
        />
      )}

      {/* 编辑弹窗 */}
      {editSkill && (
        <EditSkillModal
          skill={editSkill}
          onSave={() => {
            // 本地更新名称和描述（不持久化到文件系统，仅在当前会话有效）
            setEditSkill(null);
          }}
          onCancel={() => setEditSkill(null)}
        />
      )}

      {/* 内置技能 - 按类别分组 */}
      {Object.entries(grouped).map(([category, catSkills]) => (
        <SettingSection key={category} title={category} icon={Puzzle} iconColor="var(--accent-primary)">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '8px 0' }}>
            {catSkills.map((skill) => (
              <SkillCardOriginal key={skill.id} skill={skill} onToggle={toggleSkill} />
            ))}
          </div>
        </SettingSection>
      ))}

      {/* 自定义技能 */}
      {customSkills.length > 0 && (
        <SettingSection title="自定义技能" icon={Puzzle} iconColor="#9944FF">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '8px 0' }}>
            {customSkills.map((skill) => (
              <SkillCardOriginal key={skill.id} skill={skill} onToggle={toggleSkill} onRemove={removeCustomSkill} />
            ))}
          </div>
        </SettingSection>
      )}

      {/* 添加自定义技能 */}
      <div>
        {!showAddForm ? (
          <NeonButton variant="secondary" icon={Plus} onClick={() => setShowAddForm(true)}>添加自定义技能</NeonButton>
        ) : (
          <CustomSkillForm onSave={handleAddCustom} onCancel={() => setShowAddForm(false)} />
        )}
      </div>

      {/* 重置 */}
      <div>
        <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '12px' }}>将所有技能重置为默认状态（全部启用）</p>
        {!showResetConfirm ? (
          <NeonButton variant="danger" onClick={() => setShowResetConfirm(true)}>重置技能设置</NeonButton>
        ) : (
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <span style={{ fontSize: '12px', color: '#FF4444' }}>确认重置？</span>
            <NeonButton variant="danger" onClick={() => { resetSkills(); setShowResetConfirm(false); }}>确认重置</NeonButton>
            <NeonButton variant="secondary" onClick={() => setShowResetConfirm(false)}>取消</NeonButton>
          </div>
        )}
      </div>

      {/* 提示 */}
      <div style={{ padding: '12px', background: 'rgba(0,102,255,0.05)', border: '1px solid rgba(0,102,255,0.15)', borderRadius: 'var(--radius-md)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
          <BookOpen size={14} color="#0066FF" />
          <span style={{ fontSize: '12px', color: '#0066FF', fontWeight: 500 }}>提示</span>
        </div>
        <p style={{ fontSize: '11px', color: 'var(--text-muted)', lineHeight: '1.5', margin: 0 }}>
          启用技能后，AI 在对话中将自动获得对应的能力。您可以通过开关随时启用或禁用技能。
          卡片上的按钮可编辑名称、启用/禁用和删除技能。
        </p>
      </div>
    </div>
  );
}

// 保留原始卡片供内置技能使用
function SkillCardOriginal({ skill, onToggle }) {
  const colorIdx = Math.abs(hashCode(skill.id)) % iconColors.length;
  const accentColor = iconColors[colorIdx];
  const SkillIcon = iconMap[skill.icon] || Puzzle;

  return (
    <div style={{
      padding: '10px', background: skill.enabled ? `${accentColor}08` : 'rgba(255,255,255,0.02)',
      border: `1px solid ${skill.enabled ? `${accentColor}22` : 'var(--border-subtle)'}`,
      borderRadius: 'var(--radius-md)', opacity: skill.enabled ? 1 : 0.6,
      transition: 'all var(--transition-fast)',
    }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', flex: 1, minWidth: 0 }}>
          <div style={{ width: '28px', height: '28px', borderRadius: 'var(--radius-sm)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: skill.enabled ? `${accentColor}1A` : 'rgba(255,255,255,0.04)',
            border: `1px solid ${skill.enabled ? `${accentColor}33` : 'var(--border-subtle)'}`, flexShrink: 0 }}>
            {SkillIcon && <SkillIcon size={13} color={skill.enabled ? accentColor : 'var(--text-muted)'} />}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '2px' }}>
              <span style={{ fontSize: '12px', fontWeight: 500 }}>{skill.name}</span>
              {skill.builtin && <TechBadge variant="green" size="xs">内置</TechBadge>}
              {!skill.builtin && <TechBadge variant="purple" size="xs">自定义</TechBadge>}
            </div>
          </div>
        </div>
        <ToggleSwitch checked={skill.enabled} onChange={() => onToggle(skill.id)} />
      </div>
    </div>
  );
}

function statCardStyle(bg, border) {
  return {
    padding: '10px', background: bg, border: `1px solid ${border}`,
    borderRadius: 'var(--radius-md)', textAlign: 'center',
  };
}
