
export default function ScanLine() {
  return (
    <>
      {/* Horizontal scan line */}
      <div
        className="scan-line"
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 1,
          pointerEvents: 'none',
          background: 'repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(0, 102, 255, 0.015) 2px, rgba(0, 102, 255, 0.015) 4px)',
        }}
      />
      {/* Moving scan bar */}
      <div
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          height: '2px',
          zIndex: 1,
          pointerEvents: 'none',
          background: 'linear-gradient(90deg, transparent, rgba(0, 102, 255, 0.15), transparent)',
          animation: 'scanDown 8s linear infinite',
        }}
      />
    </>
  );
}
