const { app, BrowserWindow, ipcMain, shell, dialog } = require('electron');
const path = require('path');
const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');

let mainWindow;
let backendProcess = null;
let isShuttingDown = false;

// 判断是否为打包后的生产模式
function checkIsPackaged() {
  return !!process.resourcesPath && !app.getAppPath().includes('node_modules');
}

// 获取应用资源根目录（打包后为 resources/app，开发时为项目根目录）
function getAppRoot() {
  if (checkIsPackaged()) {
    return app.getAppPath();
  }
  return path.join(__dirname, '..');
}

// 使用 ELECTRON_RUN_AS_NODE 让 electron.exe 作为纯 Node.js 运行
// 这保证在打包后的应用中不需要系统安装 node.exe
function startBackendServer() {
  const appRoot = getAppRoot();

  const candidates = [
    path.join(appRoot, 'server.cjs'),
    path.join(__dirname, '..', 'server.cjs'),
  ];

  try {
    const resourcesPath = process.resourcesPath || path.join(process.execPath, '..', 'resources');
    candidates.push(path.join(resourcesPath, 'app', 'server.cjs'));
  } catch (e) {}

  let serverPath = null;
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) {
        serverPath = candidate;
        console.log(`[Electron] Found server.cjs at: ${serverPath}`);
        break;
      }
    } catch (e) {}
  }

  if (!serverPath) {
    const msg = `[Electron] ERROR: server.cjs not found! Candidates tried:\n${candidates.join('\n')}`;
    console.error(msg);
    return false;
  }

  const workDir = path.dirname(serverPath);
  // 使用 ELECTRON_RUN_AS_NODE=1 让 electron.exe 作为 node.js 执行 server.cjs
  // 这样不需要系统安装 node，也不需要单独打包 node.exe
  const electronExe = process.execPath;

  console.log(`[Electron] Spawning server via ELECTRON_RUN_AS_NODE`);
  console.log(`[Electron] Executable: ${electronExe}`);
  console.log(`[Electron] Script: ${serverPath}`);
  console.log(`[Electron] Work dir: ${workDir}`);

  backendProcess = spawn(electronExe, [serverPath], {
    cwd: workDir,
    env: { ...process.env, NODE_ENV: 'production', ELECTRON_RUN_AS_NODE: '1' },
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true,
  });

  backendProcess.stdout.on('data', (data) => {
    console.log(`[Backend] ${data.toString().trim()}`);
  });

  backendProcess.stderr.on('data', (data) => {
    console.error(`[Backend Error] ${data.toString().trim()}`);
  });

  backendProcess.on('error', (err) => {
    console.error(`[Backend] Failed to start: ${err.message}`);
  });

  backendProcess.on('exit', (code, signal) => {
    console.log(`[Backend] Process exited with code ${code}, signal ${signal}`);
    backendProcess = null;
  });

  return true;
}

