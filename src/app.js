const STORAGE_KEY = 'soft-exam-review-state-v1';

const ROOT_SECTION_HINTS = {
  计算机组成与结构: ['1'],
  程序设计语言: ['2'],
  数据结构: ['3'],
  操作系统: ['4'],
  软件工程: ['5'],
  项目管理: ['5.7'],
  结构化开发方法: ['6', '12.1'],
  面向对象: ['7', '12.3', '12.5'],
  算法: ['8', '12.4'],
  数据库原理: ['9', '12.2'],
  计算机网络: ['10'],
  网络安全: ['10.5', '10.6'],
  知识产权与标准化: ['11'],
};

const state = {
  data: null,
  roots: [],
  nodes: [],
  nodeById: new Map(),
  activeTopicId: 'all',
  query: '',
  filter: 'all',
  starred: new Set(),
  mastered: new Set(),
  selectedId: null,
  currentCard: null,
  bookIndex: null,
  bookReady: false,
};

const el = {
  topicList: document.querySelector('#topicList'),
  treeRoot: document.querySelector('#treeRoot'),
  searchInput: document.querySelector('#searchInput'),
  viewFilter: document.querySelector('#viewFilter'),
  expandAll: document.querySelector('#expandAll'),
  collapseAll: document.querySelector('#collapseAll'),
  resultCount: document.querySelector('#resultCount'),
  treeTitle: document.querySelector('#treeTitle'),
  activeTopicLabel: document.querySelector('#activeTopicLabel'),
  nodeCount: document.querySelector('#nodeCount'),
  masteredCount: document.querySelector('#masteredCount'),
  starredCount: document.querySelector('#starredCount'),
  nextCard: document.querySelector('#nextCard'),
  cardPath: document.querySelector('#cardPath'),
  cardTitle: document.querySelector('#cardTitle'),
  cardBody: document.querySelector('#cardBody'),
  cardStar: document.querySelector('#cardStar'),
  cardMaster: document.querySelector('#cardMaster'),
  detailPath: document.querySelector('#detailPath'),
  detailTitle: document.querySelector('#detailTitle'),
  detailBody: document.querySelector('#detailBody'),
  detailStar: document.querySelector('#detailStar'),
  detailMaster: document.querySelector('#detailMaster'),
  bookSearchInput: document.querySelector('#bookSearchInput'),
  bookSearchButton: document.querySelector('#bookSearchButton'),
  bookStatus: document.querySelector('#bookStatus'),
  bookSearchResults: document.querySelector('#bookSearchResults'),
  openSidebar: document.querySelector('#openSidebar'),
  closeSidebar: document.querySelector('#closeSidebar'),
};

function loadReviewState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    state.starred = new Set(saved.starred || []);
    state.mastered = new Set(saved.mastered || []);
  } catch {
    state.starred = new Set();
    state.mastered = new Set();
  }
}

function saveReviewState() {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      starred: [...state.starred],
      mastered: [...state.mastered],
    })
  );
}

function decodeEntities(text) {
  const textarea = document.createElement('textarea');
  textarea.innerHTML = text;
  return textarea.value;
}

function cleanTitle(node, options = {}) {
  const forCompact = Boolean(options.compact);
  let title = node.title || '';
  title = title.replace(
    /<span[^>]*data-equation="([^"]*)"[^>]*>[\s\S]*?<\/span>/g,
    (_, equation) => `$${decodeEntities(equation)}$`
  );
  title = title.replace(/<br\s*\/?>/gi, forCompact ? ' ' : '\n');
  title = title.replace(/<[^>]*>/g, '');
  title = decodeEntities(title);
  title = title.replace(/\uFEFF/g, '').replace(/[ \t]+/g, ' ').trim();
  const embeddedCode = splitEmbeddedCode(title);
  if (embeddedCode) return embeddedCode.label;

  if (!title && node.code?.text) return '代码示例';
  if (!title && node.image?.url) return '图片';
  return title || '未命名';
}

