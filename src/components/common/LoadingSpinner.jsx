
export default function LoadingSpinner({ size = 24, color = '#0066FF' }) {
  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        style={{ animation: 'rotate 1.5s linear infinite' }}
      >
        <circle
          cx="12"
          cy="12"
          r="10"
          fill="none"
          stroke={color}
          strokeWidth="2"
          strokeDasharray="32"
          strokeLinecap="round"
          opacity="0.3"
        />
        <circle
          cx="12"
          cy="12"
          r="10"
          fill="none"
          stroke={color}
          strokeWidth="2"
          strokeDasharray="32"
          strokeDashoffset="24"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}
