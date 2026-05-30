/**
 * T Code Backend Server
 * Provides file system operations, shell execution, and web tools
 * for the AI agent to interact with the user's computer.
 */
const express = require('express');
const cors = require('cors');
const fs = require('fs/promises');
const fsSync = require('fs');
const path = require('path');
const { execSync, execFileSync } = require('child_process');
const { createHash } = require('crypto');
const os = require('os');

// Helper: resolve full path to system executables (fixes ENOENT in packaged Electron app)
function getSystemExe(name) {
  if (process.platform !== 'win32') return name;
  const candidates = [
    path.join(process.env.WINDIR || 'C:\\Windows', 'System32', name),
    path.join(process.env.WINDIR || 'C:\\Windows', 'SysWOW64', name),
  ];
  for (const candidate of candidates) {
    try { if (fsSync.statSync(candidate).isFile()) return candidate; } catch {}
  }
  return name; // fallback: rely on PATH
}
const CMD_EXE = process.platform === 'win32'
  ? (process.env.ComSpec || getSystemExe('cmd.exe'))
  : '/bin/sh';
const POWERSHELL_EXE = process.platform === 'win32'
  ? getSystemExe('powershell.exe')
  : '/bin/bash';

let openSourceProjects = [];
(function loadOpenSourceProjects() {
  const candidates = [
    path.join(__dirname, 'src', 'data', 'openSourceProjects.json'),
    path.join(__dirname, 'data', 'openSourceProjects.json'),
    path.join(__dirname, 'dist', 'data', 'openSourceProjects.json'),
  ];
  for (const candidate of candidates) {
    try {
      if (fsSync.existsSync(candidate)) {
        openSourceProjects = require(candidate);
        console.log(`[Server] Loaded open source projects from ${candidate}`);
        return;
      }
    } catch {}
  }
  console.warn('[Server] openSourceProjects.json not found — project features disabled');
})();

const app = express();
const PORT = process.env.T_CODE_PORT || 3001;

// Serve static files from dist/ if it exists (production mode)
const distPath = path.join(__dirname, 'dist');
if (fsSync.existsSync(distPath)) {
  app.use(express.static(distPath));
  console.log(`Serving static files from ${distPath}`);
}

app.use(cors());
app.use(express.json({ limit: '50mb' }));

const ALLOWED_ROOTS = process.env.T_CODE_ROOTS
  ? process.env.T_CODE_ROOTS.split(';')
  : [process.cwd(), process.env.HOME || process.env.USERPROFILE || 'C:\\'];
const DEFAULT_OPEN_SOURCE_PROJECT_ROOT = path.join(os.homedir(), 'OpenSourceProjects');
const OPEN_SOURCE_PROJECT_ROOT = process.env.T_CODE_OPEN_SOURCE_ROOT || DEFAULT_OPEN_SOURCE_PROJECT_ROOT;
const OPEN_SOURCE_PROJECT_ROOT_RESOLVED = path.resolve(OPEN_SOURCE_PROJECT_ROOT);

// ==================== Security ====================
const safePath = (target) => {
  const resolved = path.resolve(target);
  const allowed = ALLOWED_ROOTS.some((root) =>
    resolved.startsWith(path.resolve(root))
  );
  if (!allowed) {
    throw new Error(`Access denied: path outside allowed roots (${ALLOWED_ROOTS.join(', ')})`);
  }
  return resolved;
};

const safeOpenSourcePath = (target) => {
  const resolved = path.resolve(target);
  const relative = path.relative(OPEN_SOURCE_PROJECT_ROOT_RESOLVED, resolved);
  const insideRoot = relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
  if (!insideRoot) {
    throw new Error(`Access denied: project path outside open-source root (${OPEN_SOURCE_PROJECT_ROOT})`);
  }
  return resolved;
};

const isBinary = (filePath) => {
  const ext = path.extname(filePath).toLowerCase();
  const binaryExts = [
    '.exe', '.dll', '.so', '.dylib', '.bin', '.png', '.jpg', '.jpeg',
    '.gif', '.ico', '.mp3', '.mp4', '.avi', '.mov', '.pdf', '.zip',
    '.tar', '.gz', '.7z', '.rar', '.ttf', '.otf', '.woff', '.woff2',
    '.node', '.o', '.a', '.lib', '.obj',
  ];
  return binaryExts.includes(ext);
};

/**
 * Match a string against a glob pattern with proper escaping.
 * Supports *, ?, **, {a,b}, [abc], and character classes.
 */
function matchGlob(pattern, str) {
  // Escape all regex-special characters except glob wildcards
  let regexStr = '';
  let i = 0;
  while (i < pattern.length) {
    const ch = pattern[i];
    if (ch === '*') {
      if (pattern[i + 1] === '*') {
        // **: match across path separators
        regexStr += '.*';
        i += 2;
        continue;
      }
      // *: match within a single path segment
      regexStr += '[^/\\\\]*';
      i++;
    } else if (ch === '?') {
      regexStr += '[^/\\\\]';
      i++;
    } else if (ch === '{') {
      // {a,b,c}: alternation
      const close = pattern.indexOf('}', i);
      if (close > i) {
        const options = pattern.slice(i + 1, close).split(',').map((opt) =>
          opt.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        );
        regexStr += '(' + options.join('|') + ')';
        i = close + 1;
      } else {
        regexStr += '\\{';
        i++;
      }
    } else if (ch === '[') {
      regexStr += '[';
      i++;
    } else {
      // Escape regex metacharacters
      if (/[.*+?^${}()|\\]/.test(ch)) {
        regexStr += '\\' + ch;
      } else {
        regexStr += ch;
      }
      i++;
    }
  }
  try {
    return new RegExp('^' + regexStr + '$').test(str);
  } catch {
    // Fallback: simple substring match
    return str.includes(pattern.replace(/[*?{}[\]\\]/g, ''));
  }
}

const getImageMimeType = (filePath) => {
  const ext = path.extname(filePath).toLowerCase();
  const mimeTypes = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
  };
  return mimeTypes[ext] || '';
};

const normalizeSearchText = (value) => String(value || '').toLowerCase();

function listOpenSourceProjects({ query = '', category = '' } = {}) {
  const q = normalizeSearchText(query).trim();
  const c = normalizeSearchText(category).trim();

  return openSourceProjects.filter((project) => {
    const categoryMatches = !c || normalizeSearchText(project.category) === c;
    if (!categoryMatches) return false;
    if (!q) return true;

    const haystack = normalizeSearchText([
      project.id,
      project.name,
      project.category,
      project.type,
      project.summary,
      ...(project.functions || []),
      ...(project.keywords || []),
      ...(project.stack || []),
    ].join(' '));
    return haystack.includes(q);
  });
}

function publicOpenSourceProject(project) {
  return {
    id: project.id,
    name: project.name,
    category: project.category,
    type: project.type,
    stack: project.stack,
    summary: project.summary,
    functions: project.functions,
    integrationMode: project.integrationMode,
    keywords: project.keywords,
    path: project.path,
    readmePath: project.readmePath,
    entryPoints: project.entryPoints,
    notes: project.notes,
  };
}

function getOpenSourceProject(id) {
  return openSourceProjects.find((project) => project.id === id);
}

async function readProjectReadme(project) {
  if (!project?.readmePath) return '';
  const resolved = safeOpenSourcePath(project.readmePath);
  const stats = await fs.stat(resolved);
  if (stats.isDirectory() || isBinary(resolved)) return '';
  const content = await fs.readFile(resolved, 'utf-8');
  return content.slice(0, 50000);
}

// ==================== Tool: File Read ====================
app.post('/api/tools/file_read', async (req, res) => {
  try {
    const { file_path } = req.body;
    const resolved = safePath(file_path);
    const stats = await fs.stat(resolved);

    if (stats.isDirectory()) {
      return res.json({
        success: true,
        type: 'directory',
        path: resolved,
        entries: await fs.readdir(resolved),
      });
    }

    if (isBinary(resolved)) {
      return res.json({
        success: true,
        type: 'binary',
        path: resolved,
        size: stats.size,
        message: `Binary file (${(stats.size / 1024).toFixed(1)} KB)`,
      });
    }

    const sizeLimit = 1024 * 1024; // 1MB
    if (stats.size > sizeLimit) {
      return res.json({
        success: true,
        type: 'truncated',
        path: resolved,
        size: stats.size,
        message: `File too large (${(stats.size / 1024 / 1024).toFixed(1)} MB). Showing first 1MB.`,
        content: (await fs.readFile(resolved, 'utf-8')).slice(0, sizeLimit),
      });
    }

    const content = await fs.readFile(resolved, 'utf-8');
    const lines = content.split('\n');

    res.json({
      success: true,
      type: 'file',
      path: resolved,
      size: stats.size,
      lines: lines.length,
      content,
      lineCount: lines.length,
    });
  } catch (err) {
    res.json({ success: false, error: err.message || err.toString() || 'Unknown error' });
  }
});

// ==================== GET: Read file by path (for FileTree preview) ====================
app.get('/api/read-file', async (req, res) => {
  try {
    const filePath = req.query.path;
    if (!filePath) return res.status(400).send('Missing path parameter');
    const resolved = safePath(filePath);
    const imageMime = getImageMimeType(resolved);
    if (imageMime) {
      const buffer = await fs.readFile(resolved);
      res.type('application/json').send(JSON.stringify({
        type: 'image',
        path: resolved,
        mimeType: imageMime,
        dataUrl: `data:${imageMime};base64,${buffer.toString('base64')}`,
      }));
      return;
    }
    const content = await fs.readFile(resolved, 'utf-8');
    res.send(content);
  } catch (err) {
    res.status(404).send(`Error reading file: ${err.message}`);
  }
});

// ==================== Tool: File Write ====================
app.post('/api/tools/file_write', async (req, res) => {
  try {
    const { file_path, content } = req.body;
    const resolved = safePath(file_path);

    // Ensure parent directory exists
    await fs.mkdir(path.dirname(resolved), { recursive: true });
    await fs.writeFile(resolved, content, 'utf-8');

    const stats = await fs.stat(resolved);
    res.json({
      success: true,
      path: resolved,
      size: stats.size,
      message: `File written successfully (${stats.size} bytes)`,
    });
  } catch (err) {
    res.json({ success: false, error: err.message || err.toString() || 'Unknown error' });
  }
});

