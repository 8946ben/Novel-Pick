const state = {
  disliked: [],
  interested: [],
  bookLabels: [],
  books: [],
  filteredBooks: [],
  showBlurb: false,
  includeInterested: false,
  includeDisliked: false,
  wordCountPreset: "all",
  favoriteCountPreset: "all",
  defaultSearchUrls: [],
  hasAutoLoadedDefaultUrl: false,
  currentSearchUrl: "",
  pagination: {
    currentPage: null,
    prevUrl: "",
    nextUrl: ""
  }
};

const elements = {
  searchTabButton: document.querySelector("#searchTabButton"),
  manageTabButton: document.querySelector("#manageTabButton"),
  searchTabPanel: document.querySelector("#searchTabPanel"),
  manageTabPanel: document.querySelector("#manageTabPanel"),
  searchUrl: document.querySelector("#searchUrl"),
  loadButton: document.querySelector("#loadButton"),
  resetButton: document.querySelector("#resetButton"),
  saveDefaultUrlButton: document.querySelector("#saveDefaultUrlButton"),
  prevPageButton: document.querySelector("#prevPageButton"),
  nextPageButton: document.querySelector("#nextPageButton"),
  pageIndicator: document.querySelector("#pageIndicator"),
  statusBadge: document.querySelector("#statusBadge"),
  resultMeta: document.querySelector("#resultMeta"),
  searchInfo: document.querySelector("#searchInfo"),
  results: document.querySelector("#results"),
  defaultUrlCount: document.querySelector("#defaultUrlCount"),
  defaultUrlList: document.querySelector("#defaultUrlList"),
  wordCountPreset: document.querySelector("#wordCountPreset"),
  wordCountCustomRow: document.querySelector("#wordCountCustomRow"),
  wordCountMin: document.querySelector("#wordCountMin"),
  wordCountMax: document.querySelector("#wordCountMax"),
  favoriteCountPreset: document.querySelector("#favoriteCountPreset"),
  favoriteCountCustomRow: document.querySelector("#favoriteCountCustomRow"),
  favoriteCountMin: document.querySelector("#favoriteCountMin"),
  favoriteCountMax: document.querySelector("#favoriteCountMax"),
  interestedCount: document.querySelector("#interestedCount"),
  interestedList: document.querySelector("#interestedList"),
  dislikedCount: document.querySelector("#dislikedCount"),
  dislikedList: document.querySelector("#dislikedList"),
  interestedSearch: document.querySelector("#interestedSearch"),
  manageSearch: document.querySelector("#manageSearch"),
  labelSearch: document.querySelector("#labelSearch"),
  labelSummaryCount: document.querySelector("#labelSummaryCount"),
  labelSummaryList: document.querySelector("#labelSummaryList"),
  includeInterestedToggle: document.querySelector("#includeInterestedToggle"),
  includeDislikedToggle: document.querySelector("#includeDislikedToggle"),
  showBlurbToggle: document.querySelector("#showBlurbToggle"),
  resultCardTemplate: document.querySelector("#resultCardTemplate"),
  interestedItemTemplate: document.querySelector("#interestedItemTemplate"),
  dislikedItemTemplate: document.querySelector("#dislikedItemTemplate"),
  defaultUrlItemTemplate: document.querySelector("#defaultUrlItemTemplate"),
  labelSummaryItemTemplate: document.querySelector("#labelSummaryItemTemplate")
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

function htmlToStructuredText(html) {
  if (!html) {
    return "";
  }

  return normalizeMultiline(
    String(html)
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/p>/gi, "\n\n")
      .replace(/<\/div>/gi, "\n")
      .replace(/<[^>]+>/g, "")
  );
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

function getInterestedIdSet() {
  return new Set(state.interested.map((item) => item.novelId));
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

function parseNumericValue(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const numeric = Number(String(value).replace(/[^\d.-]/g, ""));
  return Number.isFinite(numeric) ? numeric : null;
}

function matchLabelValue(text, label) {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`${escaped}[：:]?\\s*([^\\n]+)`);
  return text.match(regex)?.[1]?.trim() || "";
}

function matchLineLabelValue(text, label) {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`(?:^|\\n)\\s*${escaped}[：:]\\s*([^\\n]+)`, "m");
  return text.match(regex)?.[1]?.trim() || "";
}

