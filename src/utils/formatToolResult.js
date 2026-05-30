/**
 * Shared formatToolResult utility — single source of truth.
 * Used by both MessageBubble (display) and MessageInput (API + display).
 *
 * Unified behavior:
 * - All special types handled consistently
 * - Single truncation limit for JSON fallback
 * - Tree output formatted recursively
 */

const MAX_JSON_TRUNCATE = 3000;
const MAX_FILES_LIST = 30;

export function formatToolResult(result) {
  // Error case
  if (!result || typeof result !== 'object') return String(result ?? '');
  if (result.success === false) return `❌ Error: ${result.error || 'Unknown error'}`;

  const r = result.result;
  if (!r && r !== '') return '✅ Completed (no output)';
  if (r === '') return '(empty output)';

  // String content
  if (typeof r === 'string' || r instanceof String) return String(r);

  // tool_search result
  if (r.matches !== undefined) {
    const toolList = (r.matches || []).join(', ');
    if (r.tools && r.tools.length > 0) {
      const schemas = r.tools.map((t) =>
        `  \`${t.name}\`: ${t.description}\n    Schema: ${JSON.stringify(t.inputSchema)}`
      ).join('\n\n');
      return `🔍 Found ${r.matches.length} tool(s): ${toolList}\n\nLoaded schemas:\n\n${schemas}`;
    }
    return `🔍 Found ${r.matches.length} tool(s): ${toolList}`;
  }

  // Direct content/message fields
  if (r.content) return r.content;
  if (r.message) return r.message;

  // Bash command output
  if (r.stdout !== undefined) {
    let out = '';
    const cmd = result.args?.command || '';
    if (cmd) out += `$ ${cmd}\n`;
    if (r.stdout) out += r.stdout.slice(0, MAX_JSON_TRUNCATE);
    if (r.stderr) out += `\n[stderr]\n${r.stderr.slice(0, 1000)}`;
    if (r.exitCode !== undefined && r.exitCode !== 0) out += `\n[Exit code: ${r.exitCode}]`;
    return out.trim() || '(empty output)';
  }

  // File list results (glob/grep)
  if (r.files) {
    const items = Array.isArray(r.files)
      ? r.files.slice(0, MAX_FILES_LIST).map((f) => typeof f === 'string' ? f : f.path || JSON.stringify(f))
      : [];
    return items.join('\n') + ((r.count || items.length) > MAX_FILES_LIST ? `\n…+${(r.count || items.length) - MAX_FILES_LIST}` : '');
  }

  // Grep-style results
  if (r.results) {
    const items = (r.results || []).slice(0, MAX_FILES_LIST).map((m) =>
      `${m.path || ''}:${m.line || ''}  ${(m.content || '').slice(0, 120)}`
    );
    return items.join('\n') + ((r.total || items.length) > MAX_FILES_LIST ? `\n…+${(r.total || items.length) - MAX_FILES_LIST}` : '');
  }

  // Tree structure (tree tool)
  if (r.tree) {
    return formatTreeOutput(r.tree);
  }

  // Directory listing entries
  if (r.entries) {
    return `📁 ${r.path || ''}\n${(r.entries || []).map((e) => `  ${e}`).join('\n')}`;
  }

  // Fallback: stringify with consistent truncation
  try {
    return JSON.stringify(r, null, 2).slice(0, MAX_JSON_TRUNCATE);
  } catch {
    return '[Unable to serialize result]';
  }
}

function formatTreeOutput(nodes, indent = '') {
  if (!Array.isArray(nodes)) return String(nodes);
  return nodes.map((n) => {
    const icon = n.type === 'directory' ? '📁' : '📄';
    const line = `${indent}${icon} ${n.name}`;
    if (n.children?.length) return line + '\n' + formatTreeOutput(n.children, indent + '  ');
    return line;
  }).join('\n');
}
