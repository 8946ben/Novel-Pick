const state = {
  disliked: [],
  bookLabels: [],
  books: [],
  filteredBooks: [],
  showBlurb: false,
  currentSearchUrl: "",
  pagination: {
    currentPage: null,
    prevUrl: "",
    nextUrl: ""
  }
};

const elements = {
  searchUrl: document.querySelector("#searchUrl"),
  loadButton: document.querySelector("#loadButton"),
  resetButton: document.querySelector("#resetButton"),
  prevPageButton: document.querySelector("#prevPageButton"),
  nextPageButton: document.querySelector("#nextPageButton"),
  pageIndicator: document.querySelector("#pageIndicator"),
  statusBadge: document.querySelector("#statusBadge"),
  resultMeta: document.querySelector("#resultMeta"),
  searchInfo: document.querySelector("#searchInfo"),
  results: document.querySelector("#results"),
  dislikedCount: document.querySelector("#dislikedCount"),
  dislikedList: document.querySelector("#dislikedList"),
  manageSearch: document.querySelector("#manageSearch"),
  showBlurbToggle: document.querySelector("#showBlurbToggle"),
  resultCardTemplate: document.querySelector("#resultCardTemplate"),
  dislikedItemTemplate: document.querySelector("#dislikedItemTemplate")
};

function normalizeWhitespace(text) {
  return (text || "").replace(/\s+/g, " ").trim();
}

function normalizeMultiline(text) {
  return String(text || "")
    .replace(/\r/g, "")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function escapeHtml(text) {
  return String(text || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function setStatus(text) {
  elements.statusBadge.textContent = text;
}

function updatePaginationControls() {
  elements.prevPageButton.disabled = !state.pagination.prevUrl;
  elements.nextPageButton.disabled = !state.pagination.nextUrl;

  if (state.pagination.currentPage) {
    elements.pageIndicator.textContent = `当前页：第 ${state.pagination.currentPage} 页`;
    return;
  }

  elements.pageIndicator.textContent = state.currentSearchUrl ? "当前页：已加载" : "当前页：未加载";
}

function getDislikedIdSet() {
  return new Set(state.disliked.map((item) => item.novelId));
}

function getBookLabelMap() {
  return new Map(
    state.bookLabels.map((item) => [
      item.novelId,
      Array.isArray(item.labels) ? item.labels : []
    ])
  );
}

function extractNovelId(url) {
  try {
    const parsed = new URL(url);
    return parsed.searchParams.get("novelid") || parsed.searchParams.get("bookid") || "";
  } catch (error) {
    const match = String(url).match(/(?:novelid|bookid)=(\d+)/i);
    return match ? match[1] : "";
  }
}

function absoluteUrl(url, baseUrl) {
  try {
    return new URL(url, baseUrl).toString();
  } catch (error) {
    return url;
  }
}

function readPageFromUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    const pageKeys = ["page", "p", "offset"];

    for (const key of pageKeys) {
      const value = parsed.searchParams.get(key);
      if (value !== null && /^\d+$/.test(value)) {
        const numeric = Number(value);
        if (key === "offset") {
          return numeric + 1;
        }
        return numeric <= 0 ? 1 : numeric;
      }
    }
  } catch (error) {
    return null;
  }

  return null;
}

function findPaginationLink(doc, keywords, baseUrl) {
  const anchors = Array.from(doc.querySelectorAll("a[href]"));

  for (const anchor of anchors) {
    const text = normalizeWhitespace(anchor.textContent);
    if (!text) {
      continue;
    }

    if (keywords.some((keyword) => text.includes(keyword))) {
      return absoluteUrl(anchor.getAttribute("href"), baseUrl);
    }
  }

  return "";
}

function parsePagination(doc, finalUrl) {
  const prevUrl = findPaginationLink(doc, ["上一页", "上一", "上一章"], finalUrl);
  const nextUrl = findPaginationLink(doc, ["下一页", "下一", "下一章"], finalUrl);

  let currentPage =
    readPageFromUrl(finalUrl) ||
    Number(
      normalizeWhitespace(
        doc.querySelector(".current, .on, .curr, strong")?.textContent || ""
      )
    ) ||
    null;

  if (!currentPage && !prevUrl && !nextUrl) {
    currentPage = 1;
  }

  return {
    currentPage,
    prevUrl,
    nextUrl
  };
}

function formatNumber(value) {
  if (value === null || value === undefined || value === "") {
    return "未知";
  }

  const numeric = Number(String(value).replace(/,/g, ""));
  if (Number.isFinite(numeric)) {
    return new Intl.NumberFormat("zh-CN").format(numeric);
  }

  return String(value);
}

function matchLabelValue(text, label) {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`${escaped}[：:]?\\s*([^\\n]+)`);
  return text.match(regex)?.[1]?.trim() || "";
}

