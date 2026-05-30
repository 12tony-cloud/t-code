
export default function TechBadge({ children, variant = 'blue', size = 'sm', style = {} }) {
  const variants = {
    blue: {
      bg: 'rgba(0, 102, 255, 0.12)',
      border: 'rgba(0, 102, 255, 0.3)',
      color: '#0066FF',
    },
    green: {
      bg: 'rgba(0, 255, 157, 0.12)',
      border: 'rgba(0, 255, 157, 0.3)',
      color: '#00FF9D',
    },
    purple: {
      bg: 'rgba(128, 0, 255, 0.12)',
      border: 'rgba(128, 0, 255, 0.3)',
      color: '#9944FF',
    },
    yellow: {
      bg: 'rgba(255, 184, 0, 0.12)',
      border: 'rgba(255, 184, 0, 0.3)',
      color: '#FFB800',
    },
  };

  const sizes = {
    xs: { padding: '1px 6px', fontSize: '10px' },
    sm: { padding: '2px 8px', fontSize: '11px' },
    md: { padding: '3px 10px', fontSize: '12px' },
  };

  const v = variants[variant];
  const s = sizes[size];

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        background: v.bg,
        border: `1px solid ${v.border}`,
        color: v.color,
        borderRadius: 'var(--radius-sm)',
        fontSize: s.fontSize,
        fontWeight: 500,
        padding: s.padding,
        fontFamily: '"Geist Mono", monospace',
        ...style,
      }}
    >
      {children}
    </span>
  );
}