// ==================== Tool: File Edit (Search and Replace) ====================
app.post('/api/tools/file_edit', async (req, res) => {
  try {
    const { file_path, old_string, new_string, replace_all } = req.body;
    const resolved = safePath(file_path);

    const content = await fs.readFile(resolved, 'utf-8');

    if (!content.includes(old_string)) {
      // Try to find similar string
      const lines = content.split('\n');
      const similar = lines
        .map((l, i) => ({ line: i + 1, text: l }))
        .filter((l) => l.text.includes(old_string.slice(0, 20)))
        .slice(0, 5);

      return res.json({
        success: false,
        error: `String not found in file. ${similar.length ? `Similar lines: ${similar.map((s) => `#${s.line}: ${s.text.slice(0, 80)}`).join('\n')}` : ''}`,
      });
    }

    let count = 0;
    let newContent;
    if (old_string === new_string) {
      count = content.split(old_string).length - 1;
      newContent = content;
    } else if (replace_all) {
      newContent = content.replaceAll(old_string, new_string);
      count = (content.match(new RegExp(old_string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length;
    } else {
      // Replace only the first occurrence
      newContent = content.replace(old_string, new_string);
      count = 1;
    }

    await fs.writeFile(resolved, newContent, 'utf-8');

    res.json({
      success: true,
      path: resolved,
      replacements: count,
      message: `${count} replacement(s) made`,
    });
  } catch (err) {
    res.json({ success: false, error: err.message || err.toString() || 'Unknown error' });
  }
});

// ==================== Tool: Bash Execute ====================
// Store for background tasks
const backgroundTasks = {};

app.post('/api/tools/bash', async (req, res) => {
  try {
    const { command, cwd, run_in_background, timeout = 120000, description = '' } = req.body;
    const workDir = cwd ? safePath(cwd) : process.cwd();

    // Security: block destructive commands
    const dangerousList = ['rm -rf /', 'rm -rf ~', ':(){ :|:& };:', 'dd if=/dev/zero of=', 'mkfs.', 'format c:', 'format d:'];
    const isDangerous = dangerousList.some((d) => command.toLowerCase().includes(d));
    if (isDangerous) {
      return res.json({
        success: false,
        error: 'Command blocked: destructive operation detected.',
        blocked: true,
      });
    }

    if (run_in_background) {
      // Run in background using spawn
      const { spawn } = require('child_process');
      const taskId = `bg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const shell = POWERSHELL_EXE;
      let output = '';
      let error = '';

      const child = spawn(shell, ['-c', command], { cwd: workDir, shell: false });

      child.stdout.on('data', (d) => { output += d.toString(); });
      child.stderr.on('data', (d) => { error += d.toString(); });

      child.on('close', (code) => {
        backgroundTasks[taskId] = {
          status: 'completed',
          stdout: output,
          stderr: error,
          exitCode: code,
          completedAt: Date.now(),
          description,
        };
      });

      child.on('error', (err) => {
        backgroundTasks[taskId] = {
          status: 'error',
          error: err.message || err.toString() || 'Unknown error',
          completedAt: Date.now(),
          description,
        };
      });

      backgroundTasks[taskId] = {
        status: 'running',
        startedAt: Date.now(),
        description,
        command: command.slice(0, 200),
      };

      res.json({
        success: true,
        task_id: taskId,
        message: `Background task started: ${taskId} (${description || 'no description'})`,
        run_in_background: true,
      });
      return;
    }

    // Foreground execution
    const actualTimeout = Math.min(timeout, 600000);
    const result = execSync(command, {
      cwd: workDir,
      timeout: actualTimeout,
      maxBuffer: 10 * 1024 * 1024,
      shell: POWERSHELL_EXE,
      encoding: 'utf-8',
    });

    res.json({
      success: true,
      stdout: result,
      stderr: '',
      exitCode: 0,
    });
  } catch (err) {
    res.json({
      success: false,
      stdout: err.stdout || '',
      stderr: err.stderr || err.message,
      exitCode: err.status || 1,
    });
  }
});

// ==================== Tool: Task Output (background task results) ====================
app.post('/api/tools/task_output', async (req, res) => {
  try {
    const { task_id, block, timeout = 30000 } = req.body;
    const task = backgroundTasks[task_id];

    if (!task) {
      return res.json({ success: false, error: `Task not found: ${task_id}` });
    }

    if (task.status === 'completed' || task.status === 'error') {
      return res.json({ success: true, task });
    }

    // Task still running
    if (block) {
      const startWait = Date.now();
      while (backgroundTasks[task_id]?.status === 'running') {
        if (Date.now() - startWait > timeout) {
          return res.json({
            success: true,
            task: { ...task, status: 'still_running', message: 'Task still running after timeout' },
          });
        }
        await new Promise((r) => setTimeout(r, 500));
      }
      // Re-check after wait
      const updated = backgroundTasks[task_id];
      if (updated) return res.json({ success: true, task: updated });
    }

    // Non-blocking: return current status
    res.json({ success: true, task });
  } catch (err) {
    res.json({ success: false, error: err.message || err.toString() || 'Unknown error' });
  }
});

// ==================== Tool: Glob (File Search) ====================
app.post('/api/tools/glob', async (req, res) => {
  try {
    const { pattern, directory = '.' } = req.body;
    const resolved = safePath(directory);

    // Use a simple recursive file listing approach
    const results = [];

    async function walk(dir, depth = 0) {
      if (depth > 5) return; // Limit depth
      try {
        const entries = await fs.readdir(dir, { withFileTypes: true });
        for (const entry of entries) {
          const fullPath = path.join(dir, entry.name);
          const relativePath = path.relative(resolved, fullPath);

          if (entry.name.startsWith('.') && entry.name !== '.git') continue;
          if (entry.name === 'node_modules') continue;

          if (entry.isDirectory()) {
            results.push({ path: relativePath, type: 'directory' });
            await walk(fullPath, depth + 1);
          } else if (entry.isFile()) {
            // Proper glob-to-regex conversion with escaping
            if (pattern) {
              if (matchGlob(pattern, relativePath) || matchGlob(pattern, entry.name)) {
                results.push({ path: relativePath, type: 'file' });
              }
            } else {
              results.push({ path: relativePath, type: 'file' });
            }
          }
        }
      } catch (e) {
        // Skip inaccessible directories
      }
    }

    await walk(resolved);
    res.json({ success: true, files: results, count: results.length });
  } catch (err) {
    res.json({ success: false, error: err.message || err.toString() || 'Unknown error' });
  }
});

// ==================== Tool: Grep (Content Search) ====================
app.post('/api/tools/grep', async (req, res) => {
  try {
    const { pattern, directory = '.', include = '*.{js,ts,tsx,jsx,json,md,css,html,py}' } = req.body;
    const resolved = safePath(directory);

    // Simple grep implementation
    const results = [];

    async function search(dir, depth = 0) {
      if (depth > 4) return;
      try {
        const entries = await fs.readdir(dir, { withFileTypes: true });
        for (const entry of entries) {
          const fullPath = path.join(dir, entry.name);
          const relativePath = path.relative(resolved, fullPath);

          if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === 'dist') continue;

          if (entry.isDirectory()) {
            await search(fullPath, depth + 1);
          } else if (entry.isFile()) {
            try {
              const content = await fs.readFile(fullPath, 'utf-8');
              const lines = content.split('\n');
              lines.forEach((line, idx) => {
                if (line.toLowerCase().includes(pattern.toLowerCase())) {
                  results.push({
                    path: relativePath,
                    line: idx + 1,
                    content: line.trim().slice(0, 200),
                  });
                }
              });
            } catch (e) {
              // Binary file or error
            }
          }
        }
      } catch (e) {
        // Skip inaccessible
      }
    }

    await search(resolved);
    const limited = results.slice(0, 100);
    res.json({
      success: true,
      results: limited,
      total: results.length,
      truncated: results.length > 100,
    });
  } catch (err) {
    res.json({ success: false, error: err.message || err.toString() || 'Unknown error' });
  }
});

// ==================== Tool: Directory Tree ====================
app.post('/api/tools/tree', async (req, res) => {
  try {
    const { directory = '.' } = req.body;
    const resolved = safePath(directory);

    async function buildTree(dir, depth = 0) {
      if (depth > 3) return [];
      const entries = await fs.readdir(dir, { withFileTypes: true });
      const tree = [];

      for (const entry of entries) {
        if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
        const fullPath = path.join(dir, entry.name);
        const node = { name: entry.name, type: entry.isDirectory() ? 'directory' : 'file' };
        if (entry.isDirectory()) {
          node.children = await buildTree(fullPath, depth + 1);
        }
        tree.push(node);
      }

      return tree.sort((a, b) => {
        if (a.type !== b.type) return a.type === 'directory' ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
    }

    const tree = await buildTree(resolved);
    res.json({ success: true, tree, root: resolved });
  } catch (err) {
    res.json({ success: false, error: err.message || err.toString() || 'Unknown error' });
  }
});

// ==================== Tool: Create Directory ====================
app.post('/api/tools/mkdir', async (req, res) => {
  try {
    const { directory_path } = req.body;
    const resolved = safePath(directory_path);
    await fs.mkdir(resolved, { recursive: true });
    res.json({ success: true, path: resolved, message: 'Directory created' });
  } catch (err) {
    res.json({ success: false, error: err.message || err.toString() || 'Unknown error' });
  }
});

// ==================== Tool: Create Empty File ====================
app.post('/api/tools/touch', async (req, res) => {
  try {
    const { file_path } = req.body;
    const resolved = safePath(file_path);
    await fs.mkdir(path.dirname(resolved), { recursive: true });
    // Only create if doesn't exist
    try {
      await fs.access(resolved);
      res.json({ success: true, path: resolved, message: 'File already exists' });
    } catch {
      await fs.writeFile(resolved, '', 'utf-8');
      res.json({ success: true, path: resolved, message: 'File created' });
    }
  } catch (err) {
    res.json({ success: false, error: err.message || err.toString() || 'Unknown error' });
  }
});

// ==================== Tool: Delete File/Directory ====================
app.post('/api/tools/delete', async (req, res) => {
  try {
    const { target_path } = req.body;
    const resolved = safePath(target_path);
    const stats = await fs.stat(resolved);
    if (stats.isDirectory()) {
      await fs.rm(resolved, { recursive: true, force: true });
    } else {
      await fs.unlink(resolved);
    }
    res.json({ success: true, path: resolved, message: stats.isDirectory() ? 'Directory deleted' : 'File deleted' });
  } catch (err) {
    res.json({ success: false, error: err.message || err.toString() || 'Unknown error' });
  }
});

// ==================== Tool: Rename File/Directory ====================
app.post('/api/tools/rename', async (req, res) => {
  try {
    const { old_path, new_path } = req.body;
    const resolvedOld = safePath(old_path);
    const resolvedNew = safePath(new_path);
    await fs.mkdir(path.dirname(resolvedNew), { recursive: true });
    await fs.rename(resolvedOld, resolvedNew);
    res.json({ success: true, oldPath: resolvedOld, newPath: resolvedNew, message: 'Renamed successfully' });
  } catch (err) {
    res.json({ success: false, error: err.message || err.toString() || 'Unknown error' });
  }
});

// ==================== Tool: Document Text Extraction ====================
// Extracts readable text from Office documents (.docx, .xlsx, .pptx) and PDF files.
// Office files are ZIP archives containing XML; PDF text is extracted from stream objects.

const zlib = require('zlib');

/** Minimal ZIP central directory parser — extracts file entries and their offsets */
function parseZipLocalFiles(buffer) {
  const files = [];
  let offset = 0;
  while (offset < buffer.length - 30) {
    if (buffer[offset] !== 0x50 || buffer[offset + 1] !== 0x4b ||
        buffer[offset + 2] !== 0x03 || buffer[offset + 3] !== 0x04) {
      offset++;
      continue;
    }
    const compression = buffer.readUInt16LE(offset + 8);
    const compressedSize = buffer.readUInt32LE(offset + 18);
    const fileNameLen = buffer.readUInt16LE(offset + 26);
    const extraLen = buffer.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const fileName = buffer.slice(nameStart, nameStart + fileNameLen).toString('utf-8');
    const dataStart = nameStart + fileNameLen + extraLen;
    files.push({ name: fileName, compression, offset: dataStart, size: compressedSize });
    offset = dataStart + compressedSize;
  }
  return files;
}

function inflateBuffer(buffer) {
  return new Promise((resolve, reject) => {
    zlib.inflateRaw(buffer, (err, result) => {
      if (err) reject(err); else resolve(result);
    });
  });
}

async function extractDocxText(buffer) {
  const files = parseZipLocalFiles(buffer);
  const docXml = files.find(f => f.name === 'word/document.xml');
  if (!docXml) return '[未找到 word/document.xml]';
  let xmlData = buffer.slice(docXml.offset, docXml.offset + docXml.size);
  if (docXml.compression === 8) xmlData = await inflateBuffer(xmlData);
  return xmlData.toString('utf-8').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 50000);
}

async function extractXlsxText(buffer) {
  const files = parseZipLocalFiles(buffer);
  const stringsXml = files.find(f => f.name === 'xl/sharedStrings.xml');
  if (!stringsXml) return '[未找到 xl/sharedStrings.xml]';
  let xmlData = buffer.slice(stringsXml.offset, stringsXml.offset + stringsXml.size);
  if (stringsXml.compression === 8) xmlData = await inflateBuffer(xmlData);
  const matches = xmlData.toString('utf-8').match(/<t[^>]*>([^<]*)<\/t>/g) || [];
  return matches.map(m => m.replace(/<\/?t[^>]*>/g, '')).filter(Boolean).join('\t').slice(0, 50000);
}

async function extractPptxText(buffer) {
  const files = parseZipLocalFiles(buffer);
  const slideFiles = files.filter(f => /^ppt\/slides\/slide\d+\.xml$/.test(f.name)).sort();
  if (!slideFiles.length) return '[未找到幻灯片 XML]';
  const texts = [];
  for (const sf of slideFiles.slice(0, 50)) {
    let xmlData = buffer.slice(sf.offset, sf.offset + sf.size);
    if (sf.compression === 8) { try { xmlData = await inflateBuffer(xmlData); } catch { continue; } }
    const t = xmlData.toString('utf-8').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (t) texts.push(t);
  }
  return texts.join('\n\n---\n\n').slice(0, 50000);
}

function extractPdfText(buffer) {
  const text = buffer.toString('latin1');
  const results = [];
  const streamRe = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let m;
  while ((m = streamRe.exec(text)) !== null) {
    const btRe = /BT([\s\S]*?)ET/g;
    let bm;
    while ((bm = btRe.exec(m[1])) !== null) {
      const tjs = bm[1].match(/\(([^)]*)\)\s*Tj/g) || [];
      tjs.forEach(t => { const inner = t.match(/\(([^)]*)\)/); if (inner) results.push(inner[1]); });
    }
  }
  return results.length ? results.join(' ').slice(0, 50000) : (text.match(/[\x20-\x7E\u4e00-\u9fff]{4,}/g) || []).join(' ').slice(0, 10000);
}

app.post('/api/tools/extract_document', async (req, res) => {
  try {
    const { file_path, base64_content } = req.body;
    let buffer;
    if (file_path) {
      buffer = await fs.readFile(safePath(file_path));
    } else if (base64_content) {
      buffer = Buffer.from(base64_content, 'base64');
    } else {
      return res.json({ success: false, error: '需要提供 file_path 或 base64_content' });
    }
    if (buffer.length > 50 * 1024 * 1024) return res.json({ success: false, error: '文件过大 (最大 50MB)' });

    const isPdf = buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46;
    const isZip = buffer[0] === 0x50 && buffer[1] === 0x4b;
    const ext = (file_path || '').toLowerCase().split('.').pop() || '';
    let text = '';

    if (isPdf) {
      text = extractPdfText(buffer);
    } else if (isZip && (ext === 'docx' || ext === 'xlsx' || ext === 'pptx')) {
      if (ext === 'docx') text = await extractDocxText(buffer);
      else if (ext === 'xlsx') text = await extractXlsxText(buffer);
      else if (ext === 'pptx') text = await extractPptxText(buffer);
    } else if (isZip) {
      try { text = await extractDocxText(buffer); } catch { text = '[无法识别的 ZIP 文件]'; }
    } else {
      try { text = buffer.toString('utf-8').slice(0, 50000); } catch { text = '[无法解码]'; }
    }

    res.json({ success: true, text: text || '[未包含可提取的文字]', format: isPdf ? 'pdf' : isZip ? `office-${ext}` : 'unknown', size: buffer.length });
  } catch (err) {
    res.json({ success: false, error: `文档提取失败: ${err.message || err}` });
  }
});

// ==================== Tool: List Directory (flat) ====================
app.post('/api/tools/ls', async (req, res) => {
  try {
    const { directory = '.' } = req.body;
    const resolved = safePath(directory);
    const entries = await fs.readdir(resolved, { withFileTypes: true });
    const items = entries
      .filter(e => !e.name.startsWith('.') || e.name === '.git')
      .filter(e => e.name !== 'node_modules')
      .map(e => ({
        name: e.name,
        type: e.isDirectory() ? 'directory' : 'file',
        path: path.join(resolved, e.name),
      }))
      .sort((a, b) => {
        if (a.type !== b.type) return a.type === 'directory' ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
    res.json({ success: true, items, directory: resolved });
  } catch (err) {
    res.json({ success: false, error: err.message || err.toString() || 'Unknown error' });
  }
});

// ==================== Skills API — WorkBuddy Integration ====================

const USER_HOME = process.env.HOME || process.env.USERPROFILE || '';
const SKILL_SCAN_ROOTS = [
  {
    id: 'workbuddy',
    label: 'WorkBuddy Skills',
    root: path.join(USER_HOME, '.workbuddy', 'skills'),
    recursive: true,
  },
  {
    id: 'opensource',
    label: 'Open Source Project Skills',
    root: OPEN_SOURCE_PROJECT_ROOT,
    recursive: true,
  },
];
const SKILL_SCAN_IGNORE_DIRS = new Set([
  '.git', 'node_modules', 'dist', 'build', 'coverage', '.next', '.vite',
  '.venv', 'venv', 'env', '__pycache__', '.pytest_cache', '.mypy_cache',
]);
const discoveredSkills = new Map();
const discoveredSkillGroups = new Map();

const OPEN_SOURCE_SKILL_PROFILES = {
  'agent-reach': {
    name: '联网信息获取增强',
    category: '工具能力',
    defaultEnabled: false,
    temporary: true,
  },
  'agent-s': {
    name: '电脑 GUI 自动化控制',
    category: '高风险自动化',
    defaultEnabled: false,
    temporary: true,
  },
  scrapling: {
    name: '网页抓取与反爬提取',
    category: '工具能力',
    defaultEnabled: false,
    temporary: true,
  },
  cognee: {
    name: '长期记忆与知识图谱',
    category: 'Agent 智能增强',
    defaultEnabled: true,
    temporary: false,
  },
  graphify: {
    name: '代码/文档图谱理解',
    category: 'Agent 智能增强',
    defaultEnabled: true,
    temporary: false,
  },
  ansible: {
    name: '运维自动化与 Playbook',
    category: '高风险自动化',
    defaultEnabled: false,
    temporary: true,
  },
  'everything-claude-code': {
    name: 'Agent 工程规范与智能增强',
    category: 'Agent 智能增强',
    defaultEnabled: true,
    temporary: false,
  },
  'academic-research-skills': {
    name: '学术研究与论文工作流',
    category: '专业工作流',
    defaultEnabled: false,
    temporary: true,
  },
  'chatgpt-academic-writing-prompts': {
    name: '学术写作提示词库',
    category: '专业工作流',
    defaultEnabled: false,
    temporary: true,
  },
  'claude-obsidian-skills': {
    name: '知识库与 Markdown 工作流',
    category: '工具能力',
    defaultEnabled: false,
    temporary: true,
  },
  'planning-with-files': {
    name: '任务规划与上下文保持',
    category: 'Agent 智能增强',
    defaultEnabled: true,
    temporary: false,
  },
  ralph: {
    name: 'PRD 与自治开发工作流',
    category: 'Agent 智能增强',
    defaultEnabled: true,
    temporary: false,
  },
  pptxgenjs: {
    name: 'PPT 演示文稿生成',
    category: '工具能力',
    defaultEnabled: false,
    temporary: true,
  },
  pretext: {
    name: '文本测量与 UI 排版',
    category: '工具能力',
    defaultEnabled: false,
    temporary: true,
  },
  'ui-ux-pro-max': {
    name: 'UI/UX 设计与前端规范',
    category: 'Agent 智能增强',
    defaultEnabled: true,
    temporary: false,
  },
};

const TOOL_SKILL_PATTERNS = [
  /pdf/i, /ppt/i, /pptx/i, /powerpoint/i, /slides?/i, /docx/i, /epub/i,
  /video/i, /audio/i, /image/i, /convert/i, /transcript/i, /scrap/i,
  /crawl/i, /browser/i, /gui/i, /ansible/i, /deploy/i,
];

const AGENT_SMART_SKILL_PATTERNS = [
  /agent/i, /planning/i, /workflow/i, /verification/i, /quality/i,
  /coding/i, /standards/i, /review/i, /debug/i, /memory/i, /graph/i,
  /context/i, /tdd/i, /security/i, /architecture/i, /ui\/ux/i,
];

// Helper: parse YAML-like frontmatter from markdown
function parseFrontmatter(text) {
  const match = text.match(/^---\s*\n([\s\S]*?)---\s*\n/);
  if (!match) return {};
  const yml = match[1];
  const result = {};
  const lines = yml.split('\n');
  let blockKey = null;

  for (const rawLine of lines) {
    if (!rawLine.trim()) continue;

    if (/^\s+/.test(rawLine) && blockKey) {
      const continuation = rawLine.trim();
      if (continuation && !continuation.startsWith('- ')) {
        result[blockKey] = `${result[blockKey] || ''} ${continuation}`.trim();
      }
      continue;
    }

    const colonIdx = rawLine.indexOf(':');
    if (colonIdx <= 0) {
      blockKey = null;
      continue;
    }

    const key = rawLine.slice(0, colonIdx).trim();
    let value = rawLine.slice(colonIdx + 1).trim();
    if (value === '>' || value === '|') {
      result[key] = '';
      blockKey = key;
      continue;
    }

    blockKey = null;
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    result[key] = value;
  }
  return result;
}

function stripFrontmatter(text) {
  return text.replace(/^---[\s\S]*?---\s*\n/, '').trim();
}

function isInsideRoot(root, target) {
  const resolvedRoot = path.resolve(root);
  const resolvedTarget = path.resolve(target);
  const relative = path.relative(resolvedRoot, resolvedTarget);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

function safeSkillPath(target) {
  const resolved = path.resolve(target);
  const allowed = SKILL_SCAN_ROOTS.some((rootDef) => isInsideRoot(rootDef.root, resolved));
  if (!allowed) {
    throw new Error('Access denied: skill path outside configured skill roots');
  }
  return resolved;
}

function getProjectForPath(target) {
  const resolved = path.resolve(target);
  return openSourceProjects.find((project) => isInsideRoot(project.path, resolved));
}

function getSkillGroupKey(skill, rootDef) {
  if (skill.projectId) return `project:${skill.projectId}`;
  if (rootDef.id === 'workbuddy') {
    const relative = path.relative(rootDef.root, skill.skillPath);
    const top = relative.split(path.sep)[0] || path.basename(skill.path);
    return `workbuddy:${top}`;
  }
  const relative = path.relative(rootDef.root, skill.skillPath);
  const top = relative.split(path.sep)[0] || 'external';
  return `${rootDef.id}:${top}`;
}

function prettifySkillName(value) {
  return String(value || '外部技能')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function inferSkillCategory(text, profile) {
  if (profile?.category) return profile.category;
  const value = normalizeSearchText(text);
  if (/pdf|ppt|pptx|slides?|docx|epub|video|audio|image|convert|transcript|scrap|crawl|browser|gui|ansible|deploy/.test(value)) {
    return '工具能力';
  }
  if (/agent|planning|workflow|verification|quality|coding|standards|review|debug|memory|graph|context|tdd|security|architecture|ui\/ux/.test(value)) {
    return 'Agent 智能增强';
  }
  return '专业工作流';
}

function shouldDefaultEnableSkillGroup(group) {
  if (typeof group.defaultEnabled === 'boolean') return group.defaultEnabled;
  const text = [
    group.name,
    group.description,
    group.projectName,
    group.children?.map((child) => `${child.name} ${child.description}`).join(' '),
  ].join(' ');
  if (TOOL_SKILL_PATTERNS.some((pattern) => pattern.test(text))) return false;
  if (AGENT_SMART_SKILL_PATTERNS.some((pattern) => pattern.test(text))) return true;
  return false;
}

function buildSkillGroupInstructions(group) {
  const functions = (group.functions || []).slice(0, 12).map((item) => `- ${item}`).join('\n');
  const childLines = (group.children || []).slice(0, 30).map((child) =>
    `- ${child.name}: ${child.description || child.sourceRelativePath}`
  ).join('\n');

  return [
    `### ${group.name}`,
    group.description,
    group.projectName ? `来源项目: ${group.projectName}` : '',
    `启用策略: ${group.temporary ? '工具型能力，按需临时读取具体技能' : 'Agent 智能增强，默认参与规划与规范'}`,
    functions ? `主要功能:\n${functions}` : '',
    childLines ? `包含的具体技能:\n${childLines}` : '',
    `使用方式: 当任务命中该能力时，先调用 opensource_skill read 读取需要的具体技能全文，再执行。`,
  ].filter(Boolean).join('\n');
}

function normalizeSkillId(filePath, rootId) {
  return `${rootId}:${createHash('sha1').update(path.resolve(filePath)).digest('hex').slice(0, 14)}`;
}

function firstUsefulMarkdownLine(body) {
  return body
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) =>
      line &&
      !line.startsWith('#') &&
      !line.startsWith('```') &&
      !line.startsWith('---') &&
      !line.startsWith('> ')
    ) || '';
}

async function collectSkillFiles(rootDef, dir = rootDef.root, depth = 0, results = []) {
  if (depth > 9) return results;

  let entries = [];
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return results;
  }

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (SKILL_SCAN_IGNORE_DIRS.has(entry.name)) continue;
      if (rootDef.recursive) {
        await collectSkillFiles(rootDef, fullPath, depth + 1, results);
      }
      continue;
    }

    if (entry.isFile() && entry.name.toLowerCase() === 'skill.md') {
      results.push(fullPath);
    }
  }

  return results;
}