function rawCleanTitle(node) {
  let title = node.title || '';
  title = title.replace(
    /<span[^>]*data-equation="([^"]*)"[^>]*>[\s\S]*?<\/span>/g,
    (_, equation) => `$${decodeEntities(equation)}$`
  );
  title = title.replace(/<br\s*\/?>/gi, '\n');
  title = title.replace(/<[^>]*>/g, '');
  title = decodeEntities(title);
  return title.replace(/\uFEFF/g, '').replace(/[ \t]+/g, ' ').trim();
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

function hasFlag(node) {
  return (node.icons || []).some((icon) => icon.name === 'flag');
}

function normalize(text) {
  return text.toLowerCase().trim();
}

function flattenTree(nodes, parentPath = [], parentIds = [], rootId = null, depth = 1) {
  for (const node of nodes) {
    const title = cleanTitle(node, { compact: true });
    const path = [...parentPath, title];
    const ancestorIds = [...parentIds];
    const record = {
      raw: node,
      id: node.id,
      title,
      path,
      pathText: path.join(' / '),
      rootId: rootId || node.id,
      depth,
      flagged: hasFlag(node),
      text: normalize(`${title} ${path.join(' ')} ${node.code?.text || ''}`),
      ancestorIds,
      childIds: (node.children || []).map((child) => child.id),
    };
    state.nodes.push(record);
    state.nodeById.set(record.id, record);
    flattenTree(node.children || [], path, [...ancestorIds, record.id], record.rootId, depth + 1);
  }
}

function countNodes(node) {
  return 1 + (node.children || []).reduce((sum, child) => sum + countNodes(child), 0);
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function appendHighlightedText(target, text) {
  const query = state.query.trim();
  if (!query) {
    target.textContent = text;
    return;
  }

  const parts = text.split(new RegExp(`(${escapeRegExp(query)})`, 'ig'));
  for (const part of parts) {
    if (!part) continue;
    const child = document.createElement(part.toLowerCase() === query.toLowerCase() ? 'mark' : 'span');
    child.textContent = part;
    target.appendChild(child);
  }
}

function appendHighlighted(target, text, query) {
  if (!query) {
    target.textContent = text;
    return;
  }

  const parts = text.split(new RegExp(`(${escapeRegExp(query)})`, 'ig'));
  for (const part of parts) {
    if (!part) continue;
    const child = document.createElement(part.toLowerCase() === query.toLowerCase() ? 'mark' : 'span');
    child.textContent = part;
    target.appendChild(child);
  }
}

function matchesSearch(record) {
  return !state.query || record.text.includes(normalize(state.query));
}

function matchesFilter(record) {
  if (state.filter === 'flagged') return record.flagged;
  if (state.filter === 'starred') return state.starred.has(record.id);
  if (state.filter === 'unmastered') return !state.mastered.has(record.id);
  return true;
}

function visibleIds() {
  const directMatches = new Set();
  for (const record of state.nodes) {
    const topicOk = state.activeTopicId === 'all' || record.rootId === state.activeTopicId;
    if (topicOk && matchesSearch(record) && matchesFilter(record)) {
      directMatches.add(record.id);
      record.ancestorIds.forEach((id) => directMatches.add(id));
    }
  }
  return directMatches;
}

function hasVisibleDescendant(node, ids) {
  return ids.has(node.id) || (node.children || []).some((child) => hasVisibleDescendant(child, ids));
}

function renderTopicList() {
  el.topicList.replaceChildren();
  const allButton = createTopicButton({ id: 'all', title: '全部主题' }, state.nodes.length);
  el.topicList.appendChild(allButton);

  for (const root of state.roots) {
    el.topicList.appendChild(createTopicButton(root, countNodes(root)));
  }
}

function createTopicButton(topic, count) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'topic-button';
  if (state.activeTopicId === topic.id) button.classList.add('is-active');
  button.dataset.topicId = topic.id;

  const label = document.createElement('span');
  label.textContent = cleanTitle(topic, { compact: true });
  const small = document.createElement('small');
  small.textContent = count;
  button.append(label, small);

  button.addEventListener('click', () => {
    state.activeTopicId = topic.id;
    document.body.classList.remove('sidebar-open');
    render();
    drawCard();
  });
  return button;
}