function extractBlockBetween(text, startLabel, endLabels = []) {
  const startIndex = text.indexOf(startLabel);
  if (startIndex === -1) {
    return "";
  }

  const slice = text.slice(startIndex + startLabel.length);
  let endIndex = slice.length;
  for (const label of endLabels) {
    const index = slice.indexOf(label);
    if (index !== -1 && index < endIndex) {
      endIndex = index;
    }
  }

  return normalizeMultiline(slice.slice(0, endIndex));
}

function parseSearchRow(rawText, title) {
  const normalized = normalizeWhitespace(rawText);
  const titleIndex = normalized.indexOf(title);
  const author = titleIndex > 0 ? normalized.slice(0, titleIndex).trim() : "";
  const afterTitle = titleIndex >= 0 ? normalized.slice(titleIndex + title.length).trim() : normalized;

  const statusMatch = afterTitle.match(/^(.*?\b(?:连载|完结|暂停)\b)/);
  const primaryTail = statusMatch ? statusMatch[1].trim() : afterTitle;
  const numbers = afterTitle.match(/\d[\d,]*/g) || [];
  const updatedAtMatch = normalized.match(/\d{4}-\d{2}-\d{2}(?:\s+\d{2}:\d{2}:\d{2})?/);

  return {
    author,
    primaryLine: normalizeWhitespace([author, title, primaryTail].filter(Boolean).join(" ")),
    wordCount: numbers[0] || "",
    articlePoints: numbers[1] || "",
    updatedAt: updatedAtMatch ? updatedAtMatch[0] : ""
  };
}

function createFallbackBook(link, baseUrl) {
  const title = normalizeWhitespace(link.textContent);
  const url = absoluteUrl(link.getAttribute("href"), baseUrl);
  const novelId = extractNovelId(url);
  const row = link.closest("tr, li, dl, div") || link.parentElement;
  const rawText = normalizeWhitespace(row?.textContent || "");
  const basic = parseSearchRow(rawText, title);

  return {
    novelId,
    title,
    url,
    author: basic.author,
    articlePoints: basic.articlePoints,
    wordCount: basic.wordCount,
    primaryLine: basic.primaryLine || title,
    metricsLine: basic.articlePoints ? `文章积分：${formatNumber(basic.articlePoints)}` : "详细指标待补充",
    wordCountLine: basic.wordCount ? `全文字数：${formatNumber(basic.wordCount)}字` : "全文字数：未知",
    tagsLine: "内容标签：待补充",
    blurb: "",
    rawText,
    updatedAt: basic.updatedAt,
    detailLoaded: false
  };
}

function extractBookCandidates(doc, baseUrl) {
  const linkMap = new Map();
  const links = Array.from(doc.querySelectorAll('a[href*="onebook.php"], a[href*="novelid="], a[href*="bookid="]'));

  for (const link of links) {
    const title = normalizeWhitespace(link.textContent);
    if (!title || title.length < 2) {
      continue;
    }

    const url = absoluteUrl(link.getAttribute("href"), baseUrl);
    const novelId = extractNovelId(url);
    if (!novelId || linkMap.has(novelId)) {
      continue;
    }

    linkMap.set(novelId, createFallbackBook(link, baseUrl));
  }

  return Array.from(linkMap.values());
}

function pickFirstText(doc, selectors) {
  for (const selector of selectors) {
    const node = doc.querySelector(selector);
    const text = normalizeMultiline(node?.textContent || "");
    if (text) {
      return text;
    }
  }
  return "";
}

