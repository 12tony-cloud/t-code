
export default function GlassCard({ children, className = '', style = {}, onClick, hover = true }) {
  return (
    <div
      className={`glass-card ${hover ? 'hover-glow' : ''} ${className}`}
      style={{
        padding: '16px',
        cursor: onClick ? 'pointer' : 'default',
        transition: 'all var(--transition-base)',
        ...style,
      }}
      onClick={onClick}
    >
      {children}
    </div>
  );
}