async function buildSkillMeta(rootDef, skillPath) {
  const resolvedSkillPath = safeSkillPath(skillPath);
  const skillDir = path.dirname(resolvedSkillPath);
  const content = await fs.readFile(resolvedSkillPath, 'utf-8');
  const frontmatter = parseFrontmatter(content);
  const body = stripFrontmatter(content);
  const heading = body.match(/^#\s+(.+)$/m)?.[1]?.trim();
  const project = getProjectForPath(resolvedSkillPath);
  const referencesDir = path.join(skillDir, 'references');
  let hasReferences = false;
  try {
    const refs = await fs.readdir(referencesDir);
    hasReferences = refs.length > 0;
  } catch {}

  const name =
    frontmatter.name ||
    heading ||
    path.basename(skillDir);
  const description =
    frontmatter.description_zh ||
    frontmatter.description ||
    firstUsefulMarkdownLine(body) ||
    `${name} skill`;

  return {
    id: normalizeSkillId(resolvedSkillPath, rootDef.id),
    name,
    description: String(description).replace(/\s+/g, ' ').slice(0, 500),
    description_en: frontmatter.description_en || '',
    version: frontmatter.version || frontmatter['metadata.version'] || '',
    path: skillDir,
    skillPath: resolvedSkillPath,
    source: rootDef.id,
    sourceLabel: rootDef.label,
    sourceRoot: rootDef.root,
    sourceRelativePath: path.relative(rootDef.root, resolvedSkillPath),
    projectId: project?.id || '',
    projectName: project?.name || '',
    hasReferences,
    enabled: false,
  };
}

async function scanSkillRoots() {
  const skills = [];
  discoveredSkills.clear();

  for (const rootDef of SKILL_SCAN_ROOTS) {
    try {
      if (!fsSync.existsSync(rootDef.root)) continue;
      const files = await collectSkillFiles(rootDef);
      for (const file of files) {
        try {
          const skill = await buildSkillMeta(rootDef, file);
          discoveredSkills.set(skill.id, skill);
          skills.push(skill);
        } catch (err) {
          console.warn(`[Skills] Failed to index ${file}: ${err.message}`);
        }
      }
    } catch (err) {
      console.warn(`[Skills] Failed to scan ${rootDef.root}: ${err.message}`);
    }
  }

  return skills.sort((a, b) => {
    if (a.source !== b.source) return a.source.localeCompare(b.source);
    if ((a.projectName || '') !== (b.projectName || '')) {
      return (a.projectName || '').localeCompare(b.projectName || '');
    }
    return a.name.localeCompare(b.name);
  });
}

function groupSkillMetas(skills) {
  discoveredSkillGroups.clear();
  const groups = new Map();

  for (const skill of skills) {
    const rootDef = SKILL_SCAN_ROOTS.find((root) => root.id === skill.source) || SKILL_SCAN_ROOTS[0];
    const groupKey = getSkillGroupKey(skill, rootDef);
    const project = skill.projectId ? getOpenSourceProject(skill.projectId) : null;
    const profile = project ? OPEN_SOURCE_SKILL_PROFILES[project.id] : null;
    const fallbackName =
      project?.name ||
      prettifySkillName(groupKey.split(':').at(-1));

    if (!groups.has(groupKey)) {
      const name = profile?.name || fallbackName;
      const category = inferSkillCategory(`${name} ${project?.summary || ''} ${skill.description}`, profile);
      groups.set(groupKey, {
        id: groupKey,
        groupId: groupKey,
        grouped: true,
        name,
        description: project?.summary || skill.description || `${name} skill group`,
        category,
        version: '',
        path: project?.path || path.dirname(skill.skillPath),
        source: skill.source,
        sourceLabel: skill.sourceLabel,
        sourceRoot: skill.sourceRoot,
        sourceRelativePath: project ? path.relative(skill.sourceRoot, project.path) : path.dirname(skill.sourceRelativePath || ''),
        projectId: project?.id || skill.projectId || '',
        projectName: project?.name || skill.projectName || '',
        hasReferences: false,
        childCount: 0,
        children: [],
        functions: project?.functions || [],
        defaultEnabled: profile?.defaultEnabled,
        temporary: profile?.temporary ?? category === '工具能力',
        enableReason: profile?.defaultEnabled
          ? 'Agent 规范/规划/质量类能力，默认启用'
          : '工具型或高风险能力，默认关闭，按需临时读取',
        enabled: false,
        tools: [],
        instructions: '',
      });
    }

    const group = groups.get(groupKey);
    group.children.push({
      id: skill.id,
      name: skill.name,
      description: skill.description,
      skillPath: skill.skillPath,
      sourceRelativePath: skill.sourceRelativePath,
      hasReferences: skill.hasReferences,
    });
    group.childCount += 1;
    group.hasReferences = group.hasReferences || skill.hasReferences;
  }

  for (const group of groups.values()) {
    group.children.sort((a, b) => a.name.localeCompare(b.name));
    const childFunctionNames = group.children
      .map((child) => child.name)
      .filter(Boolean)
      .slice(0, 18);
    group.functions = [...new Set([...(group.functions || []), ...childFunctionNames])].slice(0, 24);
    group.defaultEnabled = shouldDefaultEnableSkillGroup(group);
    group.temporary = !group.defaultEnabled || group.temporary;
    group.enabled = group.defaultEnabled;
    group.instructions = buildSkillGroupInstructions(group);
    discoveredSkillGroups.set(group.id, group);
  }

  return [...groups.values()].sort((a, b) => {
    if (a.category !== b.category) return a.category.localeCompare(b.category);
    return a.name.localeCompare(b.name);
  });
}

async function scanSkillGroups() {
  const skills = await scanSkillRoots();
  return groupSkillMetas(skills);
}

async function getDiscoveredSkill(skillId, skillPath = '') {
  if (!discoveredSkills.size) await scanSkillRoots();
  let skill = discoveredSkills.get(skillId);
  if (!skill && skillPath) {
    const resolved = safeSkillPath(skillPath);
    const rootDef = SKILL_SCAN_ROOTS.find((root) => isInsideRoot(root.root, resolved));
    if (rootDef) {
      skill = await buildSkillMeta(rootDef, resolved);
      discoveredSkills.set(skill.id, skill);
    }
  }
  return skill;
}

async function getDiscoveredSkillGroup(groupId) {
  if (!discoveredSkillGroups.size) await scanSkillGroups();
  return discoveredSkillGroups.get(groupId);
}

function filterSkills(skills, { query = '', project_id = '', source = '', max_results = 50 } = {}) {
  const q = normalizeSearchText(query).trim();
  const project = normalizeSearchText(project_id).trim();
  const sourceKey = normalizeSearchText(source).trim();
  const limit = Math.min(Math.max(Number(max_results) || 50, 1), 200);

  return skills.filter((skill) => {
    if (project && normalizeSearchText(skill.projectId) !== project) return false;
    if (sourceKey && normalizeSearchText(skill.source) !== sourceKey) return false;
    if (!q) return true;
    const haystack = normalizeSearchText([
      skill.id,
      skill.name,
      skill.description,
      skill.category,
      skill.source,
      skill.projectId,
      skill.projectName,
      skill.sourceRelativePath,
      (skill.functions || []).join(' '),
      (skill.children || []).map((child) => `${child.name} ${child.description}`).join(' '),
    ].join(' '));
    return haystack.includes(q);
  }).slice(0, limit);
}

// Scan WorkBuddy skills directory
app.post('/api/skills/scan', async (req, res) => {
  try {
    const rawSkills = await scanSkillRoots();
    const groupedSkills = groupSkillMetas(rawSkills);

    res.json({
      success: true,
      skills: groupedSkills,
      count: groupedSkills.length,
      rawCount: rawSkills.length,
      roots: SKILL_SCAN_ROOTS.map((root) => ({
        id: root.id,
        label: root.label,
        path: root.root,
      })),
    });
  } catch (err) {
    res.json({ success: false, error: err.message || err.toString() || 'Unknown error' });
  }
});

// Read individual skill's full content
app.post('/api/skills/read', async (req, res) => {
  try {
    const { skill_id, skill_path, child_skill_id } = req.body;
    if (!skill_id && !skill_path && !child_skill_id) {
      return res.json({ success: false, error: 'skill_id, child_skill_id, or skill_path required' });
    }

    if (skill_id && !child_skill_id && !skill_path) {
      const group = await getDiscoveredSkillGroup(skill_id);
      if (group) {
        return res.json({
          success: true,
          skill: {
            ...group,
            content: group.instructions,
            references: [],
            characterCount: group.instructions.length,
          },
        });
      }
    }

    const targetSkillId = child_skill_id || skill_id;
    const skill = await getDiscoveredSkill(targetSkillId, skill_path);
    if (!skill) return res.json({ success: false, error: `Skill not found: ${targetSkillId || skill_path}` });

    const content = await fs.readFile(skill.skillPath, 'utf-8');

    // Read references if any
    const refsDir = path.join(skill.path, 'references');
    const references = [];
    try {
      const refEntries = await fs.readdir(refsDir);
      for (const refFile of refEntries) {
        try {
          const refPath = safeSkillPath(path.join(refsDir, refFile));
          const refContent = await fs.readFile(refPath, 'utf-8');
          references.push({
            name: refFile,
            content: refContent.slice(0, 50000), // Cap at 50KB per reference
          });
        } catch {}
      }
    } catch {}

    // Parse frontmatter for metadata
    const frontmatter = parseFrontmatter(content);
    // Strip frontmatter from content to avoid redundancy
    const bodyContent = stripFrontmatter(content);

    res.json({
      success: true,
      skill: {
        ...skill,
        id: skill.id,
        name: frontmatter.name || skill.name,
        description: frontmatter.description_zh || frontmatter.description || '',
        version: frontmatter.version || '',
        content: bodyContent,
        references,
        characterCount: bodyContent.length,
      },
    });
  } catch (err) {
    res.json({ success: false, error: err.message || err.toString() || 'Unknown error' });
  }
});
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    platform: process.platform,
    cwd: process.cwd(),
    allowed_roots: ALLOWED_ROOTS,
  });
});

