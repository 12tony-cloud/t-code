/**
 * Pretext 文字排版集成工具
 * 使用 @chenglou/pretext 实现跨语言文字精确测量和排版优化
 */

let pretextModule = null;

/** 延迟加载 Pretext，避免阻塞首屏 */
async function ensurePretext() {
  if (pretextModule) return pretextModule;
  try {
    pretextModule = await import('@chenglou/pretext');
    return pretextModule;
  } catch (e) {
    console.warn('[Pretext] 加载失败，将使用降级方案:', e.message);
    return null;
  }
}

/**
 * 计算文本在给定宽度下的行数和高度
 * @param {string} text - 文本内容
 * @param {number} width - 容器宽度 (px)
 * @param {number} lineHeight - 行高 (px)
 * @param {string} font - 字体描述 (如 "13px Inter, sans-serif")
 * @returns {Promise<{height: number, lineCount: number}>}
 */
export async function measureText(text, width, lineHeight = 20, font = '13px Inter, sans-serif') {
  const p = await ensurePretext();
  if (!p) {
    // 降级：粗略估算
    const avgCharWidth = 7; // 中英文混合约7px/字符
    const charsPerLine = Math.max(1, Math.floor(width / avgCharWidth));
    const lineCount = Math.ceil(text.length / charsPerLine);
    return { height: lineCount * lineHeight, lineCount };
  }
  try {
    const prepared = p.prepare(text, font, { whiteSpace: 'pre-wrap' });
    const { height, lineCount } = p.layout(prepared, width, lineHeight);
    return { height, lineCount };
  } catch (e) {
    console.warn('[Pretext] 测量失败:', e.message);
    const avgCharWidth = 7;
    const charsPerLine = Math.max(1, Math.floor(width / avgCharWidth));
    const lineCount = Math.ceil(text.length / charsPerLine);
    return { height: lineCount * lineHeight, lineCount };
  }
}

/**
 * 计算文本在给定宽度下的分行结果
 * @param {string} text
 * @param {number} width
 * @param {number} lineHeight
 * @param {string} font
 * @returns {Promise<{lines: Array<{text: string, width: number}>, lineCount: number}>}
 */
export async function layoutText(text, width, lineHeight = 20, font = '13px Inter, sans-serif') {
  const p = await ensurePretext();
  if (!p) {
    const avgCharWidth = 7;
    const charsPerLine = Math.max(1, Math.floor(width / avgCharWidth));
    const lines = [];
    for (let i = 0; i < text.length; i += charsPerLine) {
      lines.push({ text: text.slice(i, i + charsPerLine), width });
    }
    return { lines, lineCount: lines.length };
  }
  try {
    const prepared = p.prepareWithSegments(text, font, { whiteSpace: 'pre-wrap' });
    return p.layoutWithLines(prepared, width, lineHeight);
  } catch (e) {
    console.warn('[Pretext] 排版失败:', e.message);
    const charsPerLine = Math.max(1, Math.floor(width / 7));
    const lines = [];
    for (let i = 0; i < text.length; i += charsPerLine) {
      lines.push({ text: text.slice(i, i + charsPerLine), width });
    }
    return { lines, lineCount: lines.length };
  }
}

/**
 * 为 textarea 输入计算自适应高度
 * @param {string} text
 * @param {number} width
 * @param {number} lineHeight
 * @param {string} font
 * @returns {Promise<number>}
 */
export async function calculateTextareaHeight(text, width, lineHeight = 21, font = '13px Inter, sans-serif') {
  const { height } = await measureText(text, width - 28, lineHeight, font); // 减去padding
  return Math.max(42, Math.min(height + 20, 280)); // min: 42px, max: 280px
}

/**
 * 优化中英文混排的词间断行
 * CJK 字符之间不插入断行机会，CJK 与 Latin 之间插入断行
 * @param {string} text
 * @returns {string}
 */
export function optimizeWordBreak(text) {
  if (!text) return text;
  // 在 CJK 和 Latin 字符之间插入零宽空格，优化断行
  return text.replace(
    /([\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff])([a-zA-Z0-9])/g,
    '$1\u200B$2'
  ).replace(
    /([a-zA-Z0-9])([\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff])/g,
    '$1\u200B$2'
  );
}
