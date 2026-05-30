import { MessageCircle } from 'lucide-react';

export default function SelectionActionMenu({
  x,
  y,
  onAdd,
  label = '添加到对话',
  variant = 'floating',
  compact = false,
}) {
  const isFloating = variant === 'floating';

  return (
    <button
      type="button"
      onMouseDown={(event) => event.preventDefault()}
      onClick={onAdd}
      aria-label={label}
      title={label}
      style={{
        ...(isFloating
          ? {
              position: 'fixed',
              left: `${x}px`,
              top: `${y}px`,
              transform: 'translateX(-50%)',
              zIndex: 4500,
            }
          : {
              position: 'relative',
            }),
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: compact ? '4px' : '6px',
        minHeight: compact ? '28px' : '34px',
        padding: compact ? '4px 9px' : '6px 12px',
        borderRadius: '999px',
        border: '1px solid rgba(24, 24, 27, 0.12)',
        background: 'rgba(255, 249, 239, 0.96)',
        color: '#1F2937',
        boxShadow: isFloating
          ? '0 10px 28px rgba(0,0,0,0.20), 0 1px 0 rgba(255,255,255,0.85) inset'
          : '0 6px 18px rgba(0,0,0,0.16)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
        cursor: 'pointer',
        fontSize: compact ? '11px' : '14px',
        lineHeight: 1,
        fontFamily: 'inherit',
        fontWeight: 500,
        whiteSpace: 'nowrap',
        transition: 'transform 140ms ease, box-shadow 140ms ease, background 140ms ease',
      }}
      onMouseEnter={(event) => {
        event.currentTarget.style.background = '#FFF4DF';
        event.currentTarget.style.boxShadow = isFloating
          ? '0 14px 34px rgba(0,0,0,0.24), 0 1px 0 rgba(255,255,255,0.95) inset'
          : '0 8px 22px rgba(0,0,0,0.18)';
        event.currentTarget.style.transform = isFloating ? 'translateX(-50%) translateY(-1px)' : 'translateY(-1px)';
      }}
      onMouseLeave={(event) => {
        event.currentTarget.style.background = 'rgba(255, 249, 239, 0.96)';
        event.currentTarget.style.boxShadow = isFloating
          ? '0 10px 28px rgba(0,0,0,0.20), 0 1px 0 rgba(255,255,255,0.85) inset'
          : '0 6px 18px rgba(0,0,0,0.16)';
        event.currentTarget.style.transform = isFloating ? 'translateX(-50%)' : 'none';
      }}
    >
      <MessageCircle size={compact ? 13 : 16} />
      <span>{label}</span>
    </button>
  );
}