function render() {
  renderTopicList();
  const ids = visibleIds();
  const roots = state.activeTopicId === 'all'
    ? state.roots
    : state.roots.filter((root) => root.id === state.activeTopicId);

  el.treeRoot.replaceChildren();
  const visibleRoots = roots.filter((root) => hasVisibleDescendant(root, ids));
  for (const root of visibleRoots) {
    el.treeRoot.appendChild(renderNode(root, ids));
  }

  if (!visibleRoots.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = '没有找到符合当前条件的知识点。';
    el.treeRoot.appendChild(empty);
  }

  const activeRoot = state.nodeById.get(state.activeTopicId);
  el.activeTopicLabel.textContent = state.filter === 'all' ? '当前范围' : `筛选：${el.viewFilter.selectedOptions[0].textContent}`;
  el.treeTitle.textContent = activeRoot?.title || state.data.title || '软考';
  el.resultCount.textContent = `${[...ids].filter((id) => {
    const record = state.nodeById.get(id);
    return record && matchesSearch(record) && matchesFilter(record);
  }).length} 条匹配`;
  updateStats();
}

function renderNode(node, ids) {
  const record = state.nodeById.get(node.id);
  const visibleChildren = (node.children || []).filter((child) => hasVisibleDescendant(child, ids));
  const isLeaf = visibleChildren.length === 0 && !hasNodeExtras(node);
  const details = document.createElement('details');
  details.className = `tree-node depth-${Math.min(record.depth, 6)}${isLeaf ? ' is-leaf' : ''}`;
  if (record.id === state.selectedId) details.classList.add('is-selected');
  details.dataset.id = node.id;
  details.dataset.depth = record.depth;

  const isBrowsing = !state.query && state.filter === 'all';
  const shouldOpen = !isLeaf
    && hasVisibleDescendant(node, ids)
    && (
      !isBrowsing
      || (state.activeTopicId !== 'all' && record.depth <= 2)
    );
  details.open = shouldOpen;

  const summary = document.createElement('summary');
  summary.className = 'node-summary';
  summary.addEventListener('click', () => {
    selectNode(record.id);
  });

  const twisty = document.createElement('span');
  twisty.className = 'twisty';
  const main = document.createElement('div');
  main.className = 'node-main';

  const title = document.createElement('div');
  title.className = 'node-title';
  appendHighlightedText(title, record.title);
  main.appendChild(title);

  if (record.depth > 1) {
    const path = document.createElement('div');
    path.className = 'node-path';
    path.textContent = record.path.slice(0, -1).join(' / ');
    main.appendChild(path);
  }

  const tools = document.createElement('div');
  tools.className = 'node-tools';
  if (record.flagged) tools.appendChild(createPill('重点', 'flag'));
  if (state.mastered.has(record.id)) tools.appendChild(createPill('已掌握', 'done'));
  tools.appendChild(createActionButton('☆', '收藏', state.starred.has(record.id), () => toggleSet(state.starred, record.id)));
  tools.appendChild(createActionButton('✓', '掌握', state.mastered.has(record.id), () => toggleSet(state.mastered, record.id)));

  summary.append(twisty, main, tools);
  details.appendChild(summary);

  const content = document.createElement('div');
  content.className = 'node-content';
  appendNodeExtras(content, node);

  if (visibleChildren.length) {
    const children = document.createElement('div');
    children.className = 'children';
    for (const child of visibleChildren) {
      children.appendChild(renderNode(child, ids));
    }
    content.appendChild(children);
  }

  details.appendChild(content);
  return details;
}

function createPill(text, kind) {
  const pill = document.createElement('span');
  pill.className = `pill ${kind}`;
  pill.textContent = text;
  return pill;
}

function createActionButton(text, label, isOn, onClick) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'node-action';
  if (isOn) button.classList.add('is-on');
  button.textContent = text;
  button.setAttribute('aria-label', label);
  button.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    onClick();
    saveReviewState();
    render();
    renderDetail();
    drawCard(state.currentCard?.id);
  });
  return button;
}