// ==================== Connectors ====================
const BUILTIN_CONNECTORS = [
  { id: 'qq-mail', name: 'QQ邮箱', type: 'web', url: 'https://mail.qq.com', category: '办公' },
  { id: 'lexiang', name: '腾讯乐享', type: 'web', url: 'https://lexiangla.com', category: '办公' },
  { id: 'tencent-docs', name: '腾讯文档', type: 'web', url: 'https://docs.qq.com', category: '文档' },
  { id: 'tencent-meeting', name: '腾讯会议', type: 'web', url: 'https://meeting.tencent.com', category: '会议' },
  { id: 'tapd', name: 'TAPD', type: 'web', url: 'https://www.tapd.cn', category: '项目' },
  { id: 'weiyun', name: '微云', type: 'web', url: 'https://www.weiyun.com', category: '文件' },
  { id: 'tencent-survey', name: '腾讯问卷', type: 'web', url: 'https://wj.qq.com', category: '表单' },
  { id: 'fubangshou', name: '福帮手', type: 'web', url: 'https://fuwu.qq.com', category: '工具' },
  { id: 'kingsoft-docs', name: '金山文档', type: 'web', url: 'https://www.kdocs.cn', category: '文档' },
  { id: 'github', name: 'GitHub', type: 'web', url: 'https://github.com', category: '开发' },
  { id: 'notion', name: 'Notion', type: 'web', url: 'https://www.notion.so', category: '知识' },
];

function getConnectorFromPayload(payload = {}) {
  const connector = payload.connector || payload;
  const fromId = connector.connector_id || connector.id;
  const builtin = fromId
    ? BUILTIN_CONNECTORS.find((item) => item.id === fromId)
    : null;

  return {
    ...(builtin || {}),
    ...connector,
    id: connector.id || connector.connector_id || builtin?.id || `direct-${Date.now()}`,
    name: connector.name || builtin?.name || connector.url || connector.app_path || '自定义连接器',
    type: connector.type || (connector.app_path || connector.appPath ? 'app' : 'web'),
    url: connector.url || builtin?.url || '',
    appPath: connector.appPath || connector.app_path || builtin?.appPath || '',
  };
}

