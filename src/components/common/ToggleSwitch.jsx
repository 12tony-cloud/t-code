
/**
 * 开关组件 - 赛博朋克风格
 */
export default function ToggleSwitch({
  checked,
  onChange,
  disabled = false,
  size = 'md',
}) {
  const sizes = {
    sm: { track: 32, thumb: 12, gap: 4 },
    md: { track: 40, thumb: 16, gap: 5 },
    lg: { track: 48, thumb: 20, gap: 6 },
  };
  const s = sizes[size] || sizes.md;

  return (
    <button
      onClick={() => !disabled && onChange(!checked)}
      disabled={disabled}
      style={{
        width: s.track,
        height: s.track / 2,
        borderRadius: s.track / 2,
        padding: 0,
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.5 : 1,
        background: checked
          ? 'linear-gradient(135deg, #0066FF, #0044CC)'
          : 'rgba(255, 255, 255, 0.08)',
        border: checked ? 'none' : '1px solid rgba(255, 255, 255, 0.1)',
        transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
        position: 'relative',
        boxShadow: checked ? '0 0 12px rgba(0, 102, 255, 0.4), inset 0 0 4px rgba(255,255,255,0.1)' : 'none',
      }}
    >
      <span
        style={{
          position: 'absolute',
          top: '50%',
          left: checked ? s.track - s.thumb - s.gap : s.gap,
          transform: 'translateY(-50%)',
          width: s.thumb,
          height: s.thumb,
          borderRadius: '50%',
          background: checked ? '#FFFFFF' : 'rgba(255, 255, 255, 0.3)',
          transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
          boxShadow: checked
            ? '0 0 6px rgba(0, 102, 255, 0.6)'
            : 'none',
        }}
      />
    </button>
  );
}
