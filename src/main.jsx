import { StrictMode } from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles/index.css';

// Global error handler - logs to console so the user can see in devtools
window.onerror = function(msg, url, line, col, error) {
  console.error('=== T Code Global Error ===', msg, error?.stack);
  document.body.innerHTML = `
    <div style="padding:40px;font-family:monospace;background:#0A0E17;color:#FF6B6B;">
      <h2 style="color:#0066FF;">T Code - Initialization Error</h2>
      <pre style="margin-top:12px;padding:12px;background:rgba(255,68,68,0.1);border-radius:8px;border:1px solid rgba(255,68,68,0.3);overflow:auto;">
${error?.stack || msg}
      </pre>
      <p style="margin-top:16px;color:#8899AA;">
        Check browser console (F12) for more details.
      </p>
    </div>
  `;
  return true;
};

try {
  const root = document.getElementById('root');
  if (!root) {
    document.body.innerHTML = '<div style="padding:40px;color:#FF6B6B;font-family:monospace;">Error: #root element not found</div>';
  } else {
    ReactDOM.createRoot(root).render(
      <StrictMode>
        <App />
      </StrictMode>
    );
  }
} catch (e) {
  console.error('=== T Code Render Error ===', e);
  document.body.innerHTML = `
    <div style="padding:40px;font-family:monospace;background:#0A0E17;color:#FF6B6B;">
      <h2 style="color:#0066FF;">T Code - Render Error</h2>
      <pre style="margin-top:12px;padding:12px;background:rgba(255,68,68,0.1);border-radius:8px;border:1px solid rgba(255,68,68,0.3);overflow:auto;">
${e?.stack || e?.message || e}
      </pre>
      <p style="margin-top:16px;color:#8899AA;">
        Check browser console (F12) for more details.
      </p>
    </div>
  `;
}
