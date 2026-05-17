const STORAGE_KEY = 'soft-exam-review-state-v1';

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
  currentCard: null,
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
  el.cardStar.addEventListener('click', () => {
    if (!state.currentCard) return;
    toggleSet(state.starred, state.currentCard.id);
    saveReviewState();
    render();
    drawCard(state.currentCard.id);
  });
  el.cardMaster.addEventListener('click', () => {
    if (!state.currentCard) return;
    toggleSet(state.mastered, state.currentCard.id);
    saveReviewState();
    render();
    drawCard(state.currentCard.id);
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
  render();
  drawCard();
}

init().catch((error) => {
  el.treeRoot.innerHTML = '';
  const empty = document.createElement('div');
  empty.className = 'empty-state';
  empty.textContent = `${error.message}。请通过本地服务器打开页面，例如 python3 -m http.server 5173。`;
  el.treeRoot.appendChild(empty);
});
