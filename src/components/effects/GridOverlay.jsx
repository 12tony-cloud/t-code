
export default function GridOverlay() {
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 0,
        pointerEvents: 'none',
        opacity: 0.08,
        backgroundImage: `
          linear-gradient(rgba(0, 102, 255, 0.3) 1px, transparent 1px),
          linear-gradient(90deg, rgba(0, 102, 255, 0.3) 1px, transparent 1px)
        `,
        backgroundSize: '60px 60px',
        backgroundPosition: 'center center',
      }}
    />
  );
}
