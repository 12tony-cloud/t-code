/**
 * T Code Tool Registry
 * Pattern ported from @anthropic-ai/claude-code 2.1.88 (src/Tool.ts + src/tools.ts)
 * Supports buildTool() factory, deferred tools, and tool search.
 * All tools communicate through the T Code Backend Server (port 3001).
 */

// ==================== Tool Factory ====================

import { useChatStore } from '../stores/chatStore.js';

/**
 * Define a tool with default values filled in.
 * Pattern ported from claude-code src/Tool.ts buildTool()
 */
const TOOL_DEFAULTS = {
  isEnabled: () => true,
  isReadOnly: () => false,
  isConcurrencySafe: () => false,
  shouldDefer: false,
};

export function buildTool(def) {
  return {
    ...TOOL_DEFAULTS,
    ...def,
  };
}

// ==================== Core Tool Definitions ====================

export const TOOLS = {
  file_read: buildTool({
    name: 'file_read',
    description: 'Read the contents of a file or list directory entries',
    inputSchema: {
      type: 'object',
      properties: {
        file_path: { type: 'string', description: 'Absolute path to the file or directory to read' },
      },
      required: ['file_path'],
    },
    isReadOnly: () => true,
  }),

  file_write: buildTool({
    name: 'file_write',
    description: 'Create a new file or overwrite an existing file with new content',
    inputSchema: {
      type: 'object',
      properties: {
        file_path: { type: 'string', description: 'Absolute path where to write the file' },
        content: { type: 'string', description: 'Content to write to the file' },
      },
      required: ['file_path', 'content'],
    },
  }),

  file_edit: buildTool({
    name: 'file_edit',
    description: 'Edit a file by replacing text using exact string matching. Use replace_all=true to replace all occurrences.',
    inputSchema: {
      type: 'object',
      properties: {
        file_path: { type: 'string', description: 'Absolute path to the file to edit' },
        old_string: { type: 'string', description: 'Text to search for (must match exactly)' },
        new_string: { type: 'string', description: 'Text to replace with' },
        replace_all: { type: 'boolean', description: 'Replace all occurrences (default: false)' },
      },
      required: ['file_path', 'old_string', 'new_string'],
    },
    isDestructive: () => true,
  }),

  bash: buildTool({
    name: 'bash',
    description: 'Execute a shell command. Returns stdout, stderr, and exit code. Use run_in_background for long-running commands.',
    inputSchema: {
      type: 'object',
      properties: {
        command: { type: 'string', description: 'Shell command to execute' },
        cwd: { type: 'string', description: 'Working directory for the command (optional)' },
        description: { type: 'string', description: 'Brief description of what this command does (shown to user)' },
        run_in_background: { type: 'boolean', description: 'Run command in background. Use task_output tool to check results.' },
        timeout: { type: 'number', description: 'Timeout in milliseconds (max 600000, default 120000)' },
      },
      required: ['command'],
    },
    isDestructive: () => true,
  }),

  glob: buildTool({
    name: 'glob',
    description: 'Search for files matching a pattern. Returns relative file paths',
    inputSchema: {
      type: 'object',
      properties: {
        pattern: { type: 'string', description: 'File pattern to match (e.g., "*.js", "src/**/*.ts")' },
        directory: { type: 'string', description: 'Directory to start search from (default: current)' },
      },
      required: ['pattern'],
    },
    isReadOnly: () => true,
  }),

  grep: buildTool({
    name: 'grep',
    description: 'Search for text patterns within files. Case-insensitive',
    inputSchema: {
      type: 'object',
      properties: {
        pattern: { type: 'string', description: 'Text pattern to search for' },
        directory: { type: 'string', description: 'Directory to search (optional)' },
      },
      required: ['pattern'],
    },
    isReadOnly: () => true,
  }),

  tree: buildTool({
    name: 'tree',
    description: 'Get a directory tree structure. Returns nested file/directory listing',
    inputSchema: {
      type: 'object',
      properties: {
        directory: { type: 'string', description: 'Directory to tree (default: current)' },
      },
    },
    isReadOnly: () => true,
  }),

  mkdir: buildTool({
    name: 'mkdir',
    description: 'Create a new directory including parent directories if needed',
    inputSchema: {
      type: 'object',
      properties: {
        directory_path: { type: 'string', description: 'Absolute path for the new directory' },
      },
      required: ['directory_path'],
    },
  }),

  touch: buildTool({
    name: 'touch',
    description: 'Create an empty file (like Unix touch). Does nothing if file already exists.',
    inputSchema: {
      type: 'object',
      properties: {
        file_path: { type: 'string', description: 'Absolute path where to create the file' },
      },
      required: ['file_path'],
    },
  }),

  delete: buildTool({
    name: 'delete',
    description: 'Delete a file or directory (recursively). Use with caution.',
    inputSchema: {
      type: 'object',
      properties: {
        target_path: { type: 'string', description: 'Absolute path to the file or directory to delete' },
      },
      required: ['target_path'],
    },
    isDestructive: () => true,
  }),

  rename: buildTool({
    name: 'rename',
    description: 'Rename or move a file/directory. Creates parent directories of the new path if needed.',
    inputSchema: {
      type: 'object',
      properties: {
        old_path: { type: 'string', description: 'Current absolute path' },
        new_path: { type: 'string', description: 'New absolute path' },
      },
      required: ['old_path', 'new_path'],
    },
  }),

  ls: buildTool({
    name: 'ls',
    description: 'List files and directories in a directory (flat, non-recursive). Returns name, type, and path for each entry.',
    inputSchema: {
      type: 'object',
      properties: {
        directory: { type: 'string', description: 'Directory to list (default: current working directory)' },
      },
    },
    isReadOnly: () => true,
  }),

  extract_document: buildTool({
    name: 'extract_document',
    description: 'Extract readable text from Office documents (.docx, .xlsx, .pptx) and PDF files. Accepts a file path or base64-encoded content.',
    inputSchema: {
      type: 'object',
      properties: {
        file_path: { type: 'string', description: 'Absolute path to the document file' },
        base64_content: { type: 'string', description: 'Base64-encoded file content (alternative to file_path)' },
      },
    },
    isReadOnly: () => true,
  }),

  memory_read: buildTool({
    name: 'memory_read',
    description: 'Read the T Code memory files. Use to recall user preferences, project context, and past decisions across sessions.',
    inputSchema: {
      type: 'object',
      properties: {
        file: { 
          type: 'string', 
          description: 'Memory file to read: "daily" for today log, "recent" for recent days, or "longterm" for MEMORY.md' 
        },
      },
    },
    isReadOnly: () => true,
  }),

  memory_write: buildTool({
    name: 'memory_write',
    description: 'Write to T Code long-term memory (MEMORY.md). Use to persist user preferences, project conventions, or decisions for future sessions.',
    inputSchema: {
      type: 'object',
      properties: {
        content: { type: 'string', description: 'Content to append to MEMORY.md' },
        section: { type: 'string', description: 'Optional section title to update' },
      },
      required: ['content'],
    },
  }),

  task_output: buildTool({
    name: 'task_output',
    description: 'Read the output of a background task started with run_in_background',
    inputSchema: {
      type: 'object',
      properties: {
        task_id: { type: 'string', description: 'The background task ID to read output from' },
        block: { type: 'boolean', description: 'Wait for task completion if still running (default: false)' },
        timeout: { type: 'number', description: 'Max time to wait when blocking (ms, default: 30000)' },
      },
      required: ['task_id'],
    },
    isReadOnly: () => true,
  }),

  export_conversation: buildTool({
    name: 'export_conversation',
    description: 'Export the current conversation to a file or return as text',
    inputSchema: {
      type: 'object',
      properties: {
        format: { type: 'string', description: 'Export format: "markdown" or "json"' },
        file_path: { type: 'string', description: 'Optional path to save the export file' },
      },
      required: ['format'],
    },
    isReadOnly: () => true,
  }),

  connector_open: buildTool({
    name: 'connector_open',
    description: 'Open or connect to a configured web/app connector. Supports built-in connector_id values such as qq-mail, tencent-docs, tencent-meeting, github, notion, or a direct url/app_path.',
    inputSchema: {
      type: 'object',
      properties: {
        connector_id: { type: 'string', description: 'Optional built-in connector id to open' },
        name: { type: 'string', description: 'Optional display name for the connector' },
        url: { type: 'string', description: 'Optional HTTP(S) URL to open in the default browser' },
        app_path: { type: 'string', description: 'Optional absolute local application/file path to launch' },
      },
    },
    isDestructive: () => false,
  }),

  opensource_project: buildTool({
    name: 'opensource_project',
    description: 'Search, describe, or open local open-source projects. Use this to reuse project capabilities such as Agent Reach, Agent S, Cognee, Scrapling, Graphify, Ansible, PptxGenJS, Pretext, and skill libraries.',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          description: 'Action to perform: "search", "list", "describe", or "open"',
        },
        query: {
          type: 'string',
          description: 'Search query for project name, category, function, stack, or keyword',
        },
        category: {
          type: 'string',
          description: 'Optional category filter such as internet-access, computer-use, web-scraping, memory-knowledge, academic, frontend-ui, document-generation',
        },
        project_id: {
          type: 'string',
          description: 'Project id for describe/open, e.g. agent-reach, agent-s, cognee, scrapling, graphify, ansible, pptxgenjs, pretext',
        },
        include_readme: {
          type: 'boolean',
          description: 'For describe, include the README content (default true)',
        },
      },
    },
    isReadOnly: (args = {}) => args.action !== 'open',
  }),

  opensource_skill: buildTool({
    name: 'opensource_skill',
    description: 'Search and read grouped skill capabilities imported from local open-source projects and WorkBuddy skills. Search/list returns project/function groups; read a group for its function summary, or pass child_skill_id to temporarily read a specific underlying SKILL.md only when needed.',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          description: 'Action to perform: "search", "list", or "read"',
        },
        query: {
          type: 'string',
          description: 'Search query for skill name, description, project, or path',
        },
        project_id: {
          type: 'string',
          description: 'Optional project id filter, e.g. agent-reach, agent-s, scrapling, graphify, academic-research-skills, claude-obsidian-skills, everything-claude-code, ui-ux-pro-max',
        },
        source: {
          type: 'string',
          description: 'Optional source filter: "opensource" or "workbuddy"',
        },
        skill_id: {
          type: 'string',
          description: 'Skill group id returned by search/list, or raw skill id when raw=true',
        },
        child_skill_id: {
          type: 'string',
          description: 'Optional concrete child skill id inside a group. Use this to temporarily read a specific SKILL.md for PDF/PPT/video/scraping/tool capabilities when the task needs it.',
        },
        skill_path: {
          type: 'string',
          description: 'Optional absolute path to a SKILL.md file under allowed skill roots',
        },
        raw: {
          type: 'boolean',
          description: 'For search/list, return raw underlying SKILL.md entries instead of grouped skill packages (default false)',
        },
        include_references: {
          type: 'boolean',
          description: 'For read, include files from references/ when present (default true)',
        },
        max_results: {
          type: 'number',
          description: 'Maximum search/list results to return (1-200, default 50)',
        },
        max_chars: {
          type: 'number',
          description: 'Maximum characters of skill content to return on read (default 60000)',
        },
      },
    },
    isReadOnly: () => true,
  }),

  opensource_run: buildTool({
    name: 'opensource_run',
    description: 'Run controlled adapters for local open-source project capabilities. Supports listing available commands, doctor checks, and safe command execution for Agent Reach, Agent S, Scrapling, Graphify, Ansible, PptxGenJS, and Pretext. High-risk commands require explicit allow_dangerous=true.',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          description: 'Action to perform: "list", "doctor", or "run"',
        },
        project_id: {
          type: 'string',
          description: 'Project id such as agent-reach, agent-s, scrapling, graphify, ansible, pptxgenjs, pretext',
        },
        command_id: {
          type: 'string',
          description: 'Command id returned by list/doctor, e.g. doctor, version, help, install-dry-run',
        },
        allow_dangerous: {
          type: 'boolean',
          description: 'Set true only after explicit user confirmation for dangerous commands that can install, automate GUI, watch files, or touch external systems',
        },
        timeout: {
          type: 'number',
          description: 'Timeout in milliseconds for command execution (default 60000)',
        },
      },
    },
    isReadOnly: (args = {}) => args.action !== 'run',
    isDestructive: (args = {}) => args.action === 'run' && args.allow_dangerous === true,
  }),
};