// 检查后端服务器是否已就绪
function checkBackendReady(port) {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${port}/`, (res) => {
      res.resume();
      resolve(true);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(2000, () => {
      req.destroy();
      resolve(false);
    });
  });
}

function createWindow() {
  const appRoot = getAppRoot();
  const iconPath = path.join(appRoot, 'assets', 'icon.png');

  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 800,
    minHeight: 600,
    show: false, // 先不显示，等页面加载好了再显示
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // 窗口准备好后显示
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    console.log('[Electron] Window shown');
  });

  const dev = !checkIsPackaged();
  const targetUrl = dev ? 'http://localhost:3000' : 'http://localhost:3001';
  const port = dev ? 3000 : 3001;

  console.log(`[Electron] Mode: ${dev ? 'DEV' : 'PRODUCTION'}`);
  console.log(`[Electron] App root: ${appRoot}`);
  console.log(`[Electron] __dirname: ${__dirname}`);
  console.log(`[Electron] Resources path: ${process.resourcesPath || 'N/A'}`);
  console.log(`[Electron] getAppPath: ${app.getAppPath()}`);
  console.log(`[Electron] Target URL: ${targetUrl}`);

  // 先启动后端服务器，然后轮询等待它就绪
  const serverStarted = startBackendServer();

  if (!serverStarted) {
    // 后端文件都没找到，直接显示错误页面
    mainWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(`
      <html>
        <head><title>T-Code Error</title></head>
        <body style="background:#1a1a2e;color:#eee;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0">
          <div style="text-align:center">
            <h1 style="color:#e74c3c">T-Code: 启动失败</h1>
            <p>无法找到 server.cjs 文件</p>
          </div>
        </body>
      </html>
    `)}`);
    mainWindow.show();
    return;
  }

  // 轮询后端就绪状态
  let retryCount = 0;
  const maxRetries = 60; // 30 seconds total

  function pollBackend() {
    checkBackendReady(port).then((ready) => {
      if (ready) {
        console.log(`[Electron] Backend ready on port ${port}`);
        mainWindow.loadURL(targetUrl).catch((err) => {
          console.error(`[Electron] loadURL failed: ${err.message}`);
          showErrorPage(`页面加载失败: ${err.message}`);
        });
      } else {
        retryCount++;
        if (retryCount < maxRetries) {
          setTimeout(pollBackend, 500);
        } else {
          console.error(`[Electron] Backend not ready after ${maxRetries * 500}ms`);
          showErrorPage(`后端服务启动超时 (端口 ${port})<br><br>请检查：<br>1. 端口 ${port} 是否被占用<br>2. node.exe 是否可用`);
        }
      }
    });
  }

  // 延迟1秒后开始轮询
  setTimeout(pollBackend, 1000);

  if (dev && process.env.TCODEDEVTOOLS !== '0') {
    mainWindow.webContents.openDevTools();
  }

  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription) => {
    console.error(`[Electron] Failed to load: ${errorDescription} (${errorCode})`);
  });
}

function showErrorPage(message) {
  if (!mainWindow) return;
  mainWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(`
    <html>
      <head><title>T-Code Error</title></head>
      <body style="background:#1a1a2e;color:#eee;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0">
        <div style="text-align:center;max-width:500px">
          <h1 style="color:#e74c3c">T-Code: 启动失败</h1>
          <p style="color:#ccc">${message}</p>
        </div>
      </body>
    </html>
  `)}`);
  mainWindow.show();
}

app.whenReady().then(() => {
  createWindow();

  // ==================== IPC Handlers (for preload.js) ====================

  ipcMain.handle('open-external', async (event, url) => {
    await shell.openExternal(url);
  });

  ipcMain.handle('open-file-dialog', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'All Files', extensions: ['*'] },
        { name: 'Text', extensions: ['txt', 'md', 'json', 'csv', 'log'] },
        { name: 'Code', extensions: ['js', 'ts', 'jsx', 'tsx', 'py', 'java', 'go', 'rs'] },
        { name: 'Image', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'] },
      ],
    });
    return result.filePaths;
  });

  ipcMain.handle('shell-open-path', async (event, p) => {
    // Validate path to prevent injection
    if (!p || typeof p !== 'string' || p.includes('\0')) return;
    await shell.openPath(p);
  });

  ipcMain.handle('get-app-version', () => {
    return app.getVersion();
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  gracefulShutdown().finally(() => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
});

// Graceful shutdown: notify backend, wait briefly, then force kill
async function gracefulShutdown() {
  if (isShuttingDown || !backendProcess) return;
  isShuttingDown = true;

  const shutdownTimeout = setTimeout(() => {
    console.log('[Electron] Shutdown timeout — forcing kill');
    forceKill();
  }, 5000);

  try {
    backendProcess.kill('SIGTERM');
    await new Promise((resolve) => {
      backendProcess.on('exit', (code) => {
        console.log(`[Electron] Backend exited cleanly with code ${code}`);
        clearTimeout(shutdownTimeout);
        resolve();
      });
      backendProcess.on('error', () => {
        clearTimeout(shutdownTimeout);
        resolve();
      });
    });
  } catch (e) {
    console.error('[Electron] Graceful shutdown error:', e.message);
    clearTimeout(shutdownTimeout);
    forceKill();
  }
}

function forceKill() {
  if (backendProcess && !backendProcess.killed) {
    try { backendProcess.kill(); } catch {}
  }
  backendProcess = null;
}
