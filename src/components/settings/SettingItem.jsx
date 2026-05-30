import ToggleSwitch from '../common/ToggleSwitch';

/**
 * 设置项组件 - 包含标题、描述、控制区域
 */
export default function SettingItem({
  icon: Icon,
  iconColor,
  title,
  description,
  children,
  divider = true,
  style = {},
}) {
  return (
    <>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '12px 0',
          gap: '16px',
          ...style,
        }}
      >
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              marginBottom: description ? '4px' : 0,
            }}
          >
            {Icon && (
              <Icon
                size={14}
                color={iconColor || 'var(--text-secondary)'}
                style={{ flexShrink: 0 }}
              />
            )}
            <span style={{ fontSize: '13px', color: 'var(--text-primary)', fontWeight: 500 }}>
              {title}
            </span>
          </div>
          {description && (
            <p style={{ fontSize: '11px', color: 'var(--text-muted)', margin: 0, paddingLeft: Icon ? '22px' : 0 }}>
              {description}
            </p>
          )}
        </div>
        <div style={{ flexShrink: 0 }}>
          {children}
        </div>
      </div>
      {divider && (
        <div
          style={{
            height: '1px',
            background: 'var(--border-subtle)',
            margin: '0',
          }}
        />
      )}
    </>
  );
}

/**
 * 布尔设置项 - 快捷方式
 */
export function BooleanSetting({ title, description, icon, iconColor, value, onChange, disabled }) {
  return (
    <SettingItem
      icon={icon}
      iconColor={iconColor}
      title={title}
      description={description}
    >
      <ToggleSwitch checked={value} onChange={onChange} disabled={disabled} />
    </SettingItem>
  );
}

/**
 * 选择设置项 - 快捷方式
 */
export function SelectSetting({ title, description, icon, iconColor, value, options, onChange }) {
  return (
    <SettingItem
      icon={icon}
      iconColor={iconColor}
      title={title}
      description={description}
    >
      <div style={{ display: 'flex', gap: '4px' }}>
        {options.map((opt) => (
          <button
            key={opt.value}
            onClick={() => onChange(opt.value)}
            style={{
              padding: '4px 12px',
              borderRadius: 'var(--radius-sm)',
              border: `1px solid ${
                value === opt.value
                  ? 'rgba(0, 102, 255, 0.5)'
                  : 'var(--border-subtle)'
              }`,
              background:
                value === opt.value
                  ? 'rgba(0, 102, 255, 0.1)'
                  : 'transparent',
              color:
                value === opt.value
                  ? '#0066FF'
                  : 'var(--text-secondary)',
              cursor: 'pointer',
              fontSize: '11px',
              fontFamily: 'inherit',
              fontWeight: value === opt.value ? 600 : 400,
              transition: 'all var(--transition-fast)',
              whiteSpace: 'nowrap',
            }}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </SettingItem>
  );
}

/**
 * 滑块设置项 - 快捷方式
 */
export function SliderSetting({
  title,
  description,
  icon: Icon,
  iconColor,
  value,
  min,
  max,
  step,
  onChange,
  formatValue,
  suffix = '',
}) {
  const pct = ((value - min) / (max - min)) * 100;
  const displayValue = formatValue ? formatValue(value) : value;

  return (
    <div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '6px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {Icon && (
            <Icon size={14} color={iconColor || 'var(--text-secondary)'} />
          )}
          <span style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: 500 }}>
            {title}
          </span>
        </div>
        <span
          style={{
            fontSize: '11px',
            color: '#0066FF',
            fontWeight: 500,
            fontFamily: '"Geist Mono", monospace',
          }}
        >
          {displayValue}{suffix}
        </span>
      </div>
      {description && (
        <p style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '8px' }}>
          {description}
        </p>
      )}
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        style={{
          width: '100%',
          height: '4px',
          appearance: 'none',
          background: `linear-gradient(to right, #0066FF ${pct}%, rgba(255,255,255,0.1) ${pct}%)`,
          borderRadius: '2px',
          outline: 'none',
          cursor: 'pointer',
        }}
      />
    </div>
  );
}
