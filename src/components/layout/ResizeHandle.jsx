import { useState, useCallback, useEffect, useRef } from 'react';

/**
 * 可拖拽的调节手柄，放在两个面板之间。
 *
 * 设计要点（修复拖拽粘滞/滞后问题）：
 * - 拖拽期间仅通过 CSS 变量驱动面板宽度，不触发 React state 更新
 * - mouseup 时才将最终尺寸提交到父组件的 onResize → setState
 * - 彻底消除 Framer Motion 动画与 mousemove 事件的竞态条件
 *
 * @param {"horizontal"|"vertical"} direction - 拖拽方向
 * @param {number} initialSize - 初始尺寸 (px)，仅在挂载和 dragEnd 时生效
 * @param {number} minSize - 最小尺寸 (px)
 * @param {number} maxSize - 最大尺寸 (px)
 * @param {(size: number) => void} onResize - 尺寸变化回调（仅在 dragEnd 调用）
 * @param {boolean} reverse - 是否反转方向
 * @param {string} cssVar - CSS 变量名
 * @param {React.Ref} panelRef - 面板 DOM 引用，用于在 mousedown 时读取真实渲染宽度
 */
export default function ResizeHandle({
  direction = 'horizontal',
  initialSize = 300,
  minSize = 200,
  maxSize = 600,
  onResize,
  reverse = false,
  cssVar,
  panelRef,
}) {
  const isHorizontal = direction === 'horizontal';
  const [isDragging, setIsDragging] = useState(false);

  // ── Refs that persist across the entire drag gesture ──
  const dragState = useRef({
    active: false,
    startPos: 0,
    startSize: 0,
    currentSize: 0,
  });

  // Keep latest callbacks/props in refs so the mousemove closure is always fresh
  const onResizeRef = useRef(onResize);
  onResizeRef.current = onResize;
  const minRef = useRef(minSize);
  minRef.current = minSize;
  const maxRef = useRef(maxSize);
  maxRef.current = maxSize;
  const reverseRef = useRef(reverse);
  reverseRef.current = reverse;
  const cssVarRef = useRef(cssVar);
  cssVarRef.current = cssVar;
  const isHorizontalRef = useRef(isHorizontal);
  isHorizontalRef.current = isHorizontal;
  const panelRefRef = useRef(panelRef);
  panelRefRef.current = panelRef;

  /** Read current rendered size from the panel DOM element */
  const readPanelSize = useCallback(() => {
    const el = panelRefRef.current?.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      return isHorizontalRef.current ? rect.width : rect.height;
    }
    return initialSize;
  }, [initialSize]);

  const handleMouseDown = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();

    const size = readPanelSize();
    const pos = isHorizontalRef.current ? e.clientX : e.clientY;

    dragState.current = {
      active: true,
      startPos: pos,
      startSize: size,
      currentSize: size,
    };

    setIsDragging(true);
    document.body.style.cursor = isHorizontalRef.current ? 'col-resize' : 'row-resize';
    document.body.style.userSelect = 'none';
    document.body.classList.add('resizing');
  }, [readPanelSize]);

  // ── Single-effect event binding, never re-registers ──
  useEffect(() => {
    const clamp = (val) => Math.min(maxRef.current, Math.max(minRef.current, val));

    const handleMouseMove = (e) => {
      const ds = dragState.current;
      if (!ds.active) return;

      const pos = isHorizontalRef.current ? e.clientX : e.clientY;
      let delta = pos - ds.startPos;
      if (reverseRef.current) delta = -delta;

      ds.currentSize = clamp(ds.startSize + delta);

      // Direct CSS variable → instant visual response, zero React renders
      const v = cssVarRef.current;
      if (v) {
        document.documentElement.style.setProperty(v, `${ds.currentSize}px`);
      }
      // Disable transitions on panels during drag for instant response
      document.documentElement.style.setProperty('--is-resizing', 'none');
    };

    const handleMouseUp = () => {
      const ds = dragState.current;
      if (!ds.active) return;

      ds.active = false;
      setIsDragging(false);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      document.body.classList.remove('resizing');
      // Re-enable transitions
      document.documentElement.style.removeProperty('--is-resizing');

      // Commit final size to React state (single setState per drag)
      onResizeRef.current(ds.currentSize);
    };

    // Also end drag if mouse leaves the window entirely
    const handleMouseLeave = (e) => {
      if (e.target === document.documentElement || e.relatedTarget === null) {
        document.body.classList.remove('resizing');
        document.documentElement.style.removeProperty('--is-resizing');
        handleMouseUp();
      }
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    document.addEventListener('mouseleave', handleMouseLeave);
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, []); // Empty deps — event handlers read from refs, stable forever

  return (
    <div
      onMouseDown={handleMouseDown}
      style={{
        width: isHorizontal ? '8px' : '100%',
        height: isHorizontal ? '100%' : '8px',
        cursor: isHorizontal ? 'col-resize' : 'row-resize',
        background: isDragging ? 'var(--accent-primary, #0066FF)' : 'transparent',
        flexShrink: 0,
        position: 'relative',
        zIndex: 20,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
      onMouseEnter={(e) => {
        if (!isDragging) e.currentTarget.style.background = 'rgba(0,102,255,0.2)';
      }}
      onMouseLeave={(e) => {
        if (!isDragging) e.currentTarget.style.background = 'transparent';
      }}
    >
      <div
        style={{
          width: isHorizontal ? '3px' : '24px',
          height: isHorizontal ? '24px' : '3px',
          borderRadius: '2px',
          background: isDragging ? 'var(--accent-primary, #0066FF)' : 'rgba(255,255,255,0.25)',
        }}
      />
    </div>
  );
}