function toggleSet(set, id) {
  if (set.has(id)) set.delete(id);
  else set.add(id);
}

function hasNodeExtras(node) {
  return Boolean(node.code?.text || node.image?.url || splitEmbeddedCode(rawCleanTitle(node)));
}

function appendNodeExtras(target, node) {
  const embeddedCode = splitEmbeddedCode(rawCleanTitle(node));
  if (embeddedCode) {
    const block = document.createElement('div');
    block.className = 'content-block';
    const pre = document.createElement('pre');
    const code = document.createElement('code');
    code.textContent = embeddedCode.code;
    pre.appendChild(code);
    block.appendChild(pre);
    target.appendChild(block);
  }

  if (node.code?.text) {
    const block = document.createElement('div');
    block.className = 'content-block';
    const pre = document.createElement('pre');
    const code = document.createElement('code');
    code.textContent = node.code.text;
    pre.appendChild(code);
    block.appendChild(pre);
    target.appendChild(block);
  }

  if (node.image?.url) {
    const block = document.createElement('figure');
    block.className = 'content-block image-block';
    const image = document.createElement('img');
    image.src = node.image.url;
    image.alt = cleanTitle(node, { compact: true });
    image.loading = 'lazy';
    image.addEventListener('error', () => {
      image.style.display = 'none';
      block.classList.add('image-failed');
    });
    const link = document.createElement('a');
    link.className = 'image-link';
    link.href = node.image.url;
    link.target = '_blank';
    link.rel = 'noreferrer';
    link.textContent = '打开原图';
    block.append(image, link);
    target.appendChild(block);
  }
}

function selectNode(id) {
  state.selectedId = id;
  renderDetail();
  document.querySelectorAll('.tree-node.is-selected').forEach((node) => {
    node.classList.remove('is-selected');
  });
  document.querySelector(`.tree-node[data-id="${CSS.escape(id)}"]`)?.classList.add('is-selected');
}

function renderDetail() {
  const record = state.selectedId ? state.nodeById.get(state.selectedId) : null;
  if (!record) {
    el.detailPath.textContent = '点击左侧知识点查看详情';
    el.detailTitle.textContent = '请选择知识点';
    el.detailBody.textContent = '左侧大纲用于定位知识点，点击任意一行后这里会显示路径、子知识点、图片、代码或原始说明。';
    el.detailStar.disabled = true;
    el.detailMaster.disabled = true;
    return;
  }

  el.detailStar.disabled = false;
  el.detailMaster.disabled = false;
  el.detailPath.textContent = record.path.slice(0, -1).join(' / ') || '顶层主题';
  el.detailTitle.textContent = record.title;
  el.detailBody.replaceChildren();

  const meta = document.createElement('div');
  meta.className = 'detail-meta';
  meta.appendChild(createPill(`第 ${record.depth} 层`, ''));
  if (record.flagged) meta.appendChild(createPill('重点', 'flag'));
  if (state.starred.has(record.id)) meta.appendChild(createPill('已收藏', 'done'));
  if (state.mastered.has(record.id)) meta.appendChild(createPill('已掌握', 'done'));
  el.detailBody.appendChild(meta);

  appendDetailText(el.detailBody, record);
  appendNodeExtras(el.detailBody, record.raw);
  appendDetailChildren(el.detailBody, record);
  appendBookMatches(el.detailBody, record);

  el.detailStar.textContent = state.starred.has(record.id) ? '取消收藏' : '收藏';
  el.detailMaster.textContent = state.mastered.has(record.id) ? '取消掌握' : '掌握';
}

function appendDetailText(target, record) {
  const hasChildren = Boolean(record.raw.children?.length);
  const hasExtras = hasNodeExtras(record.raw);
  if (hasChildren || hasExtras) return;

  const paragraph = document.createElement('p');
  paragraph.className = 'detail-note';
  paragraph.textContent = record.title;
  target.appendChild(paragraph);
}

