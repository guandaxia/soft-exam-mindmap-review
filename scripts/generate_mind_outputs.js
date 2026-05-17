const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const dataPath = path.join(rootDir, 'data', 'mind.json');
const docsDir = path.join(rootDir, 'docs');

fs.mkdirSync(docsDir, { recursive: true });

const data = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
const topNodes = [
  ...(data.leftChildren || []),
  ...(data.children || []),
  ...(data.rightChildren || []),
];

function decodeEntities(text) {
  return text
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function cleanTitle(node, { forMermaid = false } = {}) {
  let title = node.title || '';

  title = title.replace(
    /<span[^>]*data-equation="([^"]*)"[^>]*>[\s\S]*?<\/span>/g,
    (_, equation) => {
      const normalizedEquation = decodeEntities(equation)
        .replace(/</g, '\\lt ')
        .replace(/>/g, '\\gt ');
      return `$${normalizedEquation}$`;
    }
  );
  title = title.replace(/<br\s*\/?>/gi, forMermaid ? ' ' : '\n');
  title = title.replace(/<[^>]*>/g, '');
  title = decodeEntities(title);
  title = title.replace(/\uFEFF/g, '').replace(/[ \t]+/g, ' ').trim();

  if (!title && node.code && node.code.text) {
    title = '代码示例';
  }

  if (!title && node.image && node.image.url) {
    title = forMermaid ? '图片' : `图片：${node.image.url}`;
  }

  return title || '未命名';
}

function mermaidLabel(node) {
  return cleanTitle(node, { forMermaid: true })
    .replace(/\s+/g, ' ')
    .replace(/"/g, '\\"')
    .slice(0, 160);
}

function appendMermaidNode(lines, node, depth) {
  const indent = '  '.repeat(depth);
  lines.push(`${indent}"${mermaidLabel(node)}"`);
  for (const child of node.children || []) {
    appendMermaidNode(lines, child, depth + 1);
  }
}

function buildMermaid() {
  const lines = [
    '# 软考思维导图',
    '',
    '```mermaid',
    'mindmap',
    `  root(("${cleanTitle(data, { forMermaid: true }).replace(/"/g, '\\"')}"))`,
  ];

  for (const node of topNodes) {
    appendMermaidNode(lines, node, 2);
  }

  lines.push('```', '');
  return lines.join('\n');
}

function splitEmbeddedCode(title) {
  const match = title.match(/^([\s\S]*?)\n```([^\n]*)\n([\s\S]*?)\n?```$/);
  if (!match) return null;
  return {
    label: match[1].trim() || '代码示例',
    language: match[2].trim(),
    code: match[3],
  };
}

function appendIndentedCode(lines, indent, language, code) {
  lines.push(
    '',
    `${indent}\`\`\`${language || ''}`,
    ...code.split('\n').map((line) => `${indent}${line}`),
    `${indent}\`\`\``,
    ''
  );
}

function appendNotes(lines, node, depth) {
  const title = cleanTitle(node);
  const children = node.children || [];
  const listIndent = '  '.repeat(Math.max(0, depth - 4));
  const embeddedCode = splitEmbeddedCode(title);

  if (depth <= 3) {
    if (lines.length && lines[lines.length - 1] !== '') lines.push('');
    lines.push(`${'#'.repeat(depth + 1)} ${embeddedCode ? embeddedCode.label : title}`, '');
    if (embeddedCode) appendIndentedCode(lines, '', embeddedCode.language, embeddedCode.code);
  } else {
    const normalized = (embeddedCode ? embeddedCode.label : title).replace(/\n/g, '<br>');
    lines.push(`${listIndent}- ${normalized}`);
    if (embeddedCode) appendIndentedCode(lines, `${listIndent}  `, embeddedCode.language, embeddedCode.code);
  }

  if (node.code && node.code.text) {
    if (depth <= 3) {
      appendIndentedCode(lines, '', node.code.curLanguage || '', node.code.text);
    } else {
      appendIndentedCode(lines, `${listIndent}  `, node.code.curLanguage || '', node.code.text);
    }
  }

  if (node.image && node.image.url && node.title) {
    lines.push('', `![${title}](${node.image.url})`, '');
  }

  for (const child of children) {
    appendNotes(lines, child, depth + 1);
  }

  if (depth > 3 && children.length) {
    lines.push('');
  }
}

function buildNotes() {
  const lines = [
    `# ${cleanTitle(data)}`,
    '',
    '> 由 `mind.json` 自动转换生成。一级到三级使用标题，后续层级使用列表保留原思维导图结构。',
    '',
  ];

  for (const node of topNodes) {
    appendNotes(lines, node, 1);
  }

  return lines.join('\n').replace(/\n{4,}/g, '\n\n\n');
}

fs.writeFileSync(path.join(docsDir, 'soft-exam-mindmap.md'), buildMermaid());
fs.writeFileSync(path.join(docsDir, 'soft-exam-notes.md'), buildNotes());

let count = 0;
let maxDepth = 0;
function walk(node, depth) {
  count += 1;
  maxDepth = Math.max(maxDepth, depth);
  for (const child of node.children || []) walk(child, depth + 1);
}
for (const node of topNodes) walk(node, 1);

console.log(`generated soft-exam-mindmap.md and soft-exam-notes.md`);
console.log(`topics=${topNodes.length}, nodes=${count}, maxDepth=${maxDepth}`);
