import { useEffect, useState, useCallback, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useChatStore } from '../../stores/chatStore';
import { useUIStore } from '../../stores/uiStore';
import { usePreviewStore } from '../../stores/previewStore';
import ParticleField from '../effects/ParticleField';
import GridOverlay from '../effects/GridOverlay';
import ScanLine from '../effects/ScanLine';
import Sidebar from '../sidebar/Sidebar';
import ChatContainer from '../chat/ChatContainer';
import PreviewPanel from '../right-panel/PreviewPanel';
import SettingsView from '../settings/SettingsView';
import StatusBar from './StatusBar';
import ApiKeyManager from '../model/ApiKeyManager';
import ResizeHandle from './ResizeHandle';

const DEFAULT_SIDEBAR = 300;
const DEFAULT_RIGHT = 380;
const MIN_CENTER_WIDTH = 340; // Minimum chat area width (px)

export default function AppShell() {
  const { init } = useChatStore();
  const {
    sidebarOpen, viewMode, providerConfigOpen, appearance,
    toggleSidebar, shortcuts, cycleTheme, setViewMode,
  } = useUIStore();
  const { previewOpen, togglePreview } = usePreviewStore();

  const [sidebarWidth, setSidebarWidth] = useState(DEFAULT_SIDEBAR);
  const [rightPanelWidth, setRightPanelWidth] = useState(DEFAULT_RIGHT);

  // Refs to panel DOM elements — passed to ResizeHandle for accurate size reading
  const sidebarRef = useRef(null);
  const rightPanelRef = useRef(null);

  const handleSidebarResize = useCallback((size) => {
    // Dynamic max: ensure center area never shrinks below MIN_CENTER_WIDTH
    const handleWidth = 8; // ResizeHandle width
    const reserved = MIN_CENTER_WIDTH + handleWidth + (previewOpen ? rightPanelWidth + handleWidth : 0);
    const dynamicMax = window.innerWidth - reserved;
    const clampedSize = Math.min(size, Math.max(200, dynamicMax));
    setSidebarWidth(clampedSize);
    document.documentElement.style.setProperty('--sidebar-width', `${clampedSize}px`);
  }, [rightPanelWidth, previewOpen]);

  const handleRightResize = useCallback((size) => {
    // Dynamic max: ensure center area never shrinks below MIN_CENTER_WIDTH
    const handleWidth = 8;
    const reserved = MIN_CENTER_WIDTH + handleWidth + (sidebarOpen ? sidebarWidth + handleWidth : 0);
    const dynamicMax = window.innerWidth - reserved;
    const clampedSize = Math.min(size, Math.max(280, dynamicMax));
    setRightPanelWidth(clampedSize);
    document.documentElement.style.setProperty('--right-panel-width', `${clampedSize}px`);
  }, [sidebarWidth, sidebarOpen]);

  // ── Global keyboard shortcuts ──
  useEffect(() => {
    const parseShortcut = (shortcut) => {
      if (!shortcut) return { ctrl: false, shift: false, key: '' };
      const parts = shortcut.split('+');
      const key = parts.pop().toLowerCase();
      const ctrl = parts.some((p) => p.toLowerCase() === 'ctrl' || p.toLowerCase() === 'cmd');
      const shift = parts.some((p) => p.toLowerCase() === 'shift');
      return { ctrl, shift, key };
    };

    const handler = (e) => {
      // Don't intercept when typing in inputs/textarea/contenteditable
      const tag = document.activeElement?.tagName?.toLowerCase();
      const isEditable = tag === 'input' || tag === 'textarea' || document.activeElement?.isContentEditable;
      if (isEditable) return;

      const toggleSidebarShortcut = parseShortcut(shortcuts.toggleSidebar);
      const togglePreviewShortcut = parseShortcut(shortcuts.togglePreview);
      const toggleThemeShortcut = parseShortcut(shortcuts.toggleTheme);
      const openSettingsShortcut = parseShortcut(shortcuts.openSettings);

      if (e.key.toLowerCase() === toggleSidebarShortcut.key &&
          e.ctrlKey === toggleSidebarShortcut.ctrl &&
          e.shiftKey === toggleSidebarShortcut.shift) {
        e.preventDefault();
        toggleSidebar();
      }
      if (e.key.toLowerCase() === togglePreviewShortcut.key &&
          e.ctrlKey === togglePreviewShortcut.ctrl &&
          e.shiftKey === togglePreviewShortcut.shift) {
        e.preventDefault();
        togglePreview();
      }
      if (e.key.toLowerCase() === toggleThemeShortcut.key &&
          e.ctrlKey === toggleThemeShortcut.ctrl &&
          e.shiftKey === toggleThemeShortcut.shift) {
        e.preventDefault();
        cycleTheme();
      }
      if (e.key.toLowerCase() === openSettingsShortcut.key &&
          e.ctrlKey === openSettingsShortcut.ctrl &&
          e.shiftKey === openSettingsShortcut.shift) {
        e.preventDefault();
        setViewMode('settings');
      }
    };

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [shortcuts, toggleSidebar, togglePreview, cycleTheme, setViewMode]);

  // Ensure both panels are open on mount — overrides any stale persisted state
  useEffect(() => {
    useUIStore.getState().resetLayout?.();
    usePreviewStore.getState().setPreviewOpen?.(true);
  }, []);

  useEffect(() => {
    init();
  }, [init]);

  return (
    <div
      style={{
        width: '100vw',
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        overflow: 'hidden',
        '--accent-primary': appearance.themeColor || '#0066FF',
        '--text-accent': appearance.themeColor || '#0066FF',
      }}
    >
      {appearance.backgroundImage && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 0,
            backgroundImage: `url(${appearance.backgroundImage})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            opacity: appearance.backgroundImageOpacity ?? 0.18,
            pointerEvents: 'none',
          }}
        />
      )}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          zIndex: 1,
          background: `linear-gradient(135deg, ${appearance.themeColor || '#0066FF'}55, transparent 36%, ${appearance.themeColor || '#0066FF'}22 100%)`,
          opacity: appearance.themeColorOpacity ?? 0.16,
          pointerEvents: 'none',
        }}
      />
      {/* Background effects — only render in chat view, skip in settings to save GPU */}
      {viewMode !== 'settings' && (
        <>
          <ParticleField />
          <GridOverlay />
          <ScanLine />
        </>
      )}

      {/* Main layout */}
      <div
        style={{
          flex: 1,
          display: 'flex',
          position: 'relative',
          zIndex: 10,
          minHeight: 0,
          overflow: 'hidden',
        }}
      >
        {/* Left Sidebar — CSS-variable driven width for instant drag response */}
        <AnimatePresence>
          {sidebarOpen && viewMode !== 'settings' && (
            <>
              <motion.div
                ref={sidebarRef}
                initial={{ width: 0, opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ width: 0, opacity: 0 }}
                transition={{ duration: 0.2, ease: 'easeInOut' }}
                style={{
                  width: `var(--sidebar-width, ${sidebarWidth}px)`,
                  overflow: 'hidden',
                  flexShrink: 0,
                  willChange: 'width',
                  transition: 'var(--is-resizing, width 0.05s ease-out)',
                }}
              >
                <Sidebar />
              </motion.div>
              <ResizeHandle
                direction="horizontal"
                initialSize={sidebarWidth}
                minSize={200}
                maxSize={500}
                onResize={handleSidebarResize}
                cssVar="--sidebar-width"
                panelRef={sidebarRef}
              />
            </>
          )}
        </AnimatePresence>

        {/* Center area - Chat or Settings */}
        <div
          style={{
            flex: 1,
            display: 'flex',
            minWidth: 0,
            position: 'relative',
          }}
        >
          <AnimatePresence mode="wait">
            {viewMode === 'chat' ? (
              <motion.div
                key="chat"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                style={{ flex: 1, display: 'flex', minWidth: 0 }}
              >
                <ChatContainer />
              </motion.div>
            ) : (
              <motion.div
                key="settings"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.2 }}
                style={{ flex: 1, display: 'flex', minWidth: 0 }}
              >
                <SettingsView />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Right Preview Panel (hidden in settings) */}
        <AnimatePresence>
          {previewOpen && viewMode !== 'settings' && (
            <>
              <ResizeHandle
                direction="horizontal"
                initialSize={rightPanelWidth}
                minSize={280}
                maxSize={700}
                onResize={handleRightResize}
                cssVar="--right-panel-width"
                panelRef={rightPanelRef}
                reverse={true}
              />
              <motion.div
                ref={rightPanelRef}
                initial={{ width: 0, opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ width: 0, opacity: 0 }}
                transition={{ duration: 0.2, ease: 'easeInOut' }}
                style={{
                  width: `var(--right-panel-width, ${rightPanelWidth}px)`,
                  overflow: 'hidden',
                  flexShrink: 0,
                  willChange: 'width',
                  transition: 'var(--is-resizing, width 0.05s ease-out)',
                }}
              >
                <PreviewPanel />
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </div>

      {/* Status bar */}
      <StatusBar />

      {/* API Key Manager modal */}
      {providerConfigOpen && <ApiKeyManager />}
    </div>
  );
}