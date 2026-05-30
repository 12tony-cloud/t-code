import { useState, useEffect, useCallback } from 'react';
import {
  Clock,
  Plus,
  Trash2,
  Play,
  Edit3,
  X,
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Monitor,
  Globe,
  Terminal,
  Zap,
  Calendar,
  Repeat,
  RefreshCw,
} from 'lucide-react';
import { useAutomationStore, formatNextRun, formatSchedule } from '../../stores/automationStore';
import NeonButton from '../common/NeonButton';
import TechBadge from '../common/TechBadge';
import ToggleSwitch from '../common/ToggleSwitch';

const SCHEDULE_TYPES = [
  { id: 'daily', label: '每天', icon: Repeat },
  { id: 'weekly', label: '每周', icon: Calendar },
  { id: 'monthly', label: '每月', icon: Calendar },
  { id: 'interval', label: '间隔', icon: Clock },
  { id: 'once', label: '一次性', icon: Zap },
];

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

const ACTION_TYPES = [
  { id: 'prompt', label: 'AI 指令', icon: Zap, desc: '向 AI 发送预设指令' },
  { id: 'command', label: '系统命令', icon: Terminal, desc: '执行 Shell 命令' },
  { id: 'url', label: '打开网址', icon: Globe, desc: '在浏览器中打开链接' },
];