function appendDetailChildren(target, record) {
  const children = record.raw.children || [];
  if (!children.length) return;

  const section = document.createElement('div');
  section.className = 'detail-section';
  const title = document.createElement('h4');
  title.textContent = '下级知识点';
  const list = document.createElement('div');
  list.className = 'detail-child-list';

  children.forEach((child) => {
    const childRecord = state.nodeById.get(child.id);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'detail-child';
    button.textContent = cleanTitle(child, { compact: true });
    button.addEventListener('click', () => {
      if (!childRecord) return;
      revealNode(childRecord.id);
      selectNode(childRecord.id);
    });
    list.appendChild(button);
  });

  section.append(title, list);
  target.appendChild(section);
}

function revealNode(id) {
  const record = state.nodeById.get(id);
  if (!record) return;
  record.ancestorIds.forEach((ancestorId) => {
    const node = document.querySelector(`.tree-node[data-id="${CSS.escape(ancestorId)}"]`);
    if (node) node.open = true;
  });
}

async function loadBookIndex() {
  try {
    const response = await fetch('data/book-index.json');
    if (!response.ok) throw new Error('missing');
    const index = await response.json();
    index.pages = (index.pages || []).map((page) => ({
      ...page,
      searchText: normalizeBookText(page.text || ''),
    }));
    const sectionByNumber = new Map();
    (index.sections || []).forEach((section) => {
      section.normalizedTitle = normalizeSectionTitle(section.title);
      sectionByNumber.set(section.number, section);
    });
    (index.sections || []).forEach((section) => {
      section.contextTitles = parentSectionNumbers(section.number)
        .map((number) => sectionByNumber.get(number)?.title)
        .filter(Boolean);
      section.contextText = normalizeSectionTitle([section.title, ...section.contextTitles].join(' '));
    });
    state.bookIndex = index;
    state.bookReady = true;
    el.bookStatus.textContent = `已加载教材索引：${index.indexedPages || index.pages.length}/${index.pageCount || index.pages.length} 页`;
  } catch {
    state.bookIndex = null;
    state.bookReady = false;
    el.bookStatus.textContent = '未找到教材索引。运行 python3 scripts/extract_book_index.py 后可启用教材搜索。';
  }
}

function normalizeBookText(text) {
  return String(text).toLowerCase().replace(/\s+/g, ' ').trim();
}