/** All tool names */
export const TOOL_NAMES = Object.keys(TOOLS);

// ==================== Tool Search / Deferred Tools ====================

/**
 * Determine if a tool is deferred (not loaded eagerly).
 * Pattern ported from claude-code src/tools/ToolSearchTool/prompt.ts
 */
export function isDeferredTool(tool) {
  return tool.shouldDefer === true && !tool.alwaysLoad;
}

/**
 * Get the eagerly-loaded (non-deferred) tools from a tools object.
 * These become the active tool set sent to the AI.
 */
export function getEagerTools(toolsObj) {
  const eager = {};
  for (const [name, tool] of Object.entries(toolsObj)) {
    if (!isDeferredTool(tool)) {
      eager[name] = tool;
    }
  }
  return eager;
}

/**
 * Get deferred tools (loaded on demand via search).
 */
export function getDeferredTools(toolsObj) {
  const deferred = {};
  for (const [name, tool] of Object.entries(toolsObj)) {
    if (isDeferredTool(tool)) {
      deferred[name] = tool;
    }
  }
  return deferred;
}

// ==================== Tool Search Implementation ====================

/**
 * Search tools by name, alias, or keyword.
 * Pattern ported from claude-code ToolSearchTool.
 */
export function searchTools(query, toolsObj, maxResults = 5) {
  const queryLower = query.toLowerCase().trim();

  // Direct match by name
  if (toolsObj[queryLower]) {
    return [queryLower];
  }

  // Select: prefix — exact tool names
  const selectMatch = queryLower.match(/^select:(.+)$/i);
  if (selectMatch) {
    return selectMatch[1]
      .split(',')
      .map((s) => s.trim())
      .filter((n) => toolsObj[n])
      .slice(0, maxResults);
  }

  // Keyword-based fuzzy search
  const queryTerms = queryLower.split(/\s+/).filter((t) => t.length > 0);
  const scored = [];

  for (const [name, tool] of Object.entries(toolsObj)) {
    let score = 0;
    const nameLower = name.toLowerCase();
    const descLower = (tool.description || '').toLowerCase();

    for (const term of queryTerms) {
      // Exact name match
      if (nameLower === term) { score += 10; continue; }
      // Partial name match
      if (nameLower.includes(term)) { score += 5; }
      // Word boundary name match
      if (new RegExp(`\\b${escapeRegex(term)}\\b`).test(nameLower)) { score += 3; }
      // Description match
      if (descLower.includes(term)) { score += 2; }
      // Name starts with term
      if (nameLower.startsWith(term)) { score += 4; }
    }

    if (score > 0) {
      scored.push({ name, score });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, maxResults)
    .map((item) => item.name);
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// ==================== Skill Integration ====================

/**
 * Merge built-in tools with skill tools.
 * Skill tools are marked as deferred by default.
 * @param {Array} skillTools - Array of skill tool definitions from skillsStore
 * @returns {Object} Merged tools object
 */
export function getAllTools(skillTools = []) {
  const merged = { ...TOOLS };
  skillTools.forEach((t) => {
    // Skill tools should be deferred — search first, then load
    merged[t.name] = buildTool({
      ...t,
      shouldDefer: t.shouldDefer !== false, // Default to deferred for skills
      isReadOnly: () => t.isReadOnly ?? false,
    });
  });
  return merged;
}

/**
 * Get all tool names including from enabled skills.
 */
export function getAllToolNames(skillTools = []) {
  return Object.keys(getAllTools(skillTools));
}

/**
 * Build formatted tool descriptions for the AI system prompt.
 * @param {Object} toolsObj - Tools to describe
 * @param {Object} deferredObj - Optional deferred tools to mention
 */
export function getAllToolDescriptions(skillTools = []) {
  const all = getAllTools(skillTools);
  const eager = getEagerTools(all);
  return Object.entries(eager)
    .map(([name, tool]) => {
      const schema = tool.inputSchema;
      const params = schema.required
        ? `Required: ${schema.required.join(', ')}`
        : 'No required params';
      return `- ${name}: ${tool.description}\n  Parameters: ${params}\n  Schema: ${JSON.stringify(schema)}`;
    })
    .join('\n\n');
}

/**
 * Build deferred tools list for system prompt reference.
 * Returns null if no deferred tools exist.
 */
export function getDeferredToolList(skillTools = []) {
  const all = getAllTools(skillTools);
  const deferred = getDeferredTools(all);
  const names = Object.keys(deferred);
  if (names.length === 0) return null;
  return names.map((n) => `- \`${n}\`: ${deferred[n].description}`).join('\n');
}

// ==================== Security Validation ====================

/** Tools that can modify state or execute code — require extra scrutiny */
const DESTRUCTIVE_TOOL_NAMES = new Set(['bash', 'file_write', 'file_edit', 'mkdir']);
const MAX_BASH_TIMEOUT_MS = 600000;
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

/**
 * Validate and sanitize tool arguments before forwarding to backend.
 * Returns { valid, sanitizedArgs, warning } or throws for critical violations.
 */
function validateToolArgs(toolName, args) {
  if (!args || typeof args !== 'object') return { valid: true, sanitizedArgs: args || {} };

  const sanitized = { ...args };

  // Bash-specific validations
  if (toolName === 'bash') {
    const cmd = String(sanitized.command || '');
    if (!cmd.trim()) return { valid: false, sanitizedArgs: args, reason: '空命令' };
    // Cap timeout to prevent indefinite execution
    if (sanitized.timeout && Number(sanitized.timeout) > MAX_BASH_TIMEOUT_MS) {
      sanitized.timeout = MAX_BASH_TIMEOUT_MS;
    }
    // Warn about potentially dangerous patterns (logged but not blocked — mode-dependent)
    // Use RegExp constructor to avoid Rolldown parser issues with escape sequences
    const dangerousPatterns = [
      /rm\s+-rf\s+\/|rm\s+-rf\s+\.\./,
      /mkfs/,
      new RegExp('format\\s+c:|format\\s+d:', 'i'),
      new RegExp('>\\s*\\/dev\\/sd'),
      /shutdown/i,
    ];
    const match = dangerousPatterns.find(p => p.test(cmd));
    if (match) {
      console.warn(`[Security] bash command matches dangerous pattern: ${match.source}`);
      sanitized._securityWarning = `检测到高危命令模式: ${match.source}`;
    }
  }

  // File operation path traversal protection
  if (['file_read', 'file_write', 'file_edit'].includes(toolName) && sanitized.file_path) {
    const path = String(sanitized.file_path);
    // Block obvious traversal attempts
    if (path.includes('..') || path.includes('\0')) {
      throw new Error(`[Security] 路径遍历攻击已阻止: ${path}`);
    }
    // Normalize repeated slashes
    sanitized.file_path = path.replace(/\/+/g, '/');
  }

  // file_write content size check
  if (toolName === 'file_write' && sanitized.content) {
    if (typeof sanitized.content === 'string' && sanitized.content.length > MAX_FILE_SIZE_BYTES) {
      throw new Error(`[Security] 写入内容过大: ${sanitized.content.length} bytes (上限 ${MAX_FILE_SIZE_BYTES})`);
    }
  }

  return { valid: true, sanitizedArgs: sanitized };
}

// ==================== Tool Execution Client ====================

const BACKEND_URL = '/api';

export async function callTool(toolName, args) {
  const startTime = Date.now();

  try {
    // === Security Gate: validate all inputs before reaching backend ===
    const validation = validateToolArgs(toolName, args);
    if (!validation.valid) {
      return {
        success: false,
        toolName,
        args,
        error: `[安全验证失败] ${validation.reason || '参数验证未通过'}`,
        duration: Date.now() - startTime,
        timestamp: Date.now(),
      };
    }

    // Locally-handled tools (no backend needed)
    if (toolName === 'memory_read') {
      return await handleMemoryRead(validation.sanitizedArgs);
    }
    if (toolName === 'memory_write') {
      return await handleMemoryWrite(validation.sanitizedArgs);
    }
    if (toolName === 'export_conversation') {
      return await handleExportConversation(validation.sanitizedArgs);
    }

    const response = await fetch(`${BACKEND_URL}/tools/${toolName}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validation.sanitizedArgs),
    });

    const result = await response.json();
    const duration = Date.now() - startTime;

    return {
      success: result.success !== false,
      toolName,
      args,
      result,
      duration,
      timestamp: Date.now(),
    };
  } catch (err) {
    return {
      success: false,
      toolName,
      args,
      error: err.message || err.toString() || 'Unknown error',
      duration: Date.now() - startTime,
      timestamp: Date.now(),
    };
  }
}

/**
 * Handle memory_read locally
 */
async function handleMemoryRead(args) {
  const memDir = '.workbuddy/memory/';
  let content = '';

  switch (args.file) {
    case 'daily': {
      const today = new Date().toISOString().split('T')[0];
      try {
        const resp = await fetch(`/api/tools/file_read`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ file_path: `${memDir}${today}.md` }),
        });
        const d = await resp.json();
        content = d.content || '(empty)';
      } catch { content = `今天尚无日志 (${new Date().toISOString().split('T')[0]})`; }
      break;
    }
    case 'recent': {
      try {
        const resp = await fetch(`/api/tools/bash`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            command: `Get-ChildItem -Path '${memDir}' -Filter *.md -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 3 -ExpandProperty FullName`,
          }),
        });
        const d = await resp.json();
        const files = (d.stdout || '').trim().split(/\r?\n/).filter(Boolean);
        for (const f of files.slice(0, 3)) {
          try {
            const fr = await fetch(`/api/tools/file_read`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ file_path: f }),
            });
            const fd = await fr.json();
            content += `\n=== ${f} ===\n${fd.content || ''}`;
          } catch { /* skip */ }
        }
      } catch { content = '无法读取最近日志'; }
      break;
    }
    case 'longterm': {
      try {
        const resp = await fetch(`/api/tools/file_read`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ file_path: `${memDir}MEMORY.md` }),
        });
        const d = await resp.json();
        content = d.content || '(empty - no long-term memory yet)';
      } catch { content = '(尚无 MEMORY.md)'; }
      break;
    }
    default: {
      // Try as a path — validate to prevent traversal
      const requestedFile = String(args.file || `${memDir}MEMORY.md`);
      if (requestedFile.includes('..') || requestedFile.includes('\0')) {
        return {
          success: false,
          toolName: 'memory_read',
          args,
          result: { content: '[安全警告] 路径包含非法字符，访问已拒绝' },
          duration: 0,
          timestamp: Date.now(),
        };
      }
      try {
        const resp = await fetch(`/api/tools/file_read`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ file_path: args.file || `${memDir}MEMORY.md` }),
        });
        const d = await resp.json();
        content = d.content || `File: ${args.file || memDir + 'MEMORY.md'} (empty)`;
      } catch { content = '未找到指定记忆文件'; }
    }
  }

  return {
    success: true,
    toolName: 'memory_read',
    args,
    result: { content },
    duration: 0,
    timestamp: Date.now(),
  };
}

/**
 * Handle memory_write locally - append to MEMORY.md
 */
async function handleMemoryWrite(args) {
  const memDir = '.workbuddy/memory/';
  const memPath = `${memDir}MEMORY.md`;
  
  try {
    const section = args.section ? `\n## ${args.section}\n` : '\n';

    let existing = '';
    try {
      const readResp = await fetch(`/api/tools/file_read`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ file_path: memPath }),
      });
      const readResult = await readResp.json();
      existing = readResult.success === false ? '# MEMORY.md\n' : (readResult.content || '# MEMORY.md\n');
    } catch {
      existing = '# MEMORY.md\n';
    }

    const appendContent = `${existing.trimEnd()}${section}${args.content}\n`;

    const resp = await fetch(`/api/tools/file_write`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        file_path: memPath,
        content: appendContent,
      }),
    });

    const result = await resp.json();
    return {
      success: result.success !== false,
      toolName: 'memory_write',
      args,
      result: { message: result.success ? '记忆已写入' : result.error },
      duration: 0,
      timestamp: Date.now(),
    };
  } catch (err) {
    // Fallback: try creating/overwriting
    try {
      await fetch(`/api/tools/file_write`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ file_path: memPath, content: `# MEMORY.md\n\n${args.content}\n` }),
      });
      return {
        success: true,
        toolName: 'memory_write',
        args,
        result: { message: 'MEMORY.md 已创建' },
        duration: 0,
        timestamp: Date.now(),
      };
    } catch {
      return {
        success: false,
        toolName: 'memory_write',
        args,
        error: err.message,
        duration: 0,
        timestamp: Date.now(),
      };
    }
  }
}

