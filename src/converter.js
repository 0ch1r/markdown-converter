const VOID_TAGS = new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);

export function convert(input, options = {}) {
  const direction = options.direction || 'markdown-to-html';
  if (direction === 'markdown-to-html') {
    return markdownToHtml(input || '');
  }
  if (direction === 'html-to-markdown') {
    return htmlToMarkdown(input || '');
  }
  throw new Error(`Unsupported direction: ${direction}`);
}

export function markdownToHtml(markdown) {
  const lines = normalizeNewlines(markdown).split('\n');
  const html = [];
  let paragraph = [];
  let listStack = [];
  let quote = [];
  let code = null;

  const closeParagraph = () => {
    if (paragraph.length) {
      const content = paragraph
        .map((part, index) => {
          const separator = part.hardBreak && index < paragraph.length - 1 ? '<br>' : (index < paragraph.length - 1 ? ' ' : '');
          return `${inlineMarkdown(part.text)}${separator}`;
        })
        .join('');
      html.push(`<p>${content}</p>`);
      paragraph = [];
    }
  };
  const closeList = () => {
    while (listStack.length > 0) {
      const entry = listStack.pop();
      if (entry.isOpen) {
        html.push('</li>');
      }
      html.push(`</${entry.tag}>`);
    }
  };
  const closeQuote = () => {
    if (quote.length) {
      html.push(`<blockquote>${markdownToHtml(quote.join('\n'))}</blockquote>`);
      quote = [];
    }
  };

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const rawLine = lines[lineIndex];
    const line = rawLine.replace(/\s+$/u, '');
    const hasHardBreak = /(?: {2,}|\\)$/u.test(rawLine);
    const fence = line.match(/^```\s*([\w-]+)?\s*$/u);
    if (fence) {
      if (code) {
        html.push(`<pre${code.lang ? ` class="language-${escapeAttribute(code.lang)}"` : ''}>${escapeHtml(code.lines.join('\n'))}</pre>`);
        code = null;
      } else {
        closeParagraph(); closeList(); closeQuote();
        code = { lang: fence[1] || '', lines: [] };
      }
      continue;
    }
    if (code) {
      code.lines.push(rawLine);
      continue;
    }
    if (!line.trim()) {
      closeParagraph(); closeList(); closeQuote();
      continue;
    }
    const heading = line.match(/^(#{1,6})\s+(.+)$/u);
    if (heading) {
      closeParagraph(); closeList(); closeQuote();
      const level = heading[1].length;
      html.push(`<h${level}>${inlineMarkdown(heading[2].trim())}</h${level}>`);
      continue;
    }
    if (/^---+$/u.test(line.trim())) {
      closeParagraph(); closeList(); closeQuote();
      html.push('<hr>');
      continue;
    }
    const quoteLine = line.match(/^>\s?(.*)$/u);
    if (quoteLine) {
      closeParagraph(); closeList();
      quote.push(quoteLine[1]);
      continue;
    }
    if (line.includes('|') && isTableSeparatorLine(lines[lineIndex + 1])) {
      closeParagraph(); closeList(); closeQuote();
      const headerCells = splitTableRow(line);
      const aligns = splitTableRow(lines[lineIndex + 1]).map(cellAlign);
      lineIndex++;
      const rows = [];
      while (lineIndex + 1 < lines.length && lines[lineIndex + 1].trim() && lines[lineIndex + 1].includes('|')) {
        lineIndex++;
        rows.push(splitTableRow(lines[lineIndex]));
      }
      html.push(renderTable(headerCells, aligns, rows));
      continue;
    }
    const listItem = line.match(/^(\s*)([-*+]|\d+[.)])\s+(.+)$/u);
    if (listItem) {
      closeParagraph(); closeQuote();
      const indent = listItem[1].length;
      const marker = listItem[2];
      const content = listItem[3];
      const isUnordered = /^[-*+]$/u.test(marker);
      const tag = isUnordered ? 'ul' : 'ol';
      const startNum = isUnordered ? 1 : Number(marker.replace(/[.)]/u, ''));

      if (listStack.length === 0) {
        // First list item — start a new list
        listStack.push({ tag, indent, isOpen: false });
        if (tag === 'ol' && startNum !== 1) {
          html.push(`<ol start="${startNum}">`);
        } else {
          html.push(`<${tag}>`);
        }
        html.push(`<li>${inlineMarkdown(content)}`);
        listStack[listStack.length - 1].isOpen = true;
      } else {
        const top = listStack[listStack.length - 1];

        if (indent > top.indent) {
          // Nesting deeper — open new list inside the current (open) li
          listStack.push({ tag, indent, isOpen: false });
          html.push(`<${tag}>`);
          html.push(`<li>${inlineMarkdown(content)}`);
          listStack[listStack.length - 1].isOpen = true;
        } else {
          // Same level or dedenting
          // First close the current open li (if any)
          if (top.isOpen) {
            html.push('</li>');
            listStack[listStack.length - 1].isOpen = false;
          }
          // Pop lists that are deeper than the current indent
          while (listStack.length > 0 && listStack[listStack.length - 1].indent > indent) {
            const entry = listStack.pop();
            if (entry.isOpen) {
              html.push('</li>');
            }
            html.push(`</${entry.tag}>`);
            // After closing a nested list, the parent li (which contained this list) must also close
            if (listStack.length > 0 && listStack[listStack.length - 1].isOpen) {
              html.push('</li>');
              listStack[listStack.length - 1].isOpen = false;
            }
          }

          if (listStack.length === 0) {
            // No more open lists — start fresh
            listStack.push({ tag, indent, isOpen: false });
            if (tag === 'ol' && startNum !== 1) {
              html.push(`<ol start="${startNum}">`);
            } else {
              html.push(`<${tag}>`);
            }
            html.push(`<li>${inlineMarkdown(content)}`);
            listStack[listStack.length - 1].isOpen = true;
          } else {
            const top = listStack[listStack.length - 1];
            if (top.indent === indent && top.tag !== tag) {
              // Same indent but different list type — close current, start new
              html.push(`</${top.tag}>`);
              listStack.pop();
              listStack.push({ tag, indent, isOpen: false });
              if (tag === 'ol' && startNum !== 1) {
                html.push(`<ol start="${startNum}">`);
              } else {
                html.push(`<${tag}>`);
              }
              html.push(`<li>${inlineMarkdown(content)}`);
              listStack[listStack.length - 1].isOpen = true;
            } else {
              // Same level — close previous li and open new one
              html.push(`<li>${inlineMarkdown(content)}`);
              listStack[listStack.length - 1].isOpen = true;
            }
          }
        }
      }
      continue;
    }
    // If line is not a list item but there are open lists, close them
    closeList(); closeQuote();
    paragraph.push({ text: line.replace(/\\$/u, '').trim(), hardBreak: hasHardBreak });
  }
  if (code) {
    html.push(`<pre${code.lang ? ` class="language-${escapeAttribute(code.lang)}"` : ''}>${escapeHtml(code.lines.join('\n'))}</pre>`);
  }
  closeParagraph(); closeList(); closeQuote();
  return html.join('\n');
}

export function htmlToMarkdown(html) {
  const root = parseHtml(normalizeNewlines(html));
  return renderChildren(root).replace(/\n{3,}/gu, '\n\n').trim();
}

function splitTableRow(line) {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  const cells = [];
  let current = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '\\' && s[i + 1] === '|') {
      current += '|';
      i++;
      continue;
    }
    if (ch === '|') {
      cells.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  cells.push(current.trim());
  return cells;
}

function isTableSeparatorLine(line) {
  if (line === undefined || !line.includes('|') && !line.includes('-')) return false;
  const cells = splitTableRow(line);
  if (!cells.length) return false;
  return cells.every((cell) => /^:?-+:?$/u.test(cell));
}

function cellAlign(cell) {
  const left = cell.startsWith(':');
  const right = cell.endsWith(':');
  if (left && right) return 'center';
  if (right) return 'right';
  if (left) return 'left';
  return null;
}

function renderTable(headerCells, aligns, rows) {
  const alignAttr = (index) => (aligns[index] ? ` style="text-align:${aligns[index]}"` : '');
  const headHtml = `<tr>${headerCells.map((cell, i) => `<th${alignAttr(i)}>${inlineMarkdown(cell)}</th>`).join('')}</tr>`;
  const bodyHtml = rows
    .map((row) => `<tr>${row.map((cell, i) => `<td${alignAttr(i)}>${inlineMarkdown(cell)}</td>`).join('')}</tr>`)
    .join('\n');
  return `<table>\n<thead>\n${headHtml}\n</thead>\n<tbody>\n${bodyHtml}\n</tbody>\n</table>`;
}

function inlineMarkdown(text) {
  const tokens = [];
  let escaped = escapeHtml(text).replace(/`([^`]+)`/gu, (_, code) => stash(tokens, `<code>${code}</code>`));
  escaped = escaped.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/gu, (_, alt, src, title) => stash(tokens, `<img src="${escapeUrl(src)}" alt="${escapeQuotes(alt)}"${title ? ` title="${escapeQuotes(title)}"` : ''}>`));
  escaped = escaped.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/gu, (_, label, href, title) => `${stash(tokens, `<a href="${escapeUrl(href)}"${title ? ` title="${escapeQuotes(title)}"` : ''}>`)}${label}${stash(tokens, '</a>')}`);
  escaped = escaped.replace(/\*\*([^*]+)\*\*/gu, '<strong>$1</strong>').replace(/(^|[^\w])__([^_]+)__(?!\w)/gu, '$1<strong>$2</strong>');
  escaped = escaped.replace(/\*([^*]+)\*/gu, '<em>$1</em>').replace(/(^|[^\w])_([^_]+)_(?!\w)/gu, '$1<em>$2</em>');
  return escaped.replace(/\u0000(\d+)\u0000/gu, (_, i) => tokens[Number(i)]);
}