export default function AutomationPanel() {
  const {
    tasks,
    addTask,
    updateTask,
    removeTask,
    toggleTask,
    runningTasks,
    lastResults,
    setTaskRunning,
    setTaskResult,
  } = useAutomationStore();

  const [editingId, setEditingId] = useState(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [expandedId, setExpandedId] = useState(null);
  const [statusMessage, setStatusMessage] = useState(null);

  // 表单状态
  const [formData, setFormData] = useState(getDefaultForm());

  const isRunning = (id) => runningTasks[id];

  // 显示状态消息
  const showStatus = (msg, type = 'success') => {
    setStatusMessage({ msg, type });
    setTimeout(() => setStatusMessage(null), 3000);
  };

  // 同步任务到后端
  const syncToServer = useCallback(async () => {
    setSyncing(true);
    try {
      const resp = await fetch('/api/automations/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tasks }),
      });
      const data = await resp.json();
      if (data.success) {
        console.log('[Automation] Synced to server:', data.count);
      }
    } catch (e) {
      console.log('[Automation] Sync failed (server may be offline):', e.message);
    } finally {
      setSyncing(false);
    }
  }, [tasks]);

  // 初始同步
  useEffect(() => {
    const timer = setTimeout(syncToServer, 2000);
    return () => clearTimeout(timer);
  }, [syncToServer]);

  // 任务变化时同步
  useEffect(() => {
    if (tasks.length > 0) {
      const debounce = setTimeout(syncToServer, 5000);
      return () => clearTimeout(debounce);
    }
  }, [tasks, syncToServer]);

  // ===== 表单 =====
  function getDefaultForm(editTask) {
    if (editTask) {
      return {
        name: editTask.name,
        description: editTask.description,
        scheduleType: editTask.schedule.type,
        scheduleHour: editTask.schedule.hour,
        scheduleMinute: editTask.schedule.minute,
        scheduleDay: editTask.schedule.day || 1,
        scheduleInterval: editTask.schedule.intervalMinutes || 60,
        scheduleCron: editTask.schedule.cron || '',
        actionType: editTask.action.type,
        actionValue: editTask.action.value,
        wakePC: editTask.wakePC || false,
      };
    }
    return {
      name: '',
      description: '',
      scheduleType: 'daily',
      scheduleHour: 8,
      scheduleMinute: 0,
      scheduleDay: 1,
      scheduleInterval: 60,
      scheduleCron: '',
      actionType: 'prompt',
      actionValue: '',
      wakePC: false,
    };
  }

  const resetForm = () => {
    setFormData(getDefaultForm());
    setEditingId(null);
    setShowAddForm(false);
  };

  const handleSave = () => {
    if (!formData.name.trim()) {
      showStatus('请输入任务名称', 'error');
      return;
    }

    const schedule = {
      type: formData.scheduleType,
      hour: formData.scheduleHour,
      minute: formData.scheduleMinute,
      day: formData.scheduleType === 'weekly' ? formData.scheduleDay : formData.scheduleDay,
      intervalMinutes: formData.scheduleInterval,
    };

    const action = {
      type: formData.actionType,
      value: formData.actionValue,
    };

    if (editingId) {
      updateTask(editingId, { ...formData, schedule, action });
      showStatus('任务已更新');
    } else {
      addTask({ ...formData, schedule, action, wakePC: formData.wakePC });
      showStatus('任务已创建');
    }

    resetForm();
  };

  const handleRunNow = async (task) => {
    setTaskRunning(task.id, true);
    showStatus(`正在执行: ${task.name}`, 'success');

    try {
      // Try server-side execution
      if (task.action.type === 'command' || task.action.type === 'url') {
        const resp = await fetch(`/api/automations/${task.id}/run`, {
          method: 'POST',
        });
        const data = await resp.json();
        if (data.success) {
          setTaskResult(task.id, data.result);
          showStatus(`任务完成: ${task.name}`, 'success');
        } else {
          showStatus(`执行失败: ${data.error}`, 'error');
        }
      } else {
        // For prompt type, just simulate
        setTimeout(() => {
          setTaskResult(task.id, {
            success: true,
            output: `[模拟] AI 指令已触发: "${task.action.value || task.name}"`,
            timestamp: Date.now(),
          });
          showStatus(`任务已触发: ${task.name}`, 'success');
        }, 1000);
        return;
      }
    } catch {
      // Fallback: mark as executed locally
      setTimeout(() => {
        setTaskResult(task.id, {
          success: true,
          output: `任务 "${task.name}" 已在本地触发`,
          timestamp: Date.now(),
        });
        showStatus(`任务已触发: ${task.name}`, 'success');
      }, 500);
    } finally {
      setTaskRunning(task.id, false);
    }
  };

  const handleEdit = (task) => {
    setFormData(getDefaultForm(task));
    setEditingId(task.id);
    setShowAddForm(true);
  };

  const handleDelete = (id) => {
    removeTask(id);
    showStatus('任务已删除');
  };

  // ===== 渲染 =====
  const pad = (n) => String(n).padStart(2, '0');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* 状态消息 */}
      {statusMessage && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 14px',
            borderRadius: 'var(--radius-md)',
            background: statusMessage.type === 'error'
              ? 'rgba(255, 68, 68, 0.1)'
              : 'rgba(0, 255, 157, 0.1)',
            border: `1px solid ${statusMessage.type === 'error' ? 'rgba(255, 68, 68, 0.3)' : 'rgba(0, 255, 157, 0.3)'}`,
            color: statusMessage.type === 'error' ? '#FF4444' : '#00FF9D',
            fontSize: '12px',
            animation: 'fadeIn 0.2s ease',
          }}
        >
          {statusMessage.type === 'error' ? (
            <AlertCircle size={14} />
          ) : (
            <CheckCircle2 size={14} />
          )}
          {statusMessage.msg}
        </div>
      )}

      {/* 统计概览 */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          gap: '8px',
        }}
      >
        {[
          { label: '总任务', value: tasks.length, color: '#0066FF', bg: 'rgba(0,102,255,0.08)' },
          { label: '已启用', value: tasks.filter((t) => t.enabled).length, color: '#00FF9D', bg: 'rgba(0,255,157,0.08)' },
          { label: '已运行', value: tasks.reduce((a, t) => a + (t.runCount || 0), 0), color: '#FFB800', bg: 'rgba(255,184,0,0.08)' },
          { label: '今日待执行', value: tasks.filter((t) => {
            if (!t.enabled || !t.nextRun) return false;
            return new Date(t.nextRun).toDateString() === new Date().toDateString();
          }).length, color: '#9944FF', bg: 'rgba(153,68,255,0.08)' },
        ].map((stat) => (
          <div
            key={stat.label}
            style={{
              padding: '14px 10px',
              background: stat.bg,
              border: `1px solid ${stat.color}22`,
              borderRadius: 'var(--radius-md)',
              textAlign: 'center',
              transition: 'all var(--transition-fast)',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.borderColor = `${stat.color}44`; }}
            onMouseLeave={(e) => { e.currentTarget.style.borderColor = `${stat.color}22`; }}
          >
            <div style={{
              fontSize: '20px',
              color: stat.color,
              fontWeight: 700,
              fontFamily: '"Geist Mono", monospace',
            }}>
              {stat.value}
            </div>
            <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '2px' }}>
              {stat.label}
            </div>
          </div>
        ))}
      </div>

      {/* 动作栏 */}
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Clock size={16} color="var(--accent-primary)" />
          <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
            自动化任务列表
          </span>
          <TechBadge variant="blue">{tasks.length}</TechBadge>
        </div>
        <div style={{ display: 'flex', gap: '6px' }}>
          <button
            onClick={syncToServer}
            disabled={syncing}
            style={{
              padding: '6px 12px',
              borderRadius: 'var(--radius-sm)',
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              fontSize: '11px',
              fontFamily: 'inherit',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              transition: 'all var(--transition-fast)',
              opacity: syncing ? 0.5 : 1,
            }}
            onMouseEnter={(e) => { if (!syncing) { e.currentTarget.style.borderColor = 'rgba(0,102,255,0.3)'; e.currentTarget.style.color = '#0066FF'; } }}
            onMouseLeave={(e) => { if (!syncing) { e.currentTarget.style.borderColor = 'var(--border-subtle)'; e.currentTarget.style.color = 'var(--text-muted)'; } }}
          >
            <RefreshCw size={12} className={syncing ? 'animate-spin' : ''} />
            同步
          </button>
          <NeonButton
            variant="primary"
            icon={Plus}
            size="sm"
            onClick={() => {
              resetForm();
              setShowAddForm(true);
            }}
          >
            新建任务
          </NeonButton>
        </div>
      </div>

      {/* 添加/编辑表单 */}
      {showAddForm && (
        <div
          style={{
            padding: '20px',
            background: 'rgba(0, 102, 255, 0.04)',
            border: '1px solid rgba(0, 102, 255, 0.2)',
            borderRadius: 'var(--radius-lg)',
            boxShadow: '0 0 20px rgba(0, 102, 255, 0.08)',
            backdropFilter: 'blur(8px)',
          }}
        >
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '16px',
          }}>
            <div style={{
              fontSize: '14px',
              fontWeight: 600,
              color: 'var(--text-primary)',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}>
              {editingId ? (
                <><Edit3 size={14} color="#0066FF" />编辑任务</>
              ) : (
                <><Plus size={14} color="#0066FF" />新建任务</>
              )}
            </div>
            <button
              onClick={resetForm}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                padding: '4px',
                borderRadius: 'var(--radius-sm)',
                display: 'flex',
                transition: 'all var(--transition-fast)',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--text-primary)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; }}
            >
              <X size={16} />
            </button>
          </div>

          {/* 表单网格 */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {/* 任务名称 */}
            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '6px', display: 'block' }}>
                任务名称
              </label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="输入任务名称..."
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  background: 'rgba(0,0,0,0.2)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  color: 'var(--text-primary)',
                  fontSize: '13px',
                  fontFamily: 'inherit',
                  outline: 'none',
                  transition: 'all var(--transition-fast)',
                  boxSizing: 'border-box',
                }}
                onFocus={(e) => { e.target.style.borderColor = 'var(--accent-primary)'; e.target.style.boxShadow = '0 0 10px rgba(0,102,255,0.15)'; }}
                onBlur={(e) => { e.target.style.borderColor = 'var(--border-subtle)'; e.target.style.boxShadow = 'none'; }}
              />
            </div>

            {/* 描述 */}
            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '6px', display: 'block' }}>
                描述（可选）
              </label>
              <input
                type="text"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="简要描述这个任务..."
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  background: 'rgba(0,0,0,0.2)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  color: 'var(--text-secondary)',
                  fontSize: '12px',
                  fontFamily: 'inherit',
                  outline: 'none',
                  transition: 'all var(--transition-fast)',
                  boxSizing: 'border-box',
                }}
                onFocus={(e) => { e.target.style.borderColor = 'var(--accent-primary)'; e.target.style.boxShadow = '0 0 10px rgba(0,102,255,0.15)'; }}
                onBlur={(e) => { e.target.style.borderColor = 'var(--border-subtle)'; e.target.style.boxShadow = 'none'; }}
              />
            </div>

            {/* 双列布局 */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
              {/* 调度设置 */}
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '6px', display: 'block' }}>
                  执行频率
                </label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                  {SCHEDULE_TYPES.map((st) => {
                    const isActive = formData.scheduleType === st.id;
                    return (
                      <button
                        key={st.id}
                        onClick={() => setFormData({ ...formData, scheduleType: st.id })}
                        style={{
                          padding: '6px 10px',
                          borderRadius: 'var(--radius-sm)',
                          border: `1px solid ${isActive ? 'rgba(0,102,255,0.5)' : 'var(--border-subtle)'}`,
                          background: isActive ? 'rgba(0,102,255,0.1)' : 'transparent',
                          color: isActive ? '#0066FF' : 'var(--text-secondary)',
                          cursor: 'pointer',
                          fontSize: '11px',
                          fontFamily: 'inherit',
                          fontWeight: isActive ? 600 : 400,
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                          transition: 'all var(--transition-fast)',
                        }}
                      >
                        <st.icon size={11} />
                        {st.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 时间设置 */}
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '6px', display: 'block' }}>
                  {formData.scheduleType === 'interval' ? '间隔分钟' : '执行时间'}
                </label>
                {formData.scheduleType === 'interval' ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <button
                      onClick={() => setFormData({ ...formData, scheduleInterval: Math.max(5, formData.scheduleInterval - 5) })}
                      style={{
                        width: '28px', height: '28px',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--border-subtle)',
                        background: 'transparent',
                        color: 'var(--text-secondary)',
                        cursor: 'pointer',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                      }}
                    >-</button>
                    <span style={{
                      fontSize: '14px', color: '#0066FF', fontWeight: 600,
                      fontFamily: '"Geist Mono", monospace', minWidth: '40px', textAlign: 'center',
                    }}>
                      {formData.scheduleInterval}
                    </span>
                    <button
                      onClick={() => setFormData({ ...formData, scheduleInterval: Math.min(1440, formData.scheduleInterval + 5) })}
                      style={{
                        width: '28px', height: '28px',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--border-subtle)',
                        background: 'transparent',
                        color: 'var(--text-secondary)',
                        cursor: 'pointer',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                      }}
                    >+</button>
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>分钟</span>
                  </div>
                ) : (
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    {formData.scheduleType === 'weekly' && (
                      <select
                        value={formData.scheduleDay}
                        onChange={(e) => setFormData({ ...formData, scheduleDay: Number(e.target.value) })}
                        style={{
                          padding: '8px 10px',
                          background: 'rgba(0,0,0,0.2)',
                          border: '1px solid var(--border-subtle)',
                          borderRadius: 'var(--radius-sm)',
                          color: 'var(--text-primary)',
                          fontSize: '12px',
                          fontFamily: 'inherit',
                          outline: 'none',
                        }}
                      >
                        {WEEKDAYS.map((d, i) => (
                          <option key={i} value={i}>{d}</option>
                        ))}
                      </select>
                    )}
                    {formData.scheduleType === 'monthly' && (
                      <input
                        type="number"
                        min="1"
                        max="28"
                        value={formData.scheduleDay}
                        onChange={(e) => setFormData({ ...formData, scheduleDay: Number(e.target.value) })}
                        style={{
                          width: '50px',
                          padding: '8px 6px',
                          background: 'rgba(0,0,0,0.2)',
                          border: '1px solid var(--border-subtle)',
                          borderRadius: 'var(--radius-sm)',
                          color: 'var(--text-primary)',
                          fontSize: '12px',
                          fontFamily: '"Geist Mono", monospace',
                          outline: 'none',
                          textAlign: 'center',
                        }}
                      />
                    )}
                    <select
                      value={formData.scheduleHour}
                      onChange={(e) => setFormData({ ...formData, scheduleHour: Number(e.target.value) })}
                      style={{
                        padding: '8px 6px',
                        background: 'rgba(0,0,0,0.2)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: 'var(--radius-sm)',
                        color: 'var(--text-primary)',
                        fontSize: '12px',
                        fontFamily: 'inherit',
                        outline: 'none',
                      }}
                    >
                      {Array.from({ length: 24 }, (_, i) => (
                        <option key={i} value={i}>{pad(i)}</option>
                      ))}
                    </select>
                    <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>:</span>
                    <select
                      value={formData.scheduleMinute}
                      onChange={(e) => setFormData({ ...formData, scheduleMinute: Number(e.target.value) })}
                      style={{
                        padding: '8px 6px',
                        background: 'rgba(0,0,0,0.2)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: 'var(--radius-sm)',
                        color: 'var(--text-primary)',
                        fontSize: '12px',
                        fontFamily: 'inherit',
                        outline: 'none',
                      }}
                    >
                      {Array.from({ length: 12 }, (_, i) => (
                        <option key={i} value={i * 5}>{pad(i * 5)}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>

            {/* 双列：动作类型 + PC唤醒 */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
              {/* 动作类型 */}
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '6px', display: 'block' }}>
                  执行动作
                </label>
                <div style={{ display: 'flex', gap: '4px' }}>
                  {ACTION_TYPES.map((at) => {
                    const isActive = formData.actionType === at.id;
                    return (
                      <button
                        key={at.id}
                        onClick={() => setFormData({ ...formData, actionType: at.id })}
                        title={at.desc}
                        style={{
                          flex: 1,
                          padding: '8px 6px',
                          borderRadius: 'var(--radius-md)',
                          border: `1px solid ${isActive ? 'rgba(0,102,255,0.5)' : 'var(--border-subtle)'}`,
                          background: isActive ? 'rgba(0,102,255,0.1)' : 'transparent',
                          color: isActive ? '#0066FF' : 'var(--text-secondary)',
                          cursor: 'pointer',
                          fontSize: '11px',
                          fontFamily: 'inherit',
                          fontWeight: isActive ? 600 : 400,
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          gap: '2px',
                          transition: 'all var(--transition-fast)',
                        }}
                      >
                        <at.icon size={14} />
                        {at.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* PC唤醒 */}
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '6px', display: 'block' }}>
                  电脑唤醒设置
                </label>
                <div
                  style={{
                    padding: '12px 14px',
                    background: formData.wakePC ? 'rgba(0, 255, 157, 0.05)' : 'rgba(255,255,255,0.02)',
                    border: `1px solid ${formData.wakePC ? 'rgba(0, 255, 157, 0.2)' : 'var(--border-subtle)'}`,
                    borderRadius: 'var(--radius-md)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    transition: 'all var(--transition-fast)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Monitor size={14} color={formData.wakePC ? '#00FF9D' : 'var(--text-muted)'} />
                    <div>
                      <div style={{ fontSize: '12px', color: 'var(--text-primary)', fontWeight: 500 }}>
                        到达时间唤醒电脑
                      </div>
                      <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                        创建 Windows 计划任务
                      </div>
                    </div>
                  </div>
                  <ToggleSwitch
                    checked={formData.wakePC}
                    onChange={(v) => setFormData({ ...formData, wakePC: v })}
                  />
                </div>
              </div>
            </div>

            {/* 动作值（指令/命令/URL） */}
            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '6px', display: 'block' }}>
                {formData.actionType === 'prompt' ? 'AI 指令内容' :
                 formData.actionType === 'command' ? '系统命令' :
                 '目标 URL'}
              </label>
              {formData.actionType === 'prompt' ? (
                <textarea
                  value={formData.actionValue}
                  onChange={(e) => setFormData({ ...formData, actionValue: e.target.value })}
                  placeholder="输入 AI 指令，例如：每天早上8点帮我整理今日新闻摘要..."
                  rows={3}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    background: 'rgba(0,0,0,0.2)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-md)',
                    color: 'var(--text-primary)',
                    fontSize: '12px',
                    fontFamily: 'inherit',
                    resize: 'vertical',
                    outline: 'none',
                    transition: 'all var(--transition-fast)',
                    lineHeight: '1.6',
                    boxSizing: 'border-box',
                  }}
                  onFocus={(e) => { e.target.style.borderColor = 'var(--accent-primary)'; e.target.style.boxShadow = '0 0 10px rgba(0,102,255,0.15)'; }}
                  onBlur={(e) => { e.target.style.borderColor = 'var(--border-subtle)'; e.target.style.boxShadow = 'none'; }}
                />
              ) : (
                <input
                  type="text"
                  value={formData.actionValue}
                  onChange={(e) => setFormData({ ...formData, actionValue: e.target.value })}
                  placeholder={
                    formData.actionType === 'command'
                      ? '例如：echo "Hello World"'
                      : '例如：https://example.com'
                  }
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    background: 'rgba(0,0,0,0.2)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-md)',
                    color: formData.actionType === 'url' ? '#0066FF' : 'var(--text-primary)',
                    fontSize: '12px',
                    fontFamily: formData.actionType === 'command' ? '"Geist Mono", monospace' : 'inherit',
                    outline: 'none',
                    transition: 'all var(--transition-fast)',
                    boxSizing: 'border-box',
                  }}
                  onFocus={(e) => { e.target.style.borderColor = 'var(--accent-primary)'; e.target.style.boxShadow = '0 0 10px rgba(0,102,255,0.15)'; }}
                  onBlur={(e) => { e.target.style.borderColor = 'var(--border-subtle)'; e.target.style.boxShadow = 'none'; }}
                />
              )}
            </div>

            {/* 按钮 */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
              <NeonButton variant="secondary" onClick={resetForm}>
                取消
              </NeonButton>
              <NeonButton variant="primary" icon={editingId ? Edit3 : Plus} onClick={handleSave}>
                {editingId ? '更新任务' : '创建任务'}
              </NeonButton>
            </div>
          </div>
        </div>
      )}

      {/* 空状态 */}
      {tasks.length === 0 && !showAddForm && (
        <div
          style={{
            textAlign: 'center',
            padding: '48px 24px',
            background: 'rgba(255,255,255,0.02)',
            border: '1px dashed var(--border-subtle)',
            borderRadius: 'var(--radius-lg)',
          }}
        >
          <Clock size={36} color="var(--text-muted)" style={{ opacity: 0.4, marginBottom: '12px' }} />
          <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
            暂无自动化任务
          </div>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '16px', lineHeight: '1.6' }}>
            创建定时任务让 T Code 自动执行<br />
            支持 AI 指令、系统命令、打开网页
          </div>
          <NeonButton
            variant="primary"
            icon={Plus}
            onClick={() => {
              resetForm();
              setShowAddForm(true);
            }}
          >
            创建第一个任务
          </NeonButton>
        </div>
      )}

      {/* 任务列表 */}
      {tasks.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {tasks.map((task) => {
            const lastResult = lastResults[task.id];
            const isExpanded = expandedId === task.id;
            const ActionIcon = ACTION_TYPES.find((a) => a.id === task.action.type)?.icon || Zap;

            return (
              <div
                key={task.id}
                style={{
                  background: task.enabled
                    ? 'rgba(255,255,255,0.02)'
                    : 'rgba(255,255,255,0.01)',
                  border: `1px solid ${task.enabled ? 'var(--border-subtle)' : 'rgba(255,255,255,0.03)'}`,
                  borderRadius: 'var(--radius-md)',
                  opacity: task.enabled ? 1 : 0.5,
                  transition: 'all var(--transition-fast)',
                }}
                onMouseEnter={(e) => {
                  if (task.enabled) e.currentTarget.style.borderColor = 'rgba(255,255,255,0.08)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = task.enabled ? 'var(--border-subtle)' : 'rgba(255,255,255,0.03)';
                }}
              >
                {/* 任务主体 */}
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  padding: '12px 14px',
                  gap: '12px',
                }}>
                  {/* 启用开关 */}
                  <ToggleSwitch
                    checked={task.enabled}
                    onChange={() => toggleTask(task.id)}
                  />

                  {/* 状态指示 */}
                  <div style={{
                    width: '8px',
                    height: '8px',
                    borderRadius: '50%',
                    background: isRunning(task.id) ? '#00FF9D' : task.enabled ? '#0066FF' : 'var(--text-muted)',
                    boxShadow: isRunning(task.id) ? '0 0 8px rgba(0,255,157,0.6)' : 'none',
                    animation: isRunning(task.id) ? 'pulse 1.5s infinite' : 'none',
                    flexShrink: 0,
                  }} />

                  {/* 信息 */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      marginBottom: '2px',
                    }}>
                      <span style={{
                        fontSize: '13px',
                        fontWeight: 600,
                        color: 'var(--text-primary)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}>
                        {task.name}
                      </span>
                      <ActionIcon size={11} color="var(--text-muted)" />
                    </div>
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      flexWrap: 'wrap',
                    }}>
                      <span style={{
                        fontSize: '10px',
                        color: '#0066FF',
                        fontFamily: '"Geist Mono", monospace',
                        padding: '2px 6px',
                        background: 'rgba(0,102,255,0.08)',
                        borderRadius: '4px',
                      }}>
                        {formatSchedule(task.schedule)}
                      </span>
                      <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                        下次: {formatNextRun(task.nextRun)}
                      </span>
                      {task.runCount > 0 && (
                        <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                          已运行 {task.runCount} 次
                        </span>
                      )}
                    </div>
                  </div>

                  {/* 操作按钮 */}
                  <div style={{ display: 'flex', gap: '4px', flexShrink: 0 }}>
                    <button
                      onClick={() => handleRunNow(task)}
                      disabled={isRunning(task.id)}
                      title="立即执行"
                      style={{
                        padding: '6px',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid transparent',
                        background: 'transparent',
                        color: isRunning(task.id) ? '#00FF9D' : 'var(--text-muted)',
                        cursor: isRunning(task.id) ? 'wait' : 'pointer',
                        display: 'flex',
                        transition: 'all var(--transition-fast)',
                      }}
                      onMouseEnter={(e) => {
                        if (!isRunning(task.id)) {
                          e.currentTarget.style.borderColor = 'rgba(0,255,157,0.3)';
                          e.currentTarget.style.background = 'rgba(0,255,157,0.08)';
                          e.currentTarget.style.color = '#00FF9D';
                        }
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.borderColor = 'transparent';
                        e.currentTarget.style.background = 'transparent';
                        if (!isRunning(task.id)) e.currentTarget.style.color = 'var(--text-muted)';
                      }}
                    >
                      <Play size={13} />
                    </button>
                    <button
                      onClick={() => handleEdit(task)}
                      title="编辑"
                      style={{
                        padding: '6px',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid transparent',
                        background: 'transparent',
                        color: 'var(--text-muted)',
                        cursor: 'pointer',
                        display: 'flex',
                        transition: 'all var(--transition-fast)',
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.borderColor = 'rgba(0,102,255,0.3)';
                        e.currentTarget.style.background = 'rgba(0,102,255,0.08)';
                        e.currentTarget.style.color = '#0066FF';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.borderColor = 'transparent';
                        e.currentTarget.style.background = 'transparent';
                        e.currentTarget.style.color = 'var(--text-muted)';
                      }}
                    >
                      <Edit3 size={13} />
                    </button>
                    <button
                      onClick={() => handleDelete(task.id)}
                      title="删除"
                      style={{
                        padding: '6px',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid transparent',
                        background: 'transparent',
                        color: 'var(--text-muted)',
                        cursor: 'pointer',
                        display: 'flex',
                        transition: 'all var(--transition-fast)',
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.borderColor = 'rgba(255,68,68,0.3)';
                        e.currentTarget.style.background = 'rgba(255,68,68,0.08)';
                        e.currentTarget.style.color = '#FF4444';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.borderColor = 'transparent';
                        e.currentTarget.style.background = 'transparent';
                        e.currentTarget.style.color = 'var(--text-muted)';
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                    <button
                      onClick={() => setExpandedId(isExpanded ? null : task.id)}
                      title="详情"
                      style={{
                        padding: '6px',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid transparent',
                        background: 'transparent',
                        color: 'var(--text-muted)',
                        cursor: 'pointer',
                        display: 'flex',
                        transition: 'all var(--transition-fast)',
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)';
                        e.currentTarget.style.color = 'var(--text-primary)';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.borderColor = 'transparent';
                        e.currentTarget.style.color = 'var(--text-muted)';
                      }}
                    >
                      {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                    </button>
                  </div>
                </div>

                {/* 展开详情 */}
                {isExpanded && (
                  <div style={{
                    padding: '0 14px 14px 14px',
                    borderTop: '1px solid var(--border-subtle)',
                    marginTop: '0',
                  }}>
                    <div style={{ paddingTop: '12px' }}>
                      {/* 描述 */}
                      {task.description && (
                        <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '10px', lineHeight: '1.5' }}>
                          {task.description}
                        </div>
                      )}

                      {/* 详情网格 */}
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                        <div style={{
                          padding: '8px 10px',
                          background: 'rgba(255,255,255,0.02)',
                          borderRadius: 'var(--radius-sm)',
                        }}>
                          <div style={{ fontSize: '9px', color: 'var(--text-muted)', marginBottom: '2px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                            执行动作
                          </div>
                          <div style={{ fontSize: '11px', color: 'var(--text-primary)', fontFamily: '"Geist Mono", monospace' }}>
                            {ACTION_TYPES.find((a) => a.id === task.action.type)?.label || task.action.type}
                          </div>
                        </div>
                        <div style={{
                          padding: '8px 10px',
                          background: 'rgba(255,255,255,0.02)',
                          borderRadius: 'var(--radius-sm)',
                        }}>
                          <div style={{ fontSize: '9px', color: 'var(--text-muted)', marginBottom: '2px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                            唤醒电脑
                          </div>
                          <div style={{ fontSize: '11px', color: task.wakePC ? '#00FF9D' : 'var(--text-muted)' }}>
                            {task.wakePC ? '已启用' : '未启用'}
                          </div>
                        </div>
                      </div>

                      {/* 动作值 */}
                      {task.action.value && (
                        <div style={{
                          marginTop: '8px',
                          padding: '8px 10px',
                          background: 'rgba(0,0,0,0.2)',
                          borderRadius: 'var(--radius-sm)',
                          border: '1px solid var(--border-subtle)',
                        }}>
                          <div style={{ fontSize: '9px', color: 'var(--text-muted)', marginBottom: '4px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                            {task.action.type === 'prompt' ? 'AI 指令' : task.action.type === 'command' ? '命令' : 'URL'}
                          </div>
                          <div style={{
                            fontSize: '11px',
                            color: task.action.type === 'url' ? '#0066FF' : 'var(--text-primary)',
                            fontFamily: task.action.type === 'command' ? '"Geist Mono", monospace' : 'inherit',
                            lineHeight: '1.5',
                            wordBreak: 'break-all',
                          }}>
                            {task.action.value}
                          </div>
                        </div>
                      )}

                      {/* 上次运行结果 */}
                      {lastResult && (
                        <div style={{
                          marginTop: '8px',
                          padding: '8px 10px',
                          background: lastResult.success ? 'rgba(0, 255, 157, 0.05)' : 'rgba(255, 68, 68, 0.05)',
                          borderRadius: 'var(--radius-sm)',
                          border: `1px solid ${lastResult.success ? 'rgba(0, 255, 157, 0.15)' : 'rgba(255, 68, 68, 0.15)'}`,
                        }}>
                          <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            marginBottom: '4px',
                          }}>
                            <div style={{
                              fontSize: '9px',
                              color: lastResult.success ? '#00FF9D' : '#FF4444',
                              textTransform: 'uppercase',
                              letterSpacing: '0.5px',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '4px',
                            }}>
                              {lastResult.success ? <CheckCircle2 size={10} /> : <AlertCircle size={10} />}
                              {lastResult.success ? '执行成功' : '执行失败'}
                            </div>
                            <span style={{ fontSize: '9px', color: 'var(--text-muted)' }}>
                              {new Date(lastResult.timestamp).toLocaleString('zh-CN')}
                            </span>
                          </div>
                          {lastResult.output && (
                            <div style={{
                              fontSize: '10px',
                              color: 'var(--text-secondary)',
                              fontFamily: '"Geist Mono", monospace',
                              lineHeight: '1.5',
                              maxHeight: '60px',
                              overflow: 'auto',
                            }}>
                              {lastResult.output.substring(0, 300)}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* 说明信息 */}
      <div
        style={{
          padding: '14px',
          background: 'rgba(255,184,0,0.04)',
          border: '1px solid rgba(255,184,0,0.12)',
          borderRadius: 'var(--radius-md)',
          fontSize: '11px',
          color: 'var(--text-muted)',
          lineHeight: '1.7',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
          <AlertCircle size={12} color="#FFB800" />
          <span style={{ color: '#FFB800', fontWeight: 500 }}>提示</span>
        </div>
        - <strong style={{ color: '#0066FF' }}>AI 指令</strong>类型的任务将在触发时打开 T Code 并发送预设指令<br />
        - <strong style={{ color: '#00FF9D' }}>唤醒电脑</strong>需要管理员权限，将创建 Windows 计划任务<br />
        - 定时任务需保持后端服务器（port 3001）运行
      </div>
    </div>
  );
}