function parseDetailPage(html, baseBook) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");
  const fullText = normalizeMultiline(doc.body?.innerText || doc.body?.textContent || "");

  const title = normalizeWhitespace(
    pickFirstText(doc, [
      "h1 span[itemprop='name']",
      "h1",
      ".bigtext",
      "title"
    ])
  ) || baseBook.title;

  const author = normalizeWhitespace(
    matchLabelValue(fullText, "作者") ||
    pickFirstText(doc, [
      "span[itemprop='author']",
      "a[href*='authorid=']"
    ])
  ) || baseBook.author;

  const tags = normalizeWhitespace(matchLabelValue(fullText, "内容标签"));
  const wordCount = matchLabelValue(fullText, "全文字数") || baseBook.wordCount;
  const articlePoints = matchLabelValue(fullText, "文章积分") || baseBook.articlePoints;
  const comments = matchLabelValue(fullText, "总书评数");
  const favorites = matchLabelValue(fullText, "当前被收藏数");
  const nutrient = matchLabelValue(fullText, "营养液数");
  const oneLine = normalizeWhitespace(matchLabelValue(fullText, "一句话简介"));

  let blurb = pickFirstText(doc, [
    "#novelintro",
    ".novelintro",
    "[id*='novelintro']",
    ".smallreadbody",
    ".readsmall",
    "div[style*='word-break']"
  ]);

  if (!blurb) {
    blurb = extractBlockBetween(fullText, "文案：", ["内容标签", "一句话简介", "立意：", "作品简评"]);
  }

  if (!blurb && oneLine) {
    blurb = oneLine;
  }

  const classification = normalizeWhitespace(
    matchLabelValue(fullText, "类型") ||
    matchLabelValue(fullText, "作品视角")
  );

  let primaryLine = baseBook.primaryLine;
  if (author || classification) {
    primaryLine = normalizeWhitespace(
      [author, title, classification].filter(Boolean).join(" ")
    );
  }

  const metrics = [];
  if (comments) metrics.push(`总书评数：${formatNumber(comments)}`);
  if (favorites) metrics.push(`当前被收藏数：${formatNumber(favorites)}`);
  if (nutrient) metrics.push(`营养液数：${formatNumber(nutrient)}`);
  if (articlePoints) metrics.push(`文章积分：${formatNumber(articlePoints)}`);

  return {
    ...baseBook,
    title,
    author,
    primaryLine,
    metricsLine: metrics.join("  ") || baseBook.metricsLine,
    wordCountLine: wordCount ? `全文字数：${formatNumber(wordCount)}字` : baseBook.wordCountLine,
    tagsLine: tags ? `内容标签： ${tags}` : baseBook.tagsLine,
    blurb: blurb || "",
    detailLoaded: true
  };
}

function applyStoredLabels(book) {
  const labelMap = getBookLabelMap();
  const labels = labelMap.get(book.novelId) || [];
  return {
    ...book,
    impressionLabels: labels
  };
}

function updateFilteredBooks() {
  const dislikedSet = getDislikedIdSet();
  state.filteredBooks = state.books
    .map((book) => applyStoredLabels(book))
    .filter((book) => !dislikedSet.has(book.novelId));
  renderResults();
}