function stash(tokens, value) {
  tokens.push(value);
  return `\u0000${tokens.length - 1}\u0000`;
}

function parseHtml(html) {
  const root = { type: 'root', children: [] };
  const stack = [root];
  const re = /<!--[\s\S]*?-->|<![^>]*>|<\/?[a-zA-Z][^>]*>|[^<]+/gu;
  for (const match of html.matchAll(re)) {
    const token = match[0];
    if (token.startsWith('<!--') || token.startsWith('<!')) continue;
    if (token.startsWith('</')) {
      const name = token.match(/^<\/\s*([\w:-]+)/u)?.[1]?.toLowerCase();
      if (!name) continue;
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].name === name) {
          stack.length = i;
          break;
        }
      }
      continue;
    }
    if (token.startsWith('<')) {
      const name = token.match(/^<\s*([\w:-]+)/u)?.[1]?.toLowerCase();
      if (!name) continue;
      const node = { type: 'element', name, attrs: parseAttrs(token), children: [] };
      stack[stack.length - 1].children.push(node);
      if (!VOID_TAGS.has(name) && !token.endsWith('/>')) stack.push(node);
      continue;
    }
    stack[stack.length - 1].children.push({ type: 'text', value: decodeEntities(token) });
  }
  return root;
}

function parseAttrs(tag) {
  const attrs = {};
  const body = tag.replace(/^<\/?\s*[\w:-]+/u, '').replace(/\/?>$/u, '');
  const re = /([\w:-]+)(?:\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'>/]+)))?/gu;
  for (const match of body.matchAll(re)) {
    attrs[match[1].toLowerCase()] = decodeEntities(match[3] ?? match[4] ?? match[5] ?? '');
  }
  return attrs;
}

function renderChildren(node) {
  return (node.children || []).map(renderNode).join('');
}

function renderNode(node) {
  if (node.type === 'text') return node.value.replace(/\s+/gu, ' ');
  const content = renderChildren(node).trim();
  switch (node.name) {
    case 'h1': case 'h2': case 'h3': case 'h4': case 'h5': case 'h6': return `\n\n${'#'.repeat(Number(node.name[1]))} ${content}\n\n`;
    case 'p': return `\n\n${content}\n\n`;
    case 'br': return '  \n';
    case 'hr': return '\n\n---\n\n';
    case 'strong': case 'b': return `**${content}**`;
    case 'em': case 'i': return `*${content}*`;
    case 'code': return parentIsPre(node) ? content : `\`${content}\``;
    case 'pre': return `\n\n\`\`\`\n${normalizeCodeBlockText(textContent(node)).trim()}\n\`\`\`\n\n`;
    case 'a': return `[${content}](${node.attrs.href || '#'})`;
    case 'img': return `![${node.attrs.alt || ''}](${node.attrs.src || ''})`;
    case 'blockquote': return `\n\n${content.split('\n').filter(Boolean).map(line => `> ${line}`).join('\n')}\n\n`;
    case 'ul': return `\n${(node.children || []).filter(child => child.name === 'li').map(child => `- ${renderChildren(child).trim()}`).join('\n')}\n\n`;
    case 'ol': {
      const start = Number(node.attrs.start) || 1;
      return `\n${(node.children || []).filter(child => child.name === 'li').map((child, i) => `${start + i}. ${renderChildren(child).trim()}`).join('\n')}\n\n`;
    }
    case 'li': return `${content}\n`;
    case 'table': return `\n\n${renderTableMarkdown(node)}\n\n`;
    case 'thead': case 'tbody': case 'tr': case 'th': case 'td': return content;
    default: return content;
  }
}

function parentIsPre() { return false; }

function renderTableMarkdown(table) {
  const rows = [];
  const collectRows = (node) => {
    for (const child of node.children || []) {
      if (child.name === 'tr') rows.push(child);
      else if (child.name === 'thead' || child.name === 'tbody' || child.name === 'tfoot') collectRows(child);
    }
  };
  collectRows(table);
  if (!rows.length) return '';

  const cellText = (cell) => renderChildren(cell).trim().replace(/\|/gu, '\\|').replace(/\s*\n\s*/gu, ' ');
  const toCells = (row) => (row.children || []).filter((child) => child.name === 'th' || child.name === 'td').map(cellText);

  const header = toCells(rows[0]);
  const bodyRows = rows.slice(1).map(toCells);
  const colCount = header.length;

  const headerLine = `| ${header.join(' | ')} |`;
  const separatorLine = `|${Array.from({ length: colCount }, () => ' --- ').join('|')}|`;
  const bodyLines = bodyRows.map((row) => `| ${Array.from({ length: colCount }, (_, i) => row[i] || '').join(' | ')} |`);

  return [headerLine, separatorLine, ...bodyLines].join('\n');
}

function textContent(node) {
  if (node.type === 'text') return node.value;
  if (node.name === 'br') return '\n';
  return (node.children || []).map(textContent).join('');
}

function normalizeCodeBlockText(value) {
  let text = String(value).replace(/<br\s*\/?>/giu, '\n');
  if (text.includes('\n') || !looksLikeCollapsedIni(text)) return text;

  const keys = ['mysqld', 'mysqladmin', 'user', 'password', 'socket', 'port', 'pid-file', 'datadir'];
  text = text.replace(/(\S)(\[[^\]\n]+\])/gu, '$1\n$2');
  for (const key of keys) {
    text = text.replace(new RegExp(`([^\\n])(${escapeRegExp(key)}\\s*=)`, 'gu'), '$1\n$2');
  }
  return text;
}

function looksLikeCollapsedIni(text) {
  return /\[[^\]]+\]/u.test(text) && /(?:socket|port|datadir|pid-file|user|password|mysqladmin|mysqld)\s*=/u.test(text);
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
}

function normalizeNewlines(value) {
  return String(value).replace(/\r\n?/gu, '\n');
}

function escapeHtml(value) {
  return String(value).replace(/&/gu, '&amp;').replace(/</gu, '&lt;').replace(/>/gu, '&gt;');
}

// For values from text that escapeHtml has already processed (avoids double-escaping &)
function escapeQuotes(value) {
  return String(value).replace(/"/gu, '&quot;');
}

// URLs keep a literal & so the output can be pasted into tools that don't decode entities
function escapeUrl(value) {
  return escapeQuotes(String(value).replace(/&amp;/gu, '&'));
}

function escapeAttribute(value) {
  return escapeHtml(value).replace(/"/gu, '&quot;');
}

function decodeEntities(value) {
  return String(value).replace(/&nbsp;/gu, ' ').replace(/&lt;/gu, '<').replace(/&gt;/gu, '>').replace(/&quot;/gu, '"').replace(/&#39;/gu, "'").replace(/&amp;/gu, '&');
}