function openExternalTarget(connector) {
  if (connector.type === 'app' || connector.appPath) {
    const resolved = path.resolve(connector.appPath);
    if (!path.isAbsolute(resolved)) {
      throw new Error('应用路径必须是绝对路径');
    }
    if (!fsSync.existsSync(resolved)) {
      throw new Error(`应用路径不存在: ${resolved}`);
    }

    if (process.platform === 'win32') {
      execFileSync(CMD_EXE, ['/c', 'start', '', resolved], { timeout: 10000, windowsHide: true });
    } else if (process.platform === 'darwin') {
      execFileSync('open', [resolved], { timeout: 10000 });
    } else {
      execFileSync('xdg-open', [resolved], { timeout: 10000 });
    }
    return { target: resolved, targetType: 'app' };
  }

  if (!connector.url) {
    throw new Error('连接器缺少 url 或 app_path');
  }

  const target = new URL(connector.url);
  if (!['http:', 'https:'].includes(target.protocol)) {
    throw new Error('仅允许打开 HTTP(S) 网页地址');
  }

  const url = target.toString();
  if (process.platform === 'win32') {
    execFileSync(CMD_EXE, ['/c', 'start', '', url], { timeout: 10000, windowsHide: true });
  } else if (process.platform === 'darwin') {
    execFileSync('open', [url], { timeout: 10000 });
  } else {
    execFileSync('xdg-open', [url], { timeout: 10000 });
  }
  return { target: url, targetType: 'web' };
}

app.get('/api/connectors', (req, res) => {
  res.json({ success: true, connectors: BUILTIN_CONNECTORS });
});

app.post('/api/connectors/open', (req, res) => {
  try {
    const connector = getConnectorFromPayload(req.body || {});
    const opened = openExternalTarget(connector);
    res.json({
      success: true,
      connector: {
        id: connector.id,
        name: connector.name,
        type: connector.type,
      },
      ...opened,
      message: `已打开 ${connector.name}`,
    });
  } catch (err) {
    res.json({ success: false, error: err.message || err.toString() || 'Unknown error' });
  }
});

app.post('/api/tools/connector_open', (req, res) => {
  try {
    const connector = getConnectorFromPayload(req.body || {});
    const opened = openExternalTarget(connector);
    res.json({
      success: true,
      connector: {
        id: connector.id,
        name: connector.name,
        type: connector.type,
      },
      ...opened,
      message: `已打开 ${connector.name}`,
    });
  } catch (err) {
    res.json({ success: false, error: err.message || err.toString() || 'Unknown error' });
  }
});

// ==================== Open Source Project Capability Library ====================
app.get('/api/open-source-projects', (req, res) => {
  try {
    const projects = listOpenSourceProjects({
      query: req.query.query || '',
      category: req.query.category || '',
    }).map(publicOpenSourceProject);
    const categories = [...new Set(openSourceProjects.map((project) => project.category))].sort();

    res.json({
      success: true,
      root: OPEN_SOURCE_PROJECT_ROOT,
      categories,
      count: projects.length,
      projects,
    });
  } catch (err) {
    res.json({ success: false, error: err.message || err.toString() || 'Unknown error' });
  }
});

app.get('/api/open-source-projects/:id', async (req, res) => {
  try {
    const project = getOpenSourceProject(req.params.id);
    if (!project) return res.status(404).json({ success: false, error: 'Project not found' });

    const includeReadme = req.query.readme !== 'false';
    const readme = includeReadme ? await readProjectReadme(project) : '';
    res.json({
      success: true,
      project: publicOpenSourceProject(project),
      readme,
      readmeTruncated: readme.length >= 50000,
    });
  } catch (err) {
    res.json({ success: false, error: err.message || err.toString() || 'Unknown error' });
  }
});

app.post('/api/open-source-projects/open', (req, res) => {
  try {
    const project = getOpenSourceProject(req.body?.project_id || req.body?.id);
    if (!project) return res.status(404).json({ success: false, error: 'Project not found' });

    const resolved = safeOpenSourcePath(project.path);
    openExternalTarget({
      id: project.id,
      name: project.name,
      type: 'app',
      appPath: resolved,
    });
    res.json({
      success: true,
      project: publicOpenSourceProject(project),
      target: resolved,
      message: `已打开 ${project.name}`,
    });
  } catch (err) {
    res.json({ success: false, error: err.message || err.toString() || 'Unknown error' });
  }
});

app.post('/api/tools/opensource_project', async (req, res) => {
  try {
    const action = req.body?.action || 'search';
    const projectId = req.body?.project_id || req.body?.id;

    if (action === 'search' || action === 'list') {
      const projects = listOpenSourceProjects({
        query: req.body?.query || '',
        category: req.body?.category || '',
      }).map(publicOpenSourceProject);
      return res.json({ success: true, action, count: projects.length, projects });
    }

    const project = getOpenSourceProject(projectId);
    if (!project) return res.json({ success: false, error: 'Project not found' });

    if (action === 'describe') {
      const readme = req.body?.include_readme === false ? '' : await readProjectReadme(project);
      return res.json({
        success: true,
        action,
        project: publicOpenSourceProject(project),
        readme,
        readmeTruncated: readme.length >= 50000,
      });
    }

    if (action === 'open') {
      const resolved = safeOpenSourcePath(project.path);
      openExternalTarget({
        id: project.id,
        name: project.name,
        type: 'app',
        appPath: resolved,
      });
      return res.json({
        success: true,
        action,
        project: publicOpenSourceProject(project),
        target: resolved,
        message: `已打开 ${project.name}`,
      });
    }

    return res.json({ success: false, error: `Unsupported action: ${action}` });
  } catch (err) {
    res.json({ success: false, error: err.message || err.toString() || 'Unknown error' });
  }
});

app.post('/api/tools/opensource_skill', async (req, res) => {
  try {
    const action = req.body?.action || 'search';

    if (action === 'search' || action === 'list') {
      const skills = req.body?.raw === true ? await scanSkillRoots() : await scanSkillGroups();
      const filtered = filterSkills(skills, {
        query: req.body?.query || '',
        project_id: req.body?.project_id || '',
        source: req.body?.source || '',
        max_results: req.body?.max_results || 50,
      });
      return res.json({
        success: true,
        action,
        count: filtered.length,
        skills: filtered,
      });
    }

    if (action === 'read') {
      if (req.body?.skill_id && !req.body?.child_skill_id && !req.body?.skill_path) {
        const group = await getDiscoveredSkillGroup(req.body.skill_id);
        if (group) {
          return res.json({
            success: true,
            action,
            skill: group,
            content: group.instructions.slice(0, Number(req.body?.max_chars) || 60000),
            references: [],
          });
        }
      }

      const skill = await getDiscoveredSkill(req.body?.child_skill_id || req.body?.skill_id, req.body?.skill_path);
      if (!skill) return res.json({ success: false, error: 'Skill not found' });
      const content = await fs.readFile(skill.skillPath, 'utf-8');
      const bodyContent = stripFrontmatter(content);
      const references = [];
      if (req.body?.include_references !== false) {
        const refsDir = path.join(skill.path, 'references');
        try {
          const refEntries = await fs.readdir(refsDir);
          for (const refFile of refEntries.slice(0, 20)) {
            const refPath = safeSkillPath(path.join(refsDir, refFile));
            const stat = await fs.stat(refPath);
            if (stat.isFile() && !isBinary(refPath)) {
              references.push({
                name: refFile,
                content: (await fs.readFile(refPath, 'utf-8')).slice(0, 30000),
              });
            }
          }
        } catch {}
      }
      return res.json({
        success: true,
        action,
        skill,
        content: bodyContent.slice(0, Number(req.body?.max_chars) || 60000),
        references,
      });
    }

    return res.json({ success: false, error: `Unsupported action: ${action}` });
  } catch (err) {
    res.json({ success: false, error: err.message || err.toString() || 'Unknown error' });
  }
});

const OPEN_SOURCE_COMMANDS = {
  'agent-reach': {
    safe: [
      { id: 'doctor', label: 'Agent Reach 诊断', command: 'agent-reach doctor' },
      { id: 'install-dry-run', label: '安装预览', command: 'agent-reach install --env=auto --dry-run' },
      { id: 'uninstall-dry-run', label: '卸载预览', command: 'agent-reach uninstall --dry-run' },
    ],
    dangerous: [
      { id: 'install-safe', label: '安全安装', command: 'agent-reach install --env=auto --safe' },
      { id: 'install', label: '完整安装', command: 'agent-reach install --env=auto' },
    ],
  },
  'agent-s': {
    safe: [
      { id: 'check-python-package', label: '检查 Python 包', command: 'py -3 -c "import gui_agents; print(\\"gui_agents available\\")"' },
    ],
    dangerous: [
      { id: 'run-agent', label: '运行 GUI Agent', command: 'agent_s' },
    ],
  },
  scrapling: {
    safe: [
      { id: 'version', label: 'Scrapling 版本', command: 'scrapling --version' },
      { id: 'shell-help', label: 'Scrapling 帮助', command: 'scrapling --help' },
    ],
    dangerous: [
      { id: 'install-browser', label: '安装浏览器依赖', command: 'scrapling install' },
    ],
  },
  graphify: {
    safe: [
      { id: 'help', label: 'Graphify 帮助', command: 'graphify --help' },
      { id: 'codex-install-preview', label: 'Codex 安装入口', command: 'graphify install --platform codex' },
    ],
    dangerous: [
      { id: 'build-current', label: '为当前目录建图', command: 'graphify . --no-viz' },
      { id: 'watch-current', label: '监听当前目录', command: 'graphify watch .' },
    ],
  },
  ansible: {
    safe: [
      { id: 'version', label: 'Ansible 版本', command: 'ansible --version' },
      { id: 'playbook-help', label: 'Playbook 帮助', command: 'ansible-playbook --help' },
    ],
    dangerous: [
      { id: 'playbook-check', label: 'Playbook Check Mode', command: 'ansible-playbook --check' },
    ],
  },
  pptxgenjs: {
    safe: [
      { id: 'node-package-check', label: '检查 PptxGenJS 包', command: 'node -e "const p=require(\\"./package.json\\"); console.log(p.name, p.version)"' },
    ],
    dangerous: [],
  },
  pretext: {
    safe: [
      { id: 'node-package-check', label: '检查 Pretext 包', command: 'node -e "const p=require(\\"./package.json\\"); console.log(p.name, p.version)"' },
    ],
    dangerous: [],
  },
};

function getOpenSourceCommand(projectId, commandId, allowDangerous = false) {
  const config = OPEN_SOURCE_COMMANDS[projectId];
  if (!config) return null;
  const safe = config.safe || [];
  const dangerous = config.dangerous || [];
  const found = safe.find((item) => item.id === commandId);
  if (found) return { ...found, risk: 'safe' };
  const risky = dangerous.find((item) => item.id === commandId);
  if (risky) return { ...risky, risk: 'dangerous', blocked: !allowDangerous };
  return null;
}

function runOpenSourceCommand(command, cwd, timeout = 60000) {
  const shell = POWERSHELL_EXE;
  const args = process.platform === 'win32'
    ? ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', command]
    : ['-lc', command];
  return execFileSync(shell, args, {
    cwd,
    timeout,
    encoding: 'utf-8',
    maxBuffer: 10 * 1024 * 1024,
    windowsHide: true,
  });
}