function renderResults() {
  elements.results.innerHTML = "";
  elements.resultMeta.textContent = `${state.filteredBooks.length} / ${state.books.length}`;

  if (!state.books.length) {
    elements.results.innerHTML = '<div class="empty-state">还没有加载任何晋江检索结果。</div>';
    return;
  }

  if (!state.filteredBooks.length) {
    elements.results.innerHTML = '<div class="empty-state">当前页所有识别到的书都已被标记为“不感兴趣”。</div>';
    return;
  }

  for (const book of state.filteredBooks) {
    const fragment = elements.resultCardTemplate.content.cloneNode(true);
    const root = fragment.querySelector(".result-card");
    const link = fragment.querySelector(".book-link");
    const bookId = fragment.querySelector(".book-id");
    const primary = fragment.querySelector(".book-primary");
    const metrics = fragment.querySelector(".book-metrics");
    const words = fragment.querySelector(".book-words");
    const tags = fragment.querySelector(".book-tags");
    const blurbWrap = fragment.querySelector(".book-blurb-wrap");
    const blurb = fragment.querySelector(".book-blurb");
    const impressionTags = fragment.querySelector(".impression-tags");
    const addLabelButton = fragment.querySelector(".add-label");
    const dislikeButton = fragment.querySelector(".mark-disliked");

    link.textContent = book.title;
    link.href = book.url;
    bookId.textContent = `ID ${book.novelId}${book.detailLoaded ? "" : " · 详情补充中"}`;
    primary.textContent = book.primaryLine || "基础信息暂未识别";
    metrics.textContent = book.metricsLine || "详细指标待补充";
    words.textContent = book.wordCountLine || "全文字数：未知";
    tags.textContent = book.tagsLine || "内容标签：待补充";
    blurb.textContent = book.blurb || "暂无文案";
    blurbWrap.hidden = !state.showBlurb;

    for (const label of book.impressionLabels || []) {
      const chip = document.createElement("span");
      chip.className = "impression-chip";
      chip.textContent = label;
      impressionTags.appendChild(chip);
    }

    addLabelButton.addEventListener("click", async () => {
      await addBookLabel(book);
    });

    dislikeButton.addEventListener("click", async () => {
      await addDislikedBook(book);
    });

    root.dataset.novelId = book.novelId;
    elements.results.appendChild(fragment);
  }
}

function renderDislikedList() {
  const keyword = normalizeWhitespace(elements.manageSearch.value).toLowerCase();
  elements.dislikedList.innerHTML = "";
  elements.dislikedCount.textContent = `${state.disliked.length} 本`;

  const filtered = state.disliked.filter((item) => {
    if (!keyword) return true;
    return item.title.toLowerCase().includes(keyword);
  });

  if (!filtered.length) {
    elements.dislikedList.innerHTML = '<div class="empty-state">还没有已屏蔽作品，或者当前搜索没有匹配项。</div>';
    return;
  }

  for (const item of filtered) {
    const fragment = elements.dislikedItemTemplate.content.cloneNode(true);
    const link = fragment.querySelector(".disliked-link");
    const note = fragment.querySelector(".disliked-note");
    const time = fragment.querySelector(".disliked-time");
    const removeButton = fragment.querySelector(".remove-disliked");

    link.textContent = item.title;
    link.href = item.url;
    note.textContent = item.note ? `备注：${item.note}` : "未填写备注";
    time.textContent = `最近更新：${new Date(item.updatedAt || item.createdAt).toLocaleString("zh-CN")}`;

    removeButton.addEventListener("click", async () => {
      await removeDislikedBook(item.novelId);
    });

    elements.dislikedList.appendChild(fragment);
  }
}

async function fetchJson(url, options = {}) {
  const response = await fetch(url, {
    headers: {
      "Content-Type": "application/json"
    },
    ...options
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.detail || data.error || "Request failed.");
  }

  return data;
}

async function loadDislikedBooks() {
  const data = await fetchJson("/api/disliked");
  state.disliked = data.items || [];
  renderDislikedList();
  updateFilteredBooks();
}

async function loadBookLabels() {
  const data = await fetchJson("/api/book-labels");
  state.bookLabels = data.items || [];
  updateFilteredBooks();
}

async function addDislikedBook(book) {
  const note = window.prompt(`可选：给《${book.title}》留个备注`, "") || "";
  const data = await fetchJson("/api/disliked", {
    method: "POST",
    body: JSON.stringify({
      novelId: book.novelId,
      title: book.title,
      url: book.url,
      note
    })
  });

  state.disliked = data.items || [];
  renderDislikedList();
  updateFilteredBooks();
}

async function removeDislikedBook(novelId) {
  const data = await fetchJson(`/api/disliked/${encodeURIComponent(novelId)}`, {
    method: "DELETE"
  });
  state.disliked = data.items || [];
  renderDislikedList();
  updateFilteredBooks();
}

async function addBookLabel(book) {
  const label = (window.prompt(`给《${book.title}》添加一个印象标签`, "") || "").trim();
  if (!label) {
    return;
  }

  const data = await fetchJson("/api/book-labels", {
    method: "POST",
    body: JSON.stringify({
      novelId: book.novelId,
      title: book.title,
      url: book.url,
      label
    })
  });

  state.bookLabels = data.items || [];
  updateFilteredBooks();
}