/**
 * Handle export_conversation locally
 */
async function handleExportConversation(args) {
  try {
    const format = args.format || 'markdown';
    const convId = useChatStore.getState().activeConversationId;
    const content = useChatStore.getState().exportConversation(convId, format);

    if (args.file_path) {
      await fetch(`/api/tools/file_write`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ file_path: args.file_path, content }),
      });
      return {
        success: true,
        toolName: 'export_conversation',
        args,
        result: { message: `已导出到 ${args.file_path}`, format },
        duration: 0,
        timestamp: Date.now(),
      };
    }

    return {
      success: true,
      toolName: 'export_conversation',
      args,
      result: { content, format },
      duration: 0,
      timestamp: Date.now(),
    };
  } catch (err) {
    return {
      success: false,
      toolName: 'export_conversation',
      args,
      error: err.message,
      duration: 0,
      timestamp: Date.now(),
    };
  }
}

/**
 * Discover a deferred tool by name — loads its full schema.
 * The backend should have /api/tools/{toolName} for skill tools too.
 * For deferred tools, return the full tool definition.
 */
export function discoverTool(toolName, skillTools = []) {
  const all = getAllTools(skillTools);
  const tool = all[toolName];
  if (!tool) return null;

  // Return full tool definition with schema
  return {
    name: tool.name,
    description: tool.description,
    inputSchema: tool.inputSchema,
  };
}

/** Get tool definition by name */
export function getTool(name, skillTools = []) {
  const all = getAllTools(skillTools);
  return all[name] || null;
}

/** Get tool description for AI system prompt (legacy — uses eager tools only) */
export function getToolDescriptions() {
  return Object.entries(getEagerTools(TOOLS))
    .map(([name, tool]) => {
      const schema = tool.inputSchema;
      const params = schema.required
        ? `Required: ${schema.required.join(', ')}`
        : 'Optional parameters';
      return `- ${name}: ${tool.description} (${params})`;
    })
    .join('\n');
}