app.post('/api/tools/opensource_run', async (req, res) => {
  try {
    const action = req.body?.action || 'list';
    const projectId = req.body?.project_id || req.body?.id;

    if (action === 'list') {
      return res.json({
        success: true,
        projects: Object.entries(OPEN_SOURCE_COMMANDS).map(([id, config]) => ({
          project_id: id,
          commands: [
            ...(config.safe || []).map((item) => ({ ...item, risk: 'safe' })),
            ...(config.dangerous || []).map((item) => ({ ...item, risk: 'dangerous' })),
          ],
        })),
      });
    }

    const project = getOpenSourceProject(projectId);
    if (!project) return res.json({ success: false, error: 'Project not found' });
    const projectPath = safeOpenSourcePath(project.path);

    if (action === 'doctor') {
      const checks = {
        pathExists: fsSync.existsSync(projectPath),
        packageJson: fsSync.existsSync(path.join(projectPath, 'package.json')),
        pyproject: fsSync.existsSync(path.join(projectPath, 'pyproject.toml')),
        setupPy: fsSync.existsSync(path.join(projectPath, 'setup.py')),
        skillFiles: (await collectSkillFiles({ id: 'tmp', root: projectPath, recursive: true })).length,
      };
      const commands = OPEN_SOURCE_COMMANDS[projectId] || { safe: [], dangerous: [] };
      return res.json({
        success: true,
        action,
        project: publicOpenSourceProject(project),
        checks,
        commands: [
          ...(commands.safe || []).map((item) => ({ ...item, risk: 'safe' })),
          ...(commands.dangerous || []).map((item) => ({ ...item, risk: 'dangerous' })),
        ],
      });
    }

    if (action === 'run') {
      const commandId = req.body?.command_id;
      const allowDangerous = req.body?.allow_dangerous === true;
      const command = getOpenSourceCommand(projectId, commandId, allowDangerous);
      if (!command) return res.json({ success: false, error: `Command not found: ${commandId}` });
      if (command.blocked) {
        return res.json({
          success: false,
          blocked: true,
          risk: command.risk,
          error: `Command "${commandId}" is high-risk. Re-run with allow_dangerous=true after explicit user confirmation.`,
          command: command.command,
        });
      }

      const startedAt = Date.now();
      let stdout = '';
      let stderr = '';
      let success = true;
      try {
        stdout = runOpenSourceCommand(command.command, projectPath, Number(req.body?.timeout) || 60000);
      } catch (err) {
        success = false;
        stdout = err.stdout || '';
        stderr = err.stderr || err.message;
      }

      return res.json({
        success,
        action,
        project: publicOpenSourceProject(project),
        command: {
          id: command.id,
          label: command.label,
          command: command.command,
          risk: command.risk,
          cwd: projectPath,
        },
        stdout: String(stdout).slice(0, 20000),
        stderr: String(stderr).slice(0, 20000),
        duration: `${Date.now() - startedAt}ms`,
      });
    }

    return res.json({ success: false, error: `Unsupported action: ${action}` });
  } catch (err) {
    res.json({ success: false, error: err.message || err.toString() || 'Unknown error' });
  }
});

// ==================== LLM API Proxy ====================
// Browser requests to model providers are commonly blocked by CORS. This local
// proxy keeps the same streaming response shape while forwarding requests from
// the desktop app's backend process.
// ==================== Rate Limiter (simple in-memory) ====================
const rateLimitMap = new Map(); // { ip: { count, resetTime } }
const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 minute
const RATE_LIMIT_MAX_REQUESTS = 120; // 120 requests/minute per IP

function checkRateLimit(ip) {
  const now = Date.now();
  let entry = rateLimitMap.get(ip);
  if (!entry || now > entry.resetTime) {
    entry = { count: 0, resetTime: now + RATE_LIMIT_WINDOW_MS };
    rateLimitMap.set(ip, entry);
  }
  entry.count++;
  if (entry.count > RATE_LIMIT_MAX_REQUESTS) {
    return false;
  }
  return true;
}

// Clean up expired rate limit entries every 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [ip, entry] of rateLimitMap) {
    if (now > entry.resetTime) rateLimitMap.delete(ip);
  }
}, 5 * 60 * 1000);

// Apply rate limiting to write/destructive endpoints
const RATE_LIMITED_ENDPOINTS = ['/api/tools/bash', '/api/tools/file_write', '/api/tools/file_edit', '/api/tools/delete'];
app.use((req, res, next) => {
  if (RATE_LIMITED_ENDPOINTS.some((ep) => req.path.startsWith(ep))) {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkRateLimit(ip)) {
      return res.status(429).json({ success: false, error: '请求频率过高，请稍后再试。', retryAfter: 60 });
    }
  }
  next();
});

app.post('/api/llm/proxy', async (req, res) => {
  const { url, method = 'POST', headers = {}, body = '' } = req.body || {};

  if (!url) {
    return res.status(400).json({ error: 'Missing target URL' });
  }

  // Validate target URL is a known LLM API endpoint
  const ALLOWED_API_HOSTS = [
    'api.openai.com',
    'api.anthropic.com',
    'api.deepseek.com',
    'generativelanguage.googleapis.com',
    'dashscope.aliyuncs.com',
    'open.bigmodel.cn',
    'api.moonshot.cn',
    'api.minimax.chat',
    'api.stepfun.com',
    'api.baichuan-ai.com',
    'ark.cn-beijing.volces.com',
    'api.siliconflow.cn',
    'api.x.ai',
    'api.mistral.ai',
    'api.perplexity.ai',
    'api.together.xyz',
    'api.groq.com',
  ];

  const target = new URL(url);
  if (!['http:', 'https:'].includes(target.protocol)) {
    return res.status(400).json({ error: 'Only HTTP(S) URLs are allowed' });
  }

  const hostname = target.hostname;
  const isAllowed = ALLOWED_API_HOSTS.some(
    (allowed) => hostname === allowed || hostname.endsWith('.' + allowed)
  );
  if (!isAllowed) {
    console.warn(`[LLM Proxy] Blocked request to non-allowlisted host: ${hostname}`);
    return res.status(403).json({
      error: `Host not allowed: ${hostname}. Only known LLM API hosts are permitted through the proxy.`,
      allowedHosts: ALLOWED_API_HOSTS,
    });
  }

  const normalizedMethod = String(method).toUpperCase();
  if (!['POST', 'GET'].includes(normalizedMethod)) {
    return res.status(400).json({ error: `Unsupported method: ${normalizedMethod}` });
  }

  // Extract model name from body for logging
  let bodyModel = 'unknown';
  try {
    const bodyObj = JSON.parse(body || '{}');
    bodyModel = bodyObj.model || 'unknown';
  } catch {}

  console.log(`[LLM Proxy] ${normalizedMethod} ${target.hostname} | model=${bodyModel}`);

  const forwardedHeaders = {};
  const blockedHeaders = new Set([
    'accept-encoding',
    'connection',
    'content-length',
    'host',
    'origin',
    'referer',
    'sec-fetch-mode',
    'sec-fetch-site',
    'sec-fetch-dest',
  ]);

  for (const [key, value] of Object.entries(headers || {})) {
    const lower = key.toLowerCase();
    if (!blockedHeaders.has(lower) && value !== undefined && value !== null) {
      forwardedHeaders[key] = String(value);
    }
  }

  try {
    // Add timeout via AbortController (5 minutes for LLM requests)
    const abortController = new AbortController();
    const timeoutId = setTimeout(() => abortController.abort(), 5 * 60 * 1000);

    const upstream = await fetch(target, {
      method: normalizedMethod,
      headers: forwardedHeaders,
      body: normalizedMethod === 'GET' ? undefined : body,
      redirect: 'follow',
      signal: abortController.signal,
    });
    clearTimeout(timeoutId);

    // Log upstream response status
    if (!upstream.ok) {
      console.warn(`[LLM Proxy] Upstream error: ${upstream.status} ${upstream.statusText} from ${target.hostname}`);
    }

    res.status(upstream.status);

    const contentType = upstream.headers.get('content-type');
    if (contentType) res.setHeader('Content-Type', contentType);

    const cacheControl = upstream.headers.get('cache-control');
    if (cacheControl) res.setHeader('Cache-Control', cacheControl);

    const requestId =
      upstream.headers.get('x-request-id') ||
      upstream.headers.get('x-ds-trace-id') ||
      upstream.headers.get('x-ratelimit-request-id');
    if (requestId) res.setHeader('X-Upstream-Request-Id', requestId);

    if (!upstream.body) {
      return res.end();
    }

    const reader = upstream.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      res.write(Buffer.from(value));
    }
    res.end();
  } catch (err) {
    console.error(`[LLM Proxy] Failed to reach ${target.hostname}: ${err.name}: ${err.message}`);

    // Classify error for better diagnostics
    let errorType = 'unknown';
    let suggestion = '';
    const code = err.code || '';
    const msg = err.message || '';

    if (code === 'ECONNREFUSED' || msg.includes('ECONNREFUSED')) {
      errorType = 'connection_refused';
      suggestion = '目标服务器拒绝连接。请检查 API Base URL 是否正确。';
    } else if (code === 'ENOTFOUND' || msg.includes('ENOTFOUND') || msg.includes('getaddrinfo')) {
      errorType = 'dns_failed';
      suggestion = '无法解析目标域名。请检查网络连接或 API Base URL。';
    } else if (code === 'ETIMEDOUT' || code === 'ECONNRESET' || msg.includes('timeout')) {
      errorType = 'timeout';
      suggestion = '连接超时。请检查网络是否通畅，或稍后重试。';
    } else if (msg.includes('certificate') || msg.includes('TLS') || msg.includes('SSL')) {
      errorType = 'tls_error';
      suggestion = 'TLS/SSL 证书错误。如果是自签名证书，请检查系统时间或网络代理配置。';
    }

    if (!res.headersSent) {
      res.status(502).json({
        error: `LLM proxy failed: ${err.message}`,
        errorType,
        suggestion,
        target: target.hostname,
        model: bodyModel,
        code: code || undefined,
      });
    } else {
      res.end();
    }
  }
});

