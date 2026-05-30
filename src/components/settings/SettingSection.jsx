
/**
 * 设置分组标题 - 优化版，带玻璃态卡片效果
 */
export default function SettingSection({
  title,
  icon: Icon,
  iconColor,
  children,
  style = {},
}) {
  return (
    <div style={{ marginBottom: '24px', ...style }}>
      {/* 标题栏 */}
      <div
        style={{
          fontSize: '12px',
          fontWeight: 600,
          color: 'var(--text-secondary)',
          marginBottom: '10px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          paddingLeft: '4px',
          letterSpacing: '0.3px',
          textTransform: 'uppercase',
        }}
      >
        <div
          style={{
            width: '3px',
            height: '14px',
            background: iconColor || 'var(--accent-primary)',
            borderRadius: '2px',
            boxShadow: `0 0 6px ${iconColor || 'var(--accent-primary)'}`,
          }}
        />
        {Icon && <Icon size={13} color={iconColor || 'var(--accent-primary)'} />}
        {title}
      </div>

      {/* 卡片内容区 */}
      <div
        style={{
          padding: '4px 16px 8px',
          background: 'rgba(255,255,255,0.02)',
          border: '1px solid var(--border-subtle)',
          borderRadius: 'var(--radius-md)',
          backdropFilter: 'blur(8px)',
          transition: 'border-color var(--transition-fast), box-shadow var(--transition-fast)',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.borderColor = 'var(--border-subtle)';
        }}
      >
        {children}
      </div>
    </div>
  );
}