function isUsableAuthor(value, title = "") {
  const normalized = normalizeWhitespace(value);
  if (!normalized) {
    return false;
  }
  if (["榜", "-", "作者", "未知"].includes(normalized)) {
    return false;
  }
  if (title && normalized === normalizeWhitespace(title)) {
    return false;
  }
  return true;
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
  let primaryTail = statusMatch ? statusMatch[1].trim() : afterTitle;
  if (title && primaryTail.startsWith(title)) {
    primaryTail = primaryTail.slice(title.length).trim();
  }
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
    favoriteCount: null,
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

function pickFirstStructuredText(doc, selectors) {
  for (const selector of selectors) {
    const node = doc.querySelector(selector);
    const text = htmlToStructuredText(node?.innerHTML || "");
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

  const parsedAuthor = normalizeWhitespace(
    matchLineLabelValue(fullText, "作者") ||
    matchLabelValue(fullText, "作者") ||
    pickFirstText(doc, [
      "span[itemprop='author']",
      "a[href*='authorid=']"
    ])
  );
  const author = isUsableAuthor(parsedAuthor, title)
    ? parsedAuthor
    : (isUsableAuthor(baseBook.author, title) ? baseBook.author : "");

  const tags = normalizeWhitespace(matchLabelValue(fullText, "内容标签"));
  const wordCount = matchLabelValue(fullText, "全文字数") || baseBook.wordCount;
  const articlePoints = matchLabelValue(fullText, "文章积分") || baseBook.articlePoints;
  const comments = matchLabelValue(fullText, "总书评数");
  const favorites = matchLabelValue(fullText, "当前被收藏数");
  const nutrient = matchLabelValue(fullText, "营养液数");
  const oneLine = normalizeWhitespace(matchLabelValue(fullText, "一句话简介"));

  let blurb = pickFirstStructuredText(doc, [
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
    wordCount: parseNumericValue(wordCount) ?? baseBook.wordCount,
    favoriteCount: parseNumericValue(favorites),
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

function moveCaretToEnd(element) {
  const selection = window.getSelection();
  const range = document.createRange();
  range.selectNodeContents(element);
  range.collapse(false);
  selection.removeAllRanges();
  selection.addRange(range);
}

function updateFilteredBooks() {
  const dislikedSet = getDislikedIdSet();
  const interestedSet = getInterestedIdSet();
  state.filteredBooks = state.books
    .map((book) => applyStoredLabels(book))
    .filter((book) => {
      const isInterested = interestedSet.has(book.novelId);
      const isDisliked = dislikedSet.has(book.novelId);
      if (isInterested && !state.includeInterested) {
        return false;
      }
      if (isDisliked && !state.includeDisliked) {
        return false;
      }
      if (!matchesWordCountFilter(book)) {
        return false;
      }
      if (!matchesFavoriteCountFilter(book)) {
        return false;
      }
      return true;
    });
  renderResults();
}

function isInRange(value, min, max) {
  if (value === null || value === undefined) {
    return false;
  }
  if (min !== null && value < min) {
    return false;
  }
  if (max !== null && value > max) {
    return false;
  }
  return true;
}

function matchesWordCountFilter(book) {
  const value = parseNumericValue(book.wordCount);
  switch (state.wordCountPreset) {
    case "gt100w":
      return isInRange(value, 1000000, null);
    case "50w-100w":
      return isInRange(value, 500000, 1000000);
    case "20w-50w":
      return isInRange(value, 200000, 500000);
    case "10w-20w":
      return isInRange(value, 100000, 200000);
    case "lt10w":
      return isInRange(value, 0, 100000);
    case "custom":
      return isInRange(
        value,
        parseNumericValue(elements.wordCountMin.value),
        parseNumericValue(elements.wordCountMax.value)
      );
    default:
      return true;
  }
}

function matchesFavoriteCountFilter(book) {
  const value = parseNumericValue(book.favoriteCount);
  switch (state.favoriteCountPreset) {
    case "custom":
      return isInRange(
        value,
        parseNumericValue(elements.favoriteCountMin.value),
        parseNumericValue(elements.favoriteCountMax.value)
      );
    default:
      return true;
  }
}

function renderResults() {
  elements.results.innerHTML = "";
  elements.resultMeta.textContent = `${state.filteredBooks.length} / ${state.books.length}`;

  if (!state.books.length) {
    elements.results.innerHTML = '<div class="empty-state">还没有加载任何晋江检索结果。</div>';
    return;
  }

  if (!state.filteredBooks.length) {
    elements.results.innerHTML = '<div class="empty-state">当前页作品已被你的本地筛选条件全部过滤掉了。可以检查感兴趣/不感兴趣开关、字数筛选和收藏筛选。</div>';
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
    const interestedButton = fragment.querySelector(".mark-interested");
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
      chip.tabIndex = 0;

      const originalLabel = label;

      const exitChipEditMode = (nextText = originalLabel) => {
        chip.classList.remove("is-editing");
        chip.contentEditable = "false";
        chip.textContent = nextText;
      };

      const submitChipEdit = async () => {
        const nextLabel = normalizeWhitespace(chip.textContent);

        try {
          const saved = await updateBookLabel(book, originalLabel, nextLabel);
          if (!saved) {
            exitChipEditMode();
            return;
          }
        } catch (error) {
          window.alert(error.message || "标签更新失败");
          exitChipEditMode();
          return;
        }

        exitChipEditMode(nextLabel || originalLabel);
      };

      chip.addEventListener("click", () => {
        if (!chip.classList.contains("is-editing")) {
          chip.classList.add("is-editing");
          chip.contentEditable = "true";
          chip.focus();
          moveCaretToEnd(chip);
        }
      });

      chip.addEventListener("keydown", async (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          await submitChipEdit();
        }

        if (event.key === "Escape") {
          event.preventDefault();
          exitChipEditMode();
        }
      });

      chip.addEventListener("blur", () => {
        if (chip.classList.contains("is-editing")) {
          exitChipEditMode();
        }
      });

      impressionTags.appendChild(chip);
    }

    const enterLabelEditMode = () => {
      addLabelButton.classList.add("is-editing");
      addLabelButton.textContent = "";
      addLabelButton.contentEditable = "true";
      addLabelButton.focus();
      moveCaretToEnd(addLabelButton);
    };

    const exitLabelEditMode = () => {
      addLabelButton.classList.remove("is-editing");
      addLabelButton.contentEditable = "false";
      addLabelButton.textContent = "打标签";
    };

    const submitInlineLabel = async () => {
      const label = normalizeWhitespace(addLabelButton.textContent);
      if (!label || label === "打标签") {
        exitLabelEditMode();
        return;
      }

      try {
        const saved = await addBookLabel(book, label);
        if (!saved) {
          return;
        }
      } catch (error) {
        window.alert(error.message || "标签保存失败");
      } finally {
        exitLabelEditMode();
      }
    };

    addLabelButton.addEventListener("click", () => {
      if (!addLabelButton.classList.contains("is-editing")) {
        enterLabelEditMode();
      }
    });

    addLabelButton.addEventListener("keydown", async (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        await submitInlineLabel();
      }

      if (event.key === "Escape") {
        event.preventDefault();
        exitLabelEditMode();
      }
    });

    addLabelButton.addEventListener("blur", () => {
      if (addLabelButton.classList.contains("is-editing")) {
        exitLabelEditMode();
      }
    });

    interestedButton.addEventListener("click", async () => {
      await addInterestedBook(book);
    });

    dislikeButton.addEventListener("click", async () => {
      await addDislikedBook(book);
    });

    root.dataset.novelId = book.novelId;
    elements.results.appendChild(fragment);
  }
}

function renderInterestedList() {
  const keyword = normalizeWhitespace(elements.interestedSearch.value).toLowerCase();
  elements.interestedList.innerHTML = "";
  elements.interestedCount.textContent = `${state.interested.length} 本`;

  const filtered = state.interested.filter((item) => {
    if (!keyword) return true;
    return item.title.toLowerCase().includes(keyword);
  });

  if (!filtered.length) {
    elements.interestedList.innerHTML = '<div class="empty-state">还没有已标记感兴趣作品，或者当前搜索没有匹配项。</div>';
    return;
  }

  for (const item of filtered) {
    const fragment = elements.interestedItemTemplate.content.cloneNode(true);
    const link = fragment.querySelector(".interested-link");
    const note = fragment.querySelector(".interested-note");
    const time = fragment.querySelector(".interested-time");
    const removeButton = fragment.querySelector(".remove-interested");

    link.textContent = item.title;
    link.href = item.url;
    note.textContent = item.note ? `备注：${item.note}` : "未填写备注";
    time.textContent = `最近更新：${new Date(item.updatedAt || item.createdAt).toLocaleString("zh-CN")}`;

    removeButton.addEventListener("click", async () => {
      await removeInterestedBook(item.novelId);
    });

    elements.interestedList.appendChild(fragment);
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

function renderDefaultUrlList() {
  elements.defaultUrlList.innerHTML = "";
  elements.defaultUrlCount.textContent = `${state.defaultSearchUrls.length} 条`;

  if (!state.defaultSearchUrls.length) {
    elements.defaultUrlList.innerHTML = '<div class="empty-state">还没有默认URL。你可以先把常用检索链接贴上来，再点“保存为默认URL”。</div>';
    return;
  }

  state.defaultSearchUrls.forEach((item, index) => {
    const fragment = elements.defaultUrlItemTemplate.content.cloneNode(true);
    const text = fragment.querySelector(".default-url-text");
    const useButton = fragment.querySelector(".use-default-url");
    const upButton = fragment.querySelector(".move-up-default-url");
    const downButton = fragment.querySelector(".move-down-default-url");
    const removeButton = fragment.querySelector(".remove-default-url");

    text.textContent = item;
    upButton.disabled = index === 0;
    downButton.disabled = index === state.defaultSearchUrls.length - 1;

    useButton.addEventListener("click", async () => {
      elements.searchUrl.value = item;
      await loadSearchResults(item);
    });

    upButton.addEventListener("click", async () => {
      await moveDefaultSearchUrl(index, index - 1);
    });

    downButton.addEventListener("click", async () => {
      await moveDefaultSearchUrl(index, index + 1);
    });

    removeButton.addEventListener("click", async () => {
      await removeDefaultSearchUrl(index);
    });

    elements.defaultUrlList.appendChild(fragment);
  });
}

function renderLabelSummaryList() {
  const keyword = normalizeWhitespace(elements.labelSearch.value).toLowerCase();
  const labelEntries = [];

  for (const item of state.bookLabels) {
    const labels = Array.isArray(item.labels) ? item.labels : [];
    for (const label of labels) {
      let entry = labelEntries.find((labelEntry) => labelEntry.label === label);
      if (!entry) {
        entry = {
          label,
          books: []
        };
        labelEntries.push(entry);
      }

      entry.books.push({
        novelId: item.novelId,
        title: item.title,
        url: item.url
      });
    }
  }

  const filteredEntries = labelEntries
    .filter((entry) => {
      if (!keyword) {
        return true;
      }
      return (
        entry.label.toLowerCase().includes(keyword) ||
        entry.books.some((book) => book.title.toLowerCase().includes(keyword))
      );
    })
    .sort((left, right) => right.books.length - left.books.length || left.label.localeCompare(right.label, "zh-CN"));

  elements.labelSummaryList.innerHTML = "";
  elements.labelSummaryCount.textContent = `${labelEntries.length} 个标签`;

  if (!filteredEntries.length) {
    elements.labelSummaryList.innerHTML = '<div class="empty-state">还没有标签，或者当前搜索没有匹配项。</div>';
    return;
  }

  for (const entry of filteredEntries) {
    const fragment = elements.labelSummaryItemTemplate.content.cloneNode(true);
    const chip = fragment.querySelector(".label-summary-chip");
    const count = fragment.querySelector(".label-summary-count");
    const books = fragment.querySelector(".label-summary-books");

    chip.textContent = entry.label;
    count.textContent = `${entry.books.length} 本书`;

    for (const book of entry.books) {
      const card = document.createElement("div");
      card.className = "label-summary-book";

      const link = document.createElement("a");
      link.href = book.url;
      link.target = "_blank";
      link.rel = "noreferrer";
      link.textContent = book.title;

      const meta = document.createElement("p");
      meta.className = "label-summary-book-meta";
      meta.textContent = `ID ${book.novelId}`;

      card.appendChild(link);
      card.appendChild(meta);
      books.appendChild(card);
    }

    elements.labelSummaryList.appendChild(fragment);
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

async function loadInterestedBooks() {
  const data = await fetchJson("/api/interested");
  state.interested = data.items || [];
  renderInterestedList();
  updateFilteredBooks();
}

async function loadBookLabels() {
  const data = await fetchJson("/api/book-labels");
  state.bookLabels = data.items || [];
  renderLabelSummaryList();
  updateFilteredBooks();
}

async function loadDefaultSearchUrls() {
  const data = await fetchJson("/api/default-search-urls");
  state.defaultSearchUrls = data.items || [];
  renderDefaultUrlList();

  if (!state.hasAutoLoadedDefaultUrl && state.defaultSearchUrls.length && !elements.searchUrl.value.trim()) {
    state.hasAutoLoadedDefaultUrl = true;
    elements.searchUrl.value = state.defaultSearchUrls[0];
    await loadSearchResults(state.defaultSearchUrls[0]);
    return;
  }

  state.hasAutoLoadedDefaultUrl = true;
}

async function addDislikedBook(book) {
  const note = window.prompt(`可选：给《${book.title}》留个备注`, "") || "";
  const interestedData = await fetchJson(`/api/interested/${encodeURIComponent(book.novelId)}`, {
    method: "DELETE"
  });
  const data = await fetchJson("/api/disliked", {
    method: "POST",
    body: JSON.stringify({
      novelId: book.novelId,
      title: book.title,
      url: book.url,
      note
    })
  });

  state.interested = interestedData.items || [];
  state.disliked = data.items || [];
  renderInterestedList();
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

async function addInterestedBook(book) {
  const note = window.prompt(`可选：给《${book.title}》留个备注`, "") || "";
  const dislikedData = await fetchJson(`/api/disliked/${encodeURIComponent(book.novelId)}`, {
    method: "DELETE"
  });
  const data = await fetchJson("/api/interested", {
    method: "POST",
    body: JSON.stringify({
      novelId: book.novelId,
      title: book.title,
      url: book.url,
      note
    })
  });

  state.disliked = dislikedData.items || [];
  state.interested = data.items || [];
  renderDislikedList();
  renderInterestedList();
  updateFilteredBooks();
}

async function removeInterestedBook(novelId) {
  const data = await fetchJson(`/api/interested/${encodeURIComponent(novelId)}`, {
    method: "DELETE"
  });
  state.interested = data.items || [];
  renderInterestedList();
  updateFilteredBooks();
}

async function addBookLabel(book, label) {
  if (!label) {
    return false;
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
  renderLabelSummaryList();
  updateFilteredBooks();
  return true;
}

async function updateBookLabel(book, oldLabel, newLabel) {
  const data = await fetchJson("/api/book-labels", {
    method: "PUT",
    body: JSON.stringify({
      novelId: book.novelId,
      oldLabel,
      newLabel
    })
  });

  state.bookLabels = data.items || [];
  renderLabelSummaryList();
  updateFilteredBooks();
  return true;
}

async function persistDefaultSearchUrls(nextItems) {
  const data = await fetchJson("/api/default-search-urls", {
    method: "PUT",
    body: JSON.stringify({
      items: nextItems
    })
  });

  state.defaultSearchUrls = data.items || [];
  renderDefaultUrlList();
  return true;
}

async function saveCurrentSearchUrlAsDefault() {
  const rawUrl = elements.searchUrl.value.trim();
  if (!rawUrl) {
    window.alert("请先填写一个晋江筛选结果页 URL。");
    return;
  }

  const nextItems = [rawUrl, ...state.defaultSearchUrls.filter((item) => item !== rawUrl)];
  await persistDefaultSearchUrls(nextItems);
}

async function moveDefaultSearchUrl(fromIndex, toIndex) {
  if (toIndex < 0 || toIndex >= state.defaultSearchUrls.length) {
    return;
  }

  const nextItems = [...state.defaultSearchUrls];
  const [item] = nextItems.splice(fromIndex, 1);
  nextItems.splice(toIndex, 0, item);
  await persistDefaultSearchUrls(nextItems);
}

async function removeDefaultSearchUrl(index) {
  const nextItems = state.defaultSearchUrls.filter((_, itemIndex) => itemIndex !== index);
  await persistDefaultSearchUrls(nextItems);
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
      <div>默认会隐藏你已标记为“感兴趣”或“不感兴趣”的作品；如需一起显示，可勾选上方对应选项。</div>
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

function setActiveTab(tabName) {
  const isSearch = tabName === "search";
  elements.searchTabButton.classList.toggle("is-active", isSearch);
  elements.manageTabButton.classList.toggle("is-active", !isSearch);
  elements.searchTabPanel.classList.toggle("is-active", isSearch);
  elements.manageTabPanel.classList.toggle("is-active", !isSearch);
  localStorage.setItem("jjwxc-active-tab", tabName);
}

function initializeTabs() {
  const savedTab = localStorage.getItem("jjwxc-active-tab") || "search";
  setActiveTab(savedTab === "manage" ? "manage" : "search");

  elements.searchTabButton.addEventListener("click", () => {
    setActiveTab("search");
  });

  elements.manageTabButton.addEventListener("click", () => {
    setActiveTab("manage");
  });
}

function initializeIncludeToggles() {
  state.includeInterested = localStorage.getItem("jjwxc-include-interested") === "1";
  state.includeDisliked = localStorage.getItem("jjwxc-include-disliked") === "1";
  elements.includeInterestedToggle.checked = state.includeInterested;
  elements.includeDislikedToggle.checked = state.includeDisliked;

  elements.includeInterestedToggle.addEventListener("change", () => {
    state.includeInterested = elements.includeInterestedToggle.checked;
    localStorage.setItem("jjwxc-include-interested", state.includeInterested ? "1" : "0");
    updateFilteredBooks();
  });

  elements.includeDislikedToggle.addEventListener("change", () => {
    state.includeDisliked = elements.includeDislikedToggle.checked;
    localStorage.setItem("jjwxc-include-disliked", state.includeDisliked ? "1" : "0");
    updateFilteredBooks();
  });
}

function initializeLocalRangeFilters() {
  state.wordCountPreset = localStorage.getItem("jjwxc-word-count-preset") || "all";
  state.favoriteCountPreset = localStorage.getItem("jjwxc-favorite-count-preset") || "all";

  elements.wordCountPreset.value = state.wordCountPreset;
  elements.favoriteCountPreset.value = state.favoriteCountPreset;
  elements.wordCountMin.value = localStorage.getItem("jjwxc-word-count-min") || "";
  elements.wordCountMax.value = localStorage.getItem("jjwxc-word-count-max") || "";
  elements.favoriteCountMin.value = localStorage.getItem("jjwxc-favorite-count-min") || "";
  elements.favoriteCountMax.value = localStorage.getItem("jjwxc-favorite-count-max") || "";

  const refreshRangeVisibility = () => {
    elements.wordCountCustomRow.hidden = state.wordCountPreset !== "custom";
    elements.favoriteCountCustomRow.hidden = state.favoriteCountPreset !== "custom";
  };

  elements.wordCountPreset.addEventListener("change", () => {
    state.wordCountPreset = elements.wordCountPreset.value;
    localStorage.setItem("jjwxc-word-count-preset", state.wordCountPreset);
    refreshRangeVisibility();
    updateFilteredBooks();
  });

  elements.favoriteCountPreset.addEventListener("change", () => {
    state.favoriteCountPreset = elements.favoriteCountPreset.value;
    localStorage.setItem("jjwxc-favorite-count-preset", state.favoriteCountPreset);
    refreshRangeVisibility();
    updateFilteredBooks();
  });

  const bindRangeInput = (element, key) => {
    element.addEventListener("input", () => {
      localStorage.setItem(key, element.value);
      updateFilteredBooks();
    });
  };

  bindRangeInput(elements.wordCountMin, "jjwxc-word-count-min");
  bindRangeInput(elements.wordCountMax, "jjwxc-word-count-max");
  bindRangeInput(elements.favoriteCountMin, "jjwxc-favorite-count-min");
  bindRangeInput(elements.favoriteCountMax, "jjwxc-favorite-count-max");

  refreshRangeVisibility();
}

elements.loadButton.addEventListener("click", loadSearchResults);
elements.resetButton.addEventListener("click", resetResults);
elements.saveDefaultUrlButton.addEventListener("click", async () => {
  try {
    await saveCurrentSearchUrlAsDefault();
  } catch (error) {
    window.alert(error.message || "默认URL保存失败");
  }
});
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
elements.interestedSearch.addEventListener("input", renderInterestedList);
elements.manageSearch.addEventListener("input", renderDislikedList);
elements.labelSearch.addEventListener("input", renderLabelSummaryList);

initializeTabs();
initializeIncludeToggles();
initializeLocalRangeFilters();
initializeShowBlurbToggle();

loadInterestedBooks().catch(() => {});
loadDislikedBooks().catch((error) => {
  elements.dislikedList.innerHTML = `<div class="empty-state">${escapeHtml(error.message)}</div>`;
});
loadBookLabels().catch(() => {});
loadDefaultSearchUrls().catch((error) => {
  elements.defaultUrlList.innerHTML = `<div class="empty-state">${escapeHtml(error.message)}</div>`;
});

renderResults();
updatePaginationControls();