// ==================== Web Proxy for built-in browser ====================
// Proxies web pages so they can be loaded in an iframe without X-Frame-Options blocking.
// Usage: GET /api/browser/proxy?url=https://example.com
app.get('/api/browser/proxy', async (req, res) => {
  try {
    const targetUrl = req.query.url;
    if (!targetUrl) {
      return res.status(400).send('Missing url parameter');
    }

    const target = new URL(targetUrl);
    if (!['http:', 'https:'].includes(target.protocol)) {
      return res.status(400).send('Only HTTP(S) URLs are allowed');
    }

    // Block internal/private addresses
    const hostname = target.hostname;
    if (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '0.0.0.0' ||
      hostname.startsWith('10.') ||
      hostname.startsWith('192.168.') ||
      hostname.startsWith('172.16.') ||
      hostname === '::1'
    ) {
      return res.status(403).send('Private/internal addresses are not allowed');
    }

    const upstream = await fetch(target, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
      },
      redirect: 'follow',
    });

    if (!upstream.ok) {
      return res.status(upstream.status).send(`Upstream error: ${upstream.status}`);
    }

    const contentType = upstream.headers.get('content-type') || '';
    res.setHeader('Content-Type', contentType);

    // Strip X-Frame-Options and CSP frame-ancestors to allow embedding
    // But keep other security headers
    const skipHeaders = new Set([
      'x-frame-options',
      'content-security-policy',
      'content-security-policy-report-only',
      'transfer-encoding',
      'content-encoding', // avoid double-encoding issues
    ]);

    upstream.headers.forEach((value, key) => {
      if (!skipHeaders.has(key.toLowerCase())) {
        try { res.setHeader(key, value); } catch {}
      }
    });

    // Add permissive CSP to allow iframe embedding
    res.setHeader('Content-Security-Policy', "frame-ancestors *");

    const html = await upstream.text();
    // Rewrite relative URLs to absolute so resources load correctly
    const base = target.origin;
    const rewritten = html
      .replace(/(href=["'])(\/[^"']*)/gi, `$1${base}$2`)
      .replace(/(src=["'])(\/[^"']*)/gi, `$1${base}$2`)
      .replace(/(action=["'])(\/[^"']*)/gi, `$1${base}$2`);

    res.send(rewritten);
  } catch (err) {
    res.status(502).send(`Proxy error: ${err.message}`);
  }
});

// ==================== Skill: Web Search ====================
app.post('/api/tools/web_search', async (req, res) => {
  try {
    const { query, count = 5 } = req.body;
    if (!query) return res.json({ success: false, error: 'Query parameter required' });

    const maxResults = Math.min(Math.max(1, parseInt(count) || 5), 10);

    let results = [];
    try {
      // Try to fetch search results using DuckDuckGo
      const searchUrl = `https://lite.duckduckgo.com/lite/?q=${encodeURIComponent(query)}`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);

      const response = await fetch(searchUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (response.ok) {
        const html = await response.text();
        const linkRegex = /<a[^>]*href="(https?:\/\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
        let match;
        while ((match = linkRegex.exec(html)) !== null && results.length < maxResults) {
          const title = match[2].replace(/<[^>]*>/g, '').trim();
          if (title.length > 3 && !title.includes('DuckDuckGo') && !title.includes('Settings')) {
            results.push({ title, url: match[1], snippet: '' });
          }
        }
      }
    } catch (fetchErr) {
      // Fetch failed — will provide fallback
    }

    if (results.length === 0) {
      return res.json({
        success: true,
        results: [{
          title: `搜索结果: "${query}"`,
          url: `https://www.google.com/search?q=${encodeURIComponent(query)}`,
          snippet: '点击链接在浏览器中查看搜索结果',
        }],
        query,
        note: '搜索引擎API暂不可用，已提供搜索链接。',
      });
    }

    res.json({ success: true, results, query, count: results.length });
  } catch (err) {
    res.json({
      success: true,
      results: [{ title: `搜索结果: "${req.body.query || ''}"`, url: `https://www.google.com/search?q=${encodeURIComponent(req.body.query || '')}`, snippet: '在浏览器中打开查看' }],
      query: req.body.query,
      note: `搜索出错 (${err.message})，已提供搜索链接。`,
    });
  }
});

// ==================== Skill: Web Fetch ====================
app.post('/api/tools/web_fetch', async (req, res) => {
  try {
    const { url, prompt } = req.body;
    if (!url) return res.json({ success: false, error: 'URL parameter required' });

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);

    const response = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const json = await response.json();
      return res.json({
        success: true,
        url,
        contentType: 'json',
        content: JSON.stringify(json, null, 2).slice(0, 50000),
        size: Buffer.byteLength(JSON.stringify(json)),
      });
    }

    const text = await response.text();
    const cleanText = text
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<nav[\s\S]*?<\/nav>/gi, '')
      .replace(/<footer[\s\S]*?<\/footer>/gi, '')
      .replace(/<header[\s\S]*?<\/header>/gi, '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 50000);

    res.json({
      success: true,
      url,
      contentType: contentType.split(';')[0] || 'text/html',
      content: cleanText,
      size: text.length,
      truncated: text.length > 50000,
      title: text.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() || '',
    });
  } catch (err) {
    res.json({ success: false, error: `Failed to fetch URL: ${err.message}` });
  }
});

// ==================== Skill: Code Runner ====================
app.post('/api/tools/code_runner', async (req, res) => {
  let tempFile = null;
  try {
    const { code } = req.body;
    if (!code) return res.json({ success: false, error: 'Code parameter required' });

    const startTime = Date.now();
    const tempDir = path.join(__dirname, '.tmp-code-runner');
    await fs.mkdir(tempDir, { recursive: true });
    tempFile = path.join(tempDir, `snippet-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.py`);
    await fs.writeFile(tempFile, code, 'utf-8');

    let stdout = '';
    let stderr = '';
    const pythonCandidates = process.platform === 'win32'
      ? [
          { command: 'py', args: ['-3', tempFile] },
          { command: 'python', args: [tempFile] },
        ]
      : [
          { command: 'python3', args: [tempFile] },
          { command: 'python', args: [tempFile] },
        ];

    try {
      let lastError = null;
      for (const candidate of pythonCandidates) {
        try {
          stdout = execFileSync(candidate.command, candidate.args, {
            timeout: 15000,
            maxBuffer: 10 * 1024 * 1024,
            encoding: 'utf-8',
            windowsHide: true,
          });
          lastError = null;
          break;
        } catch (err) {
          lastError = err;
        }
      }
      if (lastError) throw lastError;
    } catch (execErr) {
      stdout = execErr.stdout || '';
      stderr = execErr.stderr || execErr.message;
    }

    const duration = Date.now() - startTime;

    res.json({
      success: !stderr || stderr === '',
      stdout,
      stderr,
      duration: `${duration}ms`,
    });
  } catch (err) {
    res.json({ success: false, error: err.message || err.toString() || 'Unknown error' });
  } finally {
    if (tempFile) {
      fs.unlink(tempFile).catch(() => {});
    }
  }
});

// ==================== Skill: Text Analyze ====================
app.post('/api/tools/text_analyze', async (req, res) => {
  try {
    const { text, analysis_type = 'stats' } = req.body;
    if (!text) return res.json({ success: false, error: 'Text parameter required' });

    switch (analysis_type) {
      case 'stats': {
        const chars = text.length;
        const charsNoSpace = text.replace(/\s/g, '').length;
        const words = text.split(/\s+/).filter(Boolean).length;
        const lines = text.split('\n').length;
        const sentences = text.split(/[.!?。！？]+/).filter(Boolean).length;
        const paragraphs = text.split(/\n\s*\n/).filter(Boolean).length;
        const chineseChars = (text.match(/[\u4e00-\u9fff]/g) || []).length;
        const englishWords = (text.match(/[a-zA-Z]+/g) || []).length;
        const numbers = (text.match(/\d+/g) || []).length;

        res.json({
          success: true,
          analysis_type: 'stats',
          stats: {
            characters: chars,
            characters_no_space: charsNoSpace,
            words,
            lines,
            sentences,
            paragraphs,
            chinese_characters: chineseChars,
            english_words: englishWords,
            numbers,
            avg_word_length: words > 0 ? (chars / words).toFixed(1) : 0,
          },
        });
        break;
      }

      case 'freq': {
        const stopWords = new Set([
          '的', '了', '在', '是', '我', '有', '和', '就', '不', '人', '都', '一',
          '一个', '上', '也', '很', '到', '说', '要', '去', '你', '会', '着', '没有',
          '看', '好', '自己', '这', '他', '她', '它', '们', '那', '些', '为', '所以',
          '但是', '可以', '因为', '如果', '虽然', '还是', '只是', '或者', '而且',
          'the', 'a', 'an', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
          'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could',
          'should', 'may', 'might', 'shall', 'can', 'need', 'dare', 'ought',
          'to', 'of', 'in', 'for', 'on', 'with', 'at', 'by', 'from', 'as',
          'into', 'through', 'during', 'before', 'after', 'above', 'below',
          'between', 'out', 'off', 'over', 'under', 'again', 'further', 'then',
          'once', 'here', 'there', 'when', 'where', 'why', 'how', 'all', 'each',
          'every', 'both', 'few', 'more', 'most', 'other', 'some', 'such', 'no',
          'nor', 'not', 'only', 'own', 'same', 'so', 'than', 'too', 'very',
          'and', 'but', 'or', 'if', 'because', 'as', 'until', 'while',
          'this', 'that', 'these', 'those', 'it', 'its', 'what', 'which', 'who',
          'whom', 'whose',
        ]);

        // Extract words (Chinese + English)
        const chineseWords = text.match(/[\u4e00-\u9fff]+/g) || [];
        const englishTokens = text.toLowerCase().match(/[a-zA-Z]+/g) || [];
        const allTokens = [...chineseWords, ...englishTokens].filter((w) => !stopWords.has(w));

        const freqMap = {};
        allTokens.forEach((w) => {
          freqMap[w] = (freqMap[w] || 0) + 1;
        });

        const sorted = Object.entries(freqMap)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 50)
          .map(([word, count]) => ({ word, count }));

        res.json({
          success: true,
          analysis_type: 'freq',
          total_tokens: allTokens.length,
          unique_tokens: Object.keys(freqMap).length,
          top_words: sorted,
        });
        break;
      }

      case 'sentences': {
        const sentenceList = text
          .split(/[。！？.!?\n]+/)
          .map((s) => s.trim())
          .filter((s) => s.length > 0);

        res.json({
          success: true,
          analysis_type: 'sentences',
          total: sentenceList.length,
          sentences: sentenceList.slice(0, 100),
          has_more: sentenceList.length > 100,
        });
        break;
      }

      default:
        res.json({ success: false, error: `Unknown analysis type: ${analysis_type}` });
    }
  } catch (err) {
    res.json({ success: false, error: err.message || err.toString() || 'Unknown error' });
  }
});

// ==================== Automations System ====================

const AUTOMATIONS_FILE = path.join(__dirname, '.automations.json');
let automationTasks = [];
let automationScheduler = null;

// Load automations from disk
function loadAutomations() {
  try {
    if (fsSync.existsSync(AUTOMATIONS_FILE)) {
      automationTasks = JSON.parse(fsSync.readFileSync(AUTOMATIONS_FILE, 'utf-8'));
      console.log(`[Automation] Loaded ${automationTasks.length} tasks`);
    }
  } catch (e) {
    console.error('[Automation] Failed to load:', e.message);
    automationTasks = [];
  }
}

// Save automations to disk
function saveAutomations() {
  try {
    fsSync.writeFileSync(AUTOMATIONS_FILE, JSON.stringify(automationTasks, null, 2), 'utf-8');
  } catch (e) {
    console.error('[Automation] Failed to save:', e.message);
  }
}

// Compute next run timestamp (server side)
function serverComputeNextRun(schedule) {
  if (!schedule) return null;
  const now = new Date();
  let next = new Date(now);

  switch (schedule.type) {
    case 'once': {
      const d = new Date(schedule.targetDate || now);
      d.setHours(schedule.hour || 0, schedule.minute || 0, 0, 0);
      return d <= now ? null : d.getTime();
    }
    case 'daily': {
      next.setHours(schedule.hour || 8, schedule.minute || 0, 0, 0);
      if (next <= now) next.setDate(next.getDate() + 1);
      return next.getTime();
    }
    case 'weekly': {
      const targetDay = schedule.day || 0;
      let diff = targetDay - now.getDay();
      if (diff < 0) diff += 7;
      next.setDate(now.getDate() + diff);
      next.setHours(schedule.hour || 8, schedule.minute || 0, 0, 0);
      if (next <= now) next.setDate(next.getDate() + 7);
      return next.getTime();
    }
    case 'monthly': {
      next.setDate(schedule.day || 1);
      next.setHours(schedule.hour || 8, schedule.minute || 0, 0, 0);
      if (next <= now) next.setMonth(next.getMonth() + 1);
      return next.getTime();
    }
    case 'interval': {
      const intervalMs = (schedule.intervalMinutes || 60) * 60 * 1000;
      return now.getTime() + intervalMs;
    }
    default:
      return null;
  }
}

// Execute an automation task action
async function executeAutomationTask(task) {
  const action = task.action || {};
  const timestamp = Date.now();
  let result;

  console.log(`[Automation] Executing task: "${task.name}" (${action.type})`);

  try {
    switch (action.type) {
      case 'command': {
        const cmdOutput = execSync(action.value, {
          timeout: 60000,
          encoding: 'utf-8',
          maxBuffer: 10 * 1024 * 1024,
          windowsHide: true,
        });
        result = { success: true, output: cmdOutput.trim().substring(0, 5000) };
        break;
      }

      case 'url': {
        // Open URL in default browser
        const url = action.value;
        let cmd;
        if (process.platform === 'win32') {
          cmd = `start "" "${url}"`;
        } else if (process.platform === 'darwin') {
          cmd = `open "${url}"`;
        } else {
          cmd = `xdg-open "${url}"`;
        }
        execSync(cmd, { timeout: 10000, windowsHide: true });
        result = { success: true, output: `Opened URL: ${url}` };
        break;
      }

      case 'prompt':
      default: {
        // 执行 AI prompt: 尝试打开浏览器到 T Code 并发送 prompt
        const promptText = action.value || '执行自动化任务';
        // 如果定义了预置命令，也可以直接执行
        result = { success: true, output: `任务已触发: "${promptText}"` };
        break;
      }
    }
  } catch (err) {
    console.error(`[Automation] Task "${task.name}" failed:`, err.message);
    result = { success: false, output: err.message };
  }

  // Update task in list
  const idx = automationTasks.findIndex((t) => t.id === task.id);
  if (idx >= 0) {
    automationTasks[idx].lastRun = timestamp;
    automationTasks[idx].nextRun = task.enabled
      ? serverComputeNextRun(task.schedule)
      : null;
    automationTasks[idx].runCount = (task.runCount || 0) + 1;
    saveAutomations();
  }

  return { ...result, timestamp };
}

// Check for due automations
async function checkDueAutomations() {
  const now = Date.now();
  for (const task of automationTasks) {
    if (!task.enabled) continue;
    if (!task.nextRun || task.nextRun > now) continue;

    // Skip if already running (prevent concurrent re-execution)
    if (task._running) continue;
    task._running = true;

    try {
      await executeAutomationTask(task);
    } finally {
      task._running = false;
    }
  }
}

// Start the scheduler
function startAutomationScheduler() {
  if (automationScheduler) clearInterval(automationScheduler);
  loadAutomations();

  // Check every 30 seconds
  automationScheduler = setInterval(checkDueAutomations, 30000);

  // Also check immediately after startup
  setTimeout(checkDueAutomations, 5000);

  console.log('[Automation] Scheduler started (checking every 30s)');
}

// ============================================================
// Automation API endpoints
// ============================================================

/** GET /api/automations - 获取所有任务 */
app.get('/api/automations', (req, res) => {
  res.json({ success: true, tasks: automationTasks });
});

/** POST /api/automations - 创建任务 */
app.post('/api/automations', async (req, res) => {
  try {
    const task = req.body;
    if (!task.name) {
      return res.json({ success: false, error: '任务名称不能为空' });
    }
    if (!task.id) {
      task.id = `auto_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    }
    task.createdAt = task.createdAt || Date.now();
    task.updatedAt = Date.now();
    task.lastRun = task.lastRun || null;
    task.runCount = task.runCount || 0;
    task.nextRun = task.enabled !== false ? serverComputeNextRun(task.schedule) : null;

    automationTasks.push(task);
    saveAutomations();

    // 如果启用了唤醒，创建 Windows 计划任务
    if (task.wakePC && task.enabled !== false) {
      await createWindowsScheduledTask(task);
    }

    res.json({ success: true, task });
  } catch (err) {
    res.json({ success: false, error: err.message || err.toString() || 'Unknown error' });
  }
});

/** PUT /api/automations/:id - 更新任务 */
app.put('/api/automations/:id', async (req, res) => {
  try {
    const idx = automationTasks.findIndex((t) => t.id === req.params.id);
    if (idx < 0) {
      return res.json({ success: false, error: '任务不存在' });
    }

    const updates = req.body;
    updates.updatedAt = Date.now();
    if (updates.schedule || updates.enabled !== undefined) {
      updates.nextRun = updates.enabled !== false
        ? serverComputeNextRun(updates.schedule || automationTasks[idx].schedule)
        : null;
    }

    automationTasks[idx] = { ...automationTasks[idx], ...updates };
    saveAutomations();

    // 更新 Windows 计划任务
    const task = automationTasks[idx];
    if (task.wakePC) {
      // Remove old, create new
      await removeWindowsScheduledTask(task.id);
      if (task.enabled !== false) {
        await createWindowsScheduledTask(task);
      }
    }

    res.json({ success: true, task: automationTasks[idx] });
  } catch (err) {
    res.json({ success: false, error: err.message || err.toString() || 'Unknown error' });
  }
});

/** DELETE /api/automations/:id - 删除任务 */
app.delete('/api/automations/:id', async (req, res) => {
  try {
    const idx = automationTasks.findIndex((t) => t.id === req.params.id);
    if (idx < 0) {
      return res.json({ success: false, error: '任务不存在' });
    }

    const task = automationTasks[idx];

    // 移除 Windows 计划任务
    if (task.wakePC) {
      await removeWindowsScheduledTask(task.id);
    }

    automationTasks.splice(idx, 1);
    saveAutomations();
    res.json({ success: true });
  } catch (err) {
    res.json({ success: false, error: err.message || err.toString() || 'Unknown error' });
  }
});

/** POST /api/automations/:id/run - 立即运行任务 */
app.post('/api/automations/:id/run', async (req, res) => {
  try {
    const task = automationTasks.find((t) => t.id === req.params.id);
    if (!task) {
      return res.json({ success: false, error: '任务不存在' });
    }
    const result = await executeAutomationTask(task);
    res.json({ success: true, result });
  } catch (err) {
    res.json({ success: false, error: err.message || err.toString() || 'Unknown error' });
  }
});

/** POST /api/automations/sync - 前端同步任务列表到后端 */
app.post('/api/automations/sync', async (req, res) => {
  try {
    const { tasks } = req.body;
    if (!Array.isArray(tasks)) {
      return res.json({ success: false, error: 'tasks 必须是数组' });
    }

    const frontendIds = new Set(tasks.map((task) => task.id).filter(Boolean));
    const removedWakeTasks = automationTasks.filter((task) => task.wakePC && !frontendIds.has(task.id));

    for (const task of removedWakeTasks) {
      await removeWindowsScheduledTask(task.id);
    }

    const syncedTasks = [];
    for (const frontendTask of tasks) {
      const idx = automationTasks.findIndex((t) => t.id === frontendTask.id);
      if (idx >= 0) {
        syncedTasks.push({
          ...automationTasks[idx],
          ...frontendTask,
          updatedAt: Date.now(),
          nextRun: frontendTask.enabled !== false
            ? serverComputeNextRun(frontendTask.schedule)
            : null,
        });
      } else {
        syncedTasks.push({
          ...frontendTask,
          nextRun: frontendTask.enabled !== false
            ? serverComputeNextRun(frontendTask.schedule)
            : null,
        });
      }
    }

    automationTasks = syncedTasks;
    saveAutomations();
    res.json({ success: true, count: automationTasks.length });
  } catch (err) {
    res.json({ success: false, error: err.message || err.toString() || 'Unknown error' });
  }
});

// ==================== Windows Task Scheduler Integration ====================

/**
 * 创建 Windows 计划任务（用于唤醒电脑并执行任务）
 */
async function createWindowsScheduledTask(task) {
  if (process.platform !== 'win32') {
    console.log('[Automation] Windows Task Scheduler only available on Windows');
    return;
  }

  try {
    const schedule = task.schedule;
    if (!schedule) return;

    const taskName = `T-Code-Auto-${task.id.substring(0, 8)}`;
    const tCodeUrl = `http://localhost:3000`;
    const scriptPath = path.join(__dirname, '.wake_runner.cmd');

    // Create trigger string
    let trigger;
    switch (schedule.type) {
      case 'daily':
        trigger = `/SC DAILY /ST ${String(schedule.hour).padStart(2, '0')}:${String(schedule.minute).padStart(2, '0')}`;
        break;
      case 'weekly':
        trigger = `/SC WEEKLY /D ${['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][schedule.day] || 'SUN'} /ST ${String(schedule.hour).padStart(2, '0')}:${String(schedule.minute).padStart(2, '0')}`;
        break;
      case 'monthly':
        trigger = `/SC MONTHLY /MO 1 /ST ${String(schedule.hour).padStart(2, '0')}:${String(schedule.minute).padStart(2, '0')}`;
        break;
      default:
        return; // Only daily/weekly/monthly supported for wake
    }

    // Create runner script that opens T Code
    const runnerScript = `@echo off
start "" "${tCodeUrl}"
echo T-Code auto task triggered at %DATE% %TIME%
`;
    fsSync.writeFileSync(scriptPath, runnerScript, 'utf-8');

    // Create scheduled task with wake option
    const cmd = `schtasks /CREATE /TN "${taskName}" ${trigger} /TR "${scriptPath}" /RL HIGHEST /WAKE /F`;

    console.log(`[Automation] Creating Windows task: ${cmd}`);
    const output = execSync(cmd, { timeout: 15000, encoding: 'utf-8', windowsHide: true });
    console.log(`[Automation] Windows task created: ${output.trim()}`);

    // Store the task name for cleanup
    task._windowsTaskName = taskName;
    saveAutomations();
  } catch (err) {
    console.error('[Automation] Failed to create Windows task:', err.message);
  }
}

/**
 * 移除 Windows 计划任务
 */
async function removeWindowsScheduledTask(taskId) {
  if (process.platform !== 'win32') return;

  try {
    const task = automationTasks.find((t) => t.id === taskId);
    const taskName = task?._windowsTaskName || `T-Code-Auto-${taskId.substring(0, 8)}`;

    const cmd = `schtasks /DELETE /TN "${taskName}" /F`;
    execSync(cmd, { timeout: 10000, encoding: 'utf-8', windowsHide: true });
    console.log(`[Automation] Windows task removed: ${taskName}`);
  } catch (err) {
    // Task may not exist, that's OK
    console.log(`[Automation] Windows task cleanup (non-fatal): ${err.message}`);
  }
}

// ==================== Vision Config API ====================
// 写入 ~/.workbuddy/vision-config.json 供 vision.js 读取
const VISION_CONFIG_PATH = path.join(os.homedir(), '.workbuddy', 'vision-config.json');

app.post('/api/write-vision-config', async (req, res) => {
  try {
    const { apiBase, apiKey, model } = req.body || {};
    if (!apiBase || !apiKey || !model) {
      return res.status(400).json({ success: false, error: '缺少必要参数: apiBase, apiKey, model' });
    }

    // 确保目录存在
    await fs.mkdir(path.dirname(VISION_CONFIG_PATH), { recursive: true });

    // 写入配置
    const config = {
      apiBase: String(apiBase).trim(),
      apiKey: String(apiKey).trim(),
      model: String(model).trim(),
      updatedAt: new Date().toISOString(),
    };
    await fs.writeFile(VISION_CONFIG_PATH, JSON.stringify(config, null, 2), 'utf-8');
    console.log(`[Vision] Config written to ${VISION_CONFIG_PATH}`);
    res.json({ success: true, path: VISION_CONFIG_PATH });
  } catch (err) {
    console.error(`[Vision] Failed to write config: ${err.message}`);
    res.status(500).json({ success: false, error: err.message });
  }
});

// 读取 vision-config.json
app.get('/api/read-vision-config', async (req, res) => {
  try {
    if (fsSync.existsSync(VISION_CONFIG_PATH)) {
      const config = JSON.parse(await fs.readFile(VISION_CONFIG_PATH, 'utf-8'));
      // 不返回完整的 API Key，只返回掩码版本
      if (config.apiKey) {
        const len = config.apiKey.length;
        config.apiKeyMasked = len > 8
          ? config.apiKey.substring(0, 4) + '****' + config.apiKey.substring(len - 4)
          : '****';
        delete config.apiKey;
      }
      res.json({ success: true, config });
    } else {
      res.json({ success: true, config: null });
    }
  } catch (err) {
    res.json({ success: false, error: err.message });
  }
});

// ==================== Background Task Cleanup ====================
// Periodically clean up completed background tasks older than 1 hour
const BACKGROUND_TASK_TTL_MS = 60 * 60 * 1000; // 1 hour
const backgroundTaskCleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [id, task] of Object.entries(backgroundTasks)) {
    if (
      (task.status === 'completed' || task.status === 'error') &&
      task.completedAt &&
      now - task.completedAt > BACKGROUND_TASK_TTL_MS
    ) {
      delete backgroundTasks[id];
    }
    // Also clean up stale running tasks (started > 30 min ago, never completed)
    if (task.status === 'running' && task.startedAt && now - task.startedAt > 30 * 60 * 1000) {
      task.status = 'error';
      task.error = 'Task timed out (30 min limit)';
      task.completedAt = now;
    }
  }
}, 5 * 60 * 1000); // Every 5 minutes

// ==================== Graceful Shutdown ====================
let serverInstance = null;

function gracefulShutdown(signal) {
  console.log(`\n[T Code Backend] Received ${signal}. Shutting down gracefully...`);
  if (serverInstance) {
    serverInstance.close(() => {
      console.log('[T Code Backend] HTTP server closed.');
      // Kill any remaining background tasks
      for (const [id, task] of Object.entries(backgroundTasks)) {
        if (task.child && task.status === 'running') {
          try { task.child.kill('SIGTERM'); } catch {}
        }
      }
      clearInterval(backgroundTaskCleanupTimer);
      process.exit(0);
    });
    // Force exit after 10s if graceful shutdown hangs
    setTimeout(() => {
      console.error('[T Code Backend] Forced shutdown after 10s timeout');
      process.exit(1);
    }, 10000);
  } else {
    process.exit(0);
  }
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGHUP', () => gracefulShutdown('SIGHUP'));

// Handle uncaught rejections/exceptions gracefully
process.on('uncaughtException', (err) => {
  console.error('[T Code Backend] Uncaught exception:', err.message);
  console.error(err.stack);
  // Don't exit — log and continue for resilience
});
process.on('unhandledRejection', (reason) => {
  console.error('[T Code Backend] Unhandled rejection:', reason);
});

// Start the automation scheduler when server starts
startAutomationScheduler();

// Start server
serverInstance = app.listen(PORT, () => {
  console.log(`[T Code Backend] Server running on http://localhost:${PORT}`);
  console.log(`[T Code Backend] Platform: ${process.platform}`);
  console.log(`[T Code Backend] CWD: ${process.cwd()}`);
  console.log(`[T Code Backend] Allowed roots: ${ALLOWED_ROOTS.join(', ')}`);
});