function resetResults() {
  state.books = [];
  state.filteredBooks = [];
  state.currentSearchUrl = "";
  state.pagination = {
    currentPage: null,
    prevUrl: "",
    nextUrl: ""
  };
  elements.searchInfo.textContent = "";
  renderResults();
  setStatus("待开始");
  updatePaginationControls();
}

async function enrichBooks(books) {
  const concurrency = 3;
  let completed = 0;
  let cursor = 0;

  async function worker() {
    while (cursor < books.length) {
      const index = cursor;
      cursor += 1;
      const book = books[index];

      try {
        const data = await fetchJson(`/api/fetch-page?url=${encodeURIComponent(book.url)}`);
        state.books[index] = parseDetailPage(data.html, book);
      } catch (error) {
        state.books[index] = {
          ...book,
          blurb: book.blurb || "",
          detailLoaded: false
        };
      } finally {
        completed += 1;
        setStatus(`补充详情 ${completed}/${books.length}`);
        updateFilteredBooks();
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, books.length) }, () => worker()));
}

async function loadSearchResults(urlOverride = "") {
  const normalizedOverride = typeof urlOverride === "string" ? urlOverride : "";
  const rawUrl = (normalizedOverride || elements.searchUrl.value).trim();
  if (!rawUrl) {
    window.alert("请先粘贴晋江筛选结果页 URL。");
    return;
  }

  setStatus("加载中");
  elements.searchInfo.innerHTML = "";

  try {
    const data = await fetchJson(`/api/fetch-page?url=${encodeURIComponent(rawUrl)}`);
    const parser = new DOMParser();
    const doc = parser.parseFromString(data.html, "text/html");
    const books = extractBookCandidates(doc, data.finalUrl);
    const pagination = parsePagination(doc, data.finalUrl);

    state.books = books;
    state.currentSearchUrl = data.finalUrl;
    state.pagination = pagination;
    elements.searchUrl.value = data.finalUrl;
    updateFilteredBooks();
    updatePaginationControls();

    const pageTitle = normalizeWhitespace(doc.title) || "未识别标题";
    elements.searchInfo.innerHTML = `
      <div>页面标题：${escapeHtml(pageTitle)}</div>
      <div>实际抓取地址：<a href="${escapeHtml(data.finalUrl)}" target="_blank" rel="noreferrer">${escapeHtml(data.finalUrl)}</a></div>
      <div>分页状态：${pagination.currentPage ? `第 ${pagination.currentPage} 页` : "页码未识别"}${pagination.prevUrl || pagination.nextUrl ? "，可直接用上方按钮翻页" : ""}</div>
      <div>先从检索页识别到 ${books.length} 本作品，接下来会继续补充收藏、书评、标签和文案。</div>
    `;

    if (books.length) {
      await enrichBooks(books);
    }

    setStatus("已完成");
  } catch (error) {
    resetResults();
    elements.searchInfo.innerHTML = `<div class="empty-state">${escapeHtml(error.message)}</div>`;
    setStatus("失败");
  }
}

function initializeShowBlurbToggle() {
  state.showBlurb = localStorage.getItem("jjwxc-show-blurb") === "1";
  elements.showBlurbToggle.checked = state.showBlurb;

  elements.showBlurbToggle.addEventListener("change", () => {
    state.showBlurb = elements.showBlurbToggle.checked;
    localStorage.setItem("jjwxc-show-blurb", state.showBlurb ? "1" : "0");
    renderResults();
  });
}

elements.loadButton.addEventListener("click", loadSearchResults);
elements.resetButton.addEventListener("click", resetResults);
elements.prevPageButton.addEventListener("click", () => {
  if (state.pagination.prevUrl) {
    loadSearchResults(state.pagination.prevUrl);
  }
});
elements.nextPageButton.addEventListener("click", () => {
  if (state.pagination.nextUrl) {
    loadSearchResults(state.pagination.nextUrl);
  }
});
elements.manageSearch.addEventListener("input", renderDislikedList);

initializeShowBlurbToggle();

loadDislikedBooks().catch((error) => {
  elements.dislikedList.innerHTML = `<div class="empty-state">${escapeHtml(error.message)}</div>`;
});
loadBookLabels().catch(() => {});

renderResults();
updatePaginationControls();
