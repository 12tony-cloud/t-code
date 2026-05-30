
export default function NeonButton({
  children,
  onClick,
  variant = 'primary',
  size = 'md',
  disabled = false,
  className = '',
  style = {},
  icon: Icon,
}) {
  const variants = {
    primary: {
      bg: 'rgba(0, 102, 255, 0.15)',
      border: '1px solid rgba(0, 102, 255, 0.4)',
      color: '#0066FF',
      hoverBg: 'rgba(0, 102, 255, 0.25)',
      glow: '0 0 15px rgba(0, 102, 255, 0.3)',
    },
    secondary: {
      bg: 'rgba(0, 255, 157, 0.1)',
      border: '1px solid rgba(0, 255, 157, 0.3)',
      color: '#00FF9D',
      hoverBg: 'rgba(0, 255, 157, 0.2)',
      glow: '0 0 15px rgba(0, 255, 157, 0.3)',
    },
    danger: {
      bg: 'rgba(255, 68, 68, 0.1)',
      border: '1px solid rgba(255, 68, 68, 0.3)',
      color: '#FF4444',
      hoverBg: 'rgba(255, 68, 68, 0.2)',
      glow: '0 0 15px rgba(255, 68, 68, 0.3)',
    },
  };

  const sizes = {
    sm: { padding: '4px 12px', fontSize: '12px', gap: '4px' },
    md: { padding: '8px 18px', fontSize: '13px', gap: '6px' },
    lg: { padding: '10px 24px', fontSize: '14px', gap: '8px' },
  };

  const v = variants[variant] || variants.primary;
  const s = sizes[size] || sizes.md;

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={className}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: s.gap,
        background: v.bg,
        border: v.border,
        color: v.color,
        borderRadius: 'var(--radius-md)',
        fontSize: s.fontSize,
        fontWeight: 500,
        padding: s.padding,
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.5 : 1,
        transition: 'all var(--transition-fast)',
        fontFamily: 'inherit',
        ...style,
      }}
      onMouseEnter={(e) => {
        if (!disabled) {
          e.currentTarget.style.background = v.hoverBg;
          e.currentTarget.style.boxShadow = v.glow;
        }
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = v.bg;
        e.currentTarget.style.boxShadow = 'none';
      }}
    >
      {Icon && <Icon size={size === 'sm' ? 14 : 16} />}
      {children}
    </button>
  );
}