function searchBook(query, limit = 6) {
  if (!state.bookIndex || !query.trim()) return [];
  const normalizedQuery = normalizeBookText(query);
  const terms = buildSearchTerms(query);

  return state.bookIndex.pages
    .map((page) => {
      let score = 0;
      if (page.searchText.includes(normalizedQuery)) {
        score += 20 + countOccurrences(page.searchText, normalizedQuery) * 8;
      }
      terms.forEach((term) => {
        if (term !== normalizedQuery && page.searchText.includes(term)) {
          score += countOccurrences(page.searchText, term) * Math.min(6, Math.max(2, term.length));
        }
      });
      return score > 0 ? { page, score, snippet: makeSnippet(page.text, query, terms) } : null;
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score || a.page.page - b.page.page)
    .slice(0, limit);
}

function buildSearchTerms(query) {
  const compact = normalizeBookText(query);
  const roughTerms = compact
    .split(/[^\p{Script=Han}a-z0-9+#.]+/iu)
    .map((term) => term.trim())
    .filter((term) => term.length >= 2);
  return [...new Set([compact, ...roughTerms])];
}

function countOccurrences(text, term) {
  if (!term) return 0;
  let count = 0;
  let index = text.indexOf(term);
  while (index !== -1) {
    count += 1;
    index = text.indexOf(term, index + term.length);
  }
  return count;
}

function makeSnippet(text, query, terms) {
  const normalized = normalizeBookText(text);
  const candidates = [normalizeBookText(query), ...terms].filter(Boolean);
  let hit = -1;
  let hitTerm = candidates[0] || '';
  for (const term of candidates) {
    hit = normalized.indexOf(term);
    if (hit >= 0) {
      hitTerm = term;
      break;
    }
  }
  const start = Math.max(0, hit - 90);
  const end = Math.min(text.length, (hit >= 0 ? hit : 0) + Math.max(140, hitTerm.length + 100));
  return `${start > 0 ? '...' : ''}${text.slice(start, end).replace(/\s+/g, ' ').trim()}${end < text.length ? '...' : ''}`;
}

function appendBookMatches(target, record) {
  const section = document.createElement('div');
  section.className = 'detail-section book-match-section';
  const title = document.createElement('h4');
  title.textContent = '教材关联';
  section.appendChild(title);

  if (!state.bookReady) {
    const empty = document.createElement('p');
    empty.className = 'muted';
    empty.textContent = '尚未生成教材索引，运行 python3 scripts/extract_book_index.py 后会自动显示相关页码。';
    section.appendChild(empty);
    target.appendChild(section);
    return;
  }

  const sectionMatch = findBestSection(record);
  if (sectionMatch) {
    const sectionCard = createSectionMatch(sectionMatch, record);
    section.appendChild(sectionCard);
    target.appendChild(section);
    return;
  }

  const query = buildRecordBookQuery(record);
  const matches = searchBook(query, 5);
  if (!matches.length) {
    const empty = document.createElement('p');
    empty.className = 'muted';
    empty.textContent = `未在教材索引中找到“${record.title}”的直接匹配。`;
    section.appendChild(empty);
    target.appendChild(section);
    return;
  }

  const list = document.createElement('div');
  list.className = 'book-results compact';
  matches.forEach((match) => {
    list.appendChild(createBookResult(match, record.title));
  });
  section.appendChild(list);
  target.appendChild(section);
}

function normalizeSectionTitle(text) {
  return String(text)
    .toLowerCase()
    .replace(/[第章节（）()、，,。\s/\\-]/g, '')
    .trim();
}

function parentSectionNumbers(number) {
  if (number.startsWith('第')) return [];
  const parts = number.split('.');
  const parents = [];
  while (parts.length > 1) {
    parts.pop();
    parents.push(parts.join('.'));
  }
  return parents;
}

function findBestSection(record) {
  const sections = state.bookIndex?.sections || [];
  if (!sections.length) return null;

  const titleKey = normalizeSectionTitle(record.title);
  if (!titleKey) return null;

  const root = record.path[0];
  const hints = ROOT_SECTION_HINTS[root] || [];
  const pathKeys = record.path.map(normalizeSectionTitle).filter(Boolean);

  const scored = sections.map((section) => {
    let score = 0;
    const sectionTitle = section.normalizedTitle || normalizeSectionTitle(section.title);
    const contextText = section.contextText || sectionTitle;

    if (sectionTitle === titleKey) score += 120;
    else if (titleKey.length >= 3 && sectionTitle.includes(titleKey)) score += 80;
    else if (sectionTitle.length >= 3 && titleKey.includes(sectionTitle)) score += 55;

    const chapterNumber = section.number.replace(/^第/, '').replace(/章$/, '');
    if (hints.some((hint) => section.number === hint || section.number.startsWith(`${hint}.`) || chapterNumber === hint)) {
      score += 55;
    } else if (hints.length) {
      score -= 25;
    }

    pathKeys.slice(1, -1).forEach((key) => {
      if (key.length >= 2 && contextText.includes(key)) score += 18;
    });

    if (record.depth <= 2 && hints.some((hint) => section.number === hint || section.number === `第${hint}章`)) {
      score += 40;
    }

    return { section, score };
  }).filter((item) => item.score >= 75);

  scored.sort((a, b) => b.score - a.score || a.section.level - b.section.level || a.section.pdfPage - b.section.pdfPage);
  return scored[0]?.section || null;
}

function createSectionMatch(section, record) {
  const wrapper = document.createElement('div');
  wrapper.className = 'section-match';

  const head = document.createElement('div');
  head.className = 'section-match-head';
  const label = document.createElement('span');
  label.className = 'pill done';
  label.textContent = '按章节匹配';
  const title = document.createElement('strong');
  title.textContent = `${section.number} ${section.title}`;
  head.append(label, title);

  const pages = document.createElement('p');
  pages.className = 'muted';
  const pdfRange = section.pdfPage === section.endPdfPage ? `PDF 第 ${section.pdfPage} 页` : `PDF 第 ${section.pdfPage}-${section.endPdfPage} 页`;
  pages.textContent = `教材第 ${section.page} 页起，${pdfRange}`;

  const snippets = document.createElement('div');
  snippets.className = 'book-results compact';
  sectionSnippets(section, record.title).forEach((match) => {
    snippets.appendChild(createBookResult(match, record.title));
  });

  wrapper.append(head, pages, snippets);
  return wrapper;
}

function sectionSnippets(section, query) {
  const pages = state.bookIndex?.pages || [];
  const pageByNumber = new Map(pages.map((page) => [page.page, page]));
  const result = [];
  for (let pageNumber = section.pdfPage; pageNumber <= Math.min(section.endPdfPage, section.pdfPage + 2); pageNumber += 1) {
    const page = pageByNumber.get(pageNumber);
    if (!page) continue;
    result.push({
      page,
      score: 0,
      snippet: makeSnippet(page.text, query || section.title, buildSearchTerms(`${query || ''} ${section.title}`)),
    });
  }
  return result;
}

function buildRecordBookQuery(record) {
  const ancestors = record.path.slice(-3, -1).join(' ');
  return `${record.title} ${ancestors}`.trim();
}

function renderBookSearchResults() {
  const query = el.bookSearchInput.value.trim();
  el.bookSearchResults.replaceChildren();
  if (!state.bookReady) {
    const empty = document.createElement('p');
    empty.className = 'muted';
    empty.textContent = '教材索引尚未生成。';
    el.bookSearchResults.appendChild(empty);
    return;
  }
  if (!query) {
    const empty = document.createElement('p');
    empty.className = 'muted';
    empty.textContent = '输入关键词后搜索教材原文。';
    el.bookSearchResults.appendChild(empty);
    return;
  }

  const matches = searchBook(query, 8);
  if (!matches.length) {
    const empty = document.createElement('p');
    empty.className = 'muted';
    empty.textContent = '没有找到匹配内容。';
    el.bookSearchResults.appendChild(empty);
    return;
  }

  matches.forEach((match) => {
    el.bookSearchResults.appendChild(createBookResult(match, query));
  });
}

function createBookResult(match, query) {
  const item = document.createElement('article');
  item.className = 'book-result';
  const page = document.createElement('div');
  page.className = 'book-page';
  page.textContent = `第 ${match.page.page} 页`;
  const snippet = document.createElement('p');
  appendHighlighted(snippet, match.snippet, query.trim());
  item.append(page, snippet);
  return item;
}

function updateStats() {
  el.nodeCount.textContent = state.nodes.length;
  el.masteredCount.textContent = state.mastered.size;
  el.starredCount.textContent = state.starred.size;
}

function expandOrCollapse(open) {
  document.querySelectorAll('.tree-node').forEach((node) => {
    node.open = open;
  });
}

function candidateCards() {
  return state.nodes.filter((record) => {
    const topicOk = state.activeTopicId === 'all' || record.rootId === state.activeTopicId;
    return topicOk && matchesSearch(record) && matchesFilter(record);
  });
}

function drawCard(preferredId) {
  const cards = candidateCards();
  if (!cards.length) {
    state.currentCard = null;
    el.cardPath.textContent = '暂无卡片';
    el.cardTitle.textContent = '没有可复习的知识点';
    el.cardBody.textContent = '换一个筛选条件或清空搜索后再试。';
    return;
  }

  const preferred = preferredId ? cards.find((card) => card.id === preferredId) : null;
  const pool = cards.filter((card) => !state.mastered.has(card.id));
  state.currentCard = preferred || (pool.length ? pool : cards)[Math.floor(Math.random() * (pool.length ? pool.length : cards.length))];

  el.cardPath.textContent = state.currentCard.path.slice(0, -1).join(' / ') || '顶层主题';
  el.cardTitle.textContent = state.currentCard.title;
  el.cardBody.replaceChildren();

  const raw = state.currentCard.raw;
  if (raw.children?.length) {
    const intro = document.createElement('p');
    intro.textContent = '关联知识点：';
    const list = document.createElement('ul');
    raw.children.slice(0, 8).forEach((child) => {
      const item = document.createElement('li');
      item.textContent = cleanTitle(child, { compact: true });
      list.appendChild(item);
    });
    el.cardBody.append(intro, list);
  } else if (raw.code?.text) {
    const pre = document.createElement('pre');
    pre.textContent = raw.code.text.slice(0, 700);
    el.cardBody.appendChild(pre);
  } else if (raw.image?.url) {
    const image = document.createElement('img');
    image.src = raw.image.url;
    image.alt = state.currentCard.title;
    image.loading = 'lazy';
    image.className = 'card-image';
    const link = document.createElement('a');
    link.href = raw.image.url;
    link.target = '_blank';
    link.rel = 'noreferrer';
    link.textContent = '打开图片资料';
    image.addEventListener('error', () => {
      image.style.display = 'none';
    });
    el.cardBody.append(image, link);
  } else {
    el.cardBody.textContent = '这是一个叶子知识点，适合用来快速自测。';
  }

  el.cardStar.textContent = state.starred.has(state.currentCard.id) ? '取消收藏' : '收藏';
  el.cardMaster.textContent = state.mastered.has(state.currentCard.id) ? '取消掌握' : '掌握';
}

function bindEvents() {
  el.searchInput.addEventListener('input', () => {
    state.query = el.searchInput.value;
    render();
    drawCard();
  });
  el.viewFilter.addEventListener('change', () => {
    state.filter = el.viewFilter.value;
    render();
    drawCard();
  });
  el.expandAll.addEventListener('click', () => expandOrCollapse(true));
  el.collapseAll.addEventListener('click', () => expandOrCollapse(false));
  el.nextCard.addEventListener('click', () => drawCard());
  el.bookSearchButton.addEventListener('click', renderBookSearchResults);
  el.bookSearchInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') renderBookSearchResults();
  });
  el.cardStar.addEventListener('click', () => {
    if (!state.currentCard) return;
    toggleSet(state.starred, state.currentCard.id);
    saveReviewState();
    render();
    renderDetail();
    drawCard(state.currentCard.id);
  });
  el.cardMaster.addEventListener('click', () => {
    if (!state.currentCard) return;
    toggleSet(state.mastered, state.currentCard.id);
    saveReviewState();
    render();
    renderDetail();
    drawCard(state.currentCard.id);
  });
  el.detailStar.addEventListener('click', () => {
    if (!state.selectedId) return;
    toggleSet(state.starred, state.selectedId);
    saveReviewState();
    render();
    renderDetail();
    drawCard(state.currentCard?.id);
  });
  el.detailMaster.addEventListener('click', () => {
    if (!state.selectedId) return;
    toggleSet(state.mastered, state.selectedId);
    saveReviewState();
    render();
    renderDetail();
    drawCard(state.currentCard?.id);
  });
  el.openSidebar.addEventListener('click', () => document.body.classList.add('sidebar-open'));
  el.closeSidebar.addEventListener('click', () => document.body.classList.remove('sidebar-open'));
}

async function init() {
  loadReviewState();
  bindEvents();
  const response = await fetch('data/mind.json');
  if (!response.ok) throw new Error('无法读取 mind.json');
  state.data = await response.json();
  state.roots = [
    ...(state.data.leftChildren || []),
    ...(state.data.children || []),
    ...(state.data.rightChildren || []),
  ];
  flattenTree(state.roots);
  await loadBookIndex();
  render();
  renderDetail();
  drawCard();
}

init().catch((error) => {
  el.treeRoot.innerHTML = '';
  const empty = document.createElement('div');
  empty.className = 'empty-state';
  empty.textContent = `${error.message}。请通过本地服务器打开页面，例如 python3 -m http.server 5173。`;
  el.treeRoot.appendChild(empty);
});
