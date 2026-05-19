const http = require("http");
const fs = require("fs");
const path = require("path");
const { URL } = require("url");

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, "public");
const DATA_DIR = path.join(__dirname, "data");
const DISLIKED_PATH = path.join(DATA_DIR, "disliked-books.json");
const INTERESTED_PATH = path.join(DATA_DIR, "interested-books.json");
const LABELS_PATH = path.join(DATA_DIR, "book-labels.json");
const DEFAULT_URLS_PATH = path.join(DATA_DIR, "default-search-urls.json");

fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(DISLIKED_PATH)) {
  fs.writeFileSync(DISLIKED_PATH, "[]\n", "utf8");
}
if (!fs.existsSync(INTERESTED_PATH)) {
  fs.writeFileSync(INTERESTED_PATH, "[]\n", "utf8");
}
if (!fs.existsSync(LABELS_PATH)) {
  fs.writeFileSync(LABELS_PATH, "[]\n", "utf8");
}
if (!fs.existsSync(DEFAULT_URLS_PATH)) {
  fs.writeFileSync(DEFAULT_URLS_PATH, "[]\n", "utf8");
}

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(JSON.stringify(data));
}

function sendText(res, statusCode, contentType, text) {
  res.writeHead(statusCode, {
    "Content-Type": `${contentType}; charset=utf-8`,
    "Cache-Control": "no-store"
  });
  res.end(text);
}

function readDislikedBooks() {
  try {
    const raw = fs.readFileSync(DISLIKED_PATH, "utf8");
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch (error) {
    return [];
  }
}

function writeDislikedBooks(items) {
  fs.writeFileSync(DISLIKED_PATH, `${JSON.stringify(items, null, 2)}\n`, "utf8");
}

function readInterestedBooks() {
  try {
    const raw = fs.readFileSync(INTERESTED_PATH, "utf8");
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch (error) {
    return [];
  }
}

function writeInterestedBooks(items) {
  fs.writeFileSync(INTERESTED_PATH, `${JSON.stringify(items, null, 2)}\n`, "utf8");
}

function readBookLabels() {
  try {
    const raw = fs.readFileSync(LABELS_PATH, "utf8");
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch (error) {
    return [];
  }
}

function writeBookLabels(items) {
  fs.writeFileSync(LABELS_PATH, `${JSON.stringify(items, null, 2)}\n`, "utf8");
}

function readDefaultSearchUrls() {
  try {
    const raw = fs.readFileSync(DEFAULT_URLS_PATH, "utf8");
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch (error) {
    return [];
  }
}

function writeDefaultSearchUrls(items) {
  fs.writeFileSync(DEFAULT_URLS_PATH, `${JSON.stringify(items, null, 2)}\n`, "utf8");
}

function parseRequestBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 2 * 1024 * 1024) {
        reject(new Error("Request body too large."));
        req.destroy();
      }
    });
    req.on("end", () => {
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch (error) {
        reject(new Error("Invalid JSON body."));
      }
    });
    req.on("error", reject);
  });
}

function isAllowedJjwxcUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    const isHostAllowed = ["www.jjwxc.net", "my.jjwxc.net"].includes(parsed.hostname);
    const isPathAllowed =
      parsed.pathname.includes("bookbase") ||
      parsed.pathname.includes("onebook.php");
    return isHostAllowed && isPathAllowed;
  } catch (error) {
    return false;
  }
}

async function fetchJjwxcPage(rawUrl) {
  const response = await fetch(rawUrl, {
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36",
      "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
      "Referer": "https://www.jjwxc.net/"
    },
    redirect: "follow"
  });

  if (!response.ok) {
    throw new Error(`JJWXC returned HTTP ${response.status}.`);
  }

  const arrayBuffer = await response.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);

  let html = "";
  try {
    html = new TextDecoder("gb18030").decode(bytes);
  } catch (error) {
    html = new TextDecoder("utf-8").decode(bytes);
  }

  return {
    html,
    finalUrl: response.url
  };
}

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".html") return "text/html";
  if (ext === ".css") return "text/css";
  if (ext === ".js") return "application/javascript";
  if (ext === ".json") return "application/json";
  return "application/octet-stream";
}

function serveStaticFile(reqPath, res) {
  const safePath = reqPath === "/" ? "/index.html" : reqPath;
  const absolutePath = path.normalize(path.join(PUBLIC_DIR, safePath));

  if (!absolutePath.startsWith(PUBLIC_DIR)) {
    sendText(res, 403, "text/plain", "Forbidden");
    return;
  }

  if (!fs.existsSync(absolutePath) || fs.statSync(absolutePath).isDirectory()) {
    sendText(res, 404, "text/plain", "Not Found");
    return;
  }

  const content = fs.readFileSync(absolutePath);
  res.writeHead(200, {
    "Content-Type": `${getMimeType(absolutePath)}; charset=utf-8`
  });
  res.end(content);
}

async function handleApi(req, res, parsedUrl) {
  if (req.method === "GET" && parsedUrl.pathname === "/api/disliked") {
    sendJson(res, 200, { items: readDislikedBooks() });
    return;
  }

  if (req.method === "GET" && parsedUrl.pathname === "/api/interested") {
    sendJson(res, 200, { items: readInterestedBooks() });
    return;
  }

  if (req.method === "GET" && parsedUrl.pathname === "/api/book-labels") {
    sendJson(res, 200, { items: readBookLabels() });
    return;
  }

  if (req.method === "GET" && parsedUrl.pathname === "/api/default-search-urls") {
    sendJson(res, 200, { items: readDefaultSearchUrls() });
    return;
  }

  if (req.method === "POST" && parsedUrl.pathname === "/api/disliked") {
    try {
      const body = await parseRequestBody(req);
      const novelId = String(body.novelId || "").trim();
      const title = String(body.title || "").trim();
      const url = String(body.url || "").trim();
      const note = String(body.note || "").trim();

      if (!novelId || !title || !url) {
        sendJson(res, 400, { error: "novelId, title and url are required." });
        return;
      }

      const items = readDislikedBooks();
      const existing = items.find((item) => item.novelId === novelId);

      if (existing) {
        existing.title = title;
        existing.url = url;
        existing.note = note;
        existing.updatedAt = new Date().toISOString();
      } else {
        items.unshift({
          novelId,
          title,
          url,
          note,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        });
      }

      writeDislikedBooks(items);
      sendJson(res, 200, { ok: true, items });
    } catch (error) {
      sendJson(res, 400, { error: error.message });
    }
    return;
  }

  if (req.method === "POST" && parsedUrl.pathname === "/api/interested") {
    try {
      const body = await parseRequestBody(req);
      const novelId = String(body.novelId || "").trim();
      const title = String(body.title || "").trim();
      const url = String(body.url || "").trim();
      const note = String(body.note || "").trim();

      if (!novelId || !title || !url) {
        sendJson(res, 400, { error: "novelId, title and url are required." });
        return;
      }

      const items = readInterestedBooks();
      const existing = items.find((item) => item.novelId === novelId);

      if (existing) {
        existing.title = title;
        existing.url = url;
        existing.note = note;
        existing.updatedAt = new Date().toISOString();
      } else {
        items.unshift({
          novelId,
          title,
          url,
          note,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        });
      }

      writeInterestedBooks(items);
      sendJson(res, 200, { ok: true, items });
    } catch (error) {
      sendJson(res, 400, { error: error.message });
    }
    return;
  }

  if (req.method === "DELETE" && parsedUrl.pathname.startsWith("/api/disliked/")) {
    const novelId = decodeURIComponent(parsedUrl.pathname.replace("/api/disliked/", ""));
    const items = readDislikedBooks();
    const nextItems = items.filter((item) => item.novelId !== novelId);
    writeDislikedBooks(nextItems);
    sendJson(res, 200, { ok: true, items: nextItems });
    return;
  }

  if (req.method === "DELETE" && parsedUrl.pathname.startsWith("/api/interested/")) {
    const novelId = decodeURIComponent(parsedUrl.pathname.replace("/api/interested/", ""));
    const items = readInterestedBooks();
    const nextItems = items.filter((item) => item.novelId !== novelId);
    writeInterestedBooks(nextItems);
    sendJson(res, 200, { ok: true, items: nextItems });
    return;
  }

  if (req.method === "POST" && parsedUrl.pathname === "/api/book-labels") {
    try {
      const body = await parseRequestBody(req);
      const novelId = String(body.novelId || "").trim();
      const title = String(body.title || "").trim();
      const url = String(body.url || "").trim();
      const label = String(body.label || "").trim();

      if (!novelId || !title || !url || !label) {
        sendJson(res, 400, { error: "novelId, title, url and label are required." });
        return;
      }

      const items = readBookLabels();
      const existing = items.find((item) => item.novelId === novelId);
      const now = new Date().toISOString();

      if (existing) {
        existing.title = title;
        existing.url = url;
        existing.labels = Array.isArray(existing.labels) ? existing.labels : [];
        if (!existing.labels.includes(label)) {
          existing.labels.push(label);
        }
        existing.updatedAt = now;
      } else {
        items.unshift({
          novelId,
          title,
          url,
          labels: [label],
          createdAt: now,
          updatedAt: now
        });
      }

      writeBookLabels(items);
      sendJson(res, 200, { ok: true, items });
    } catch (error) {
      sendJson(res, 400, { error: error.message });
    }
    return;
  }

  if (req.method === "PUT" && parsedUrl.pathname === "/api/book-labels") {
    try {
      const body = await parseRequestBody(req);
      const novelId = String(body.novelId || "").trim();
      const oldLabel = String(body.oldLabel || "").trim();
      const newLabel = String(body.newLabel || "").trim();

      if (!novelId || !oldLabel) {
        sendJson(res, 400, { error: "novelId and oldLabel are required." });
        return;
      }

      const items = readBookLabels();
      const existing = items.find((item) => item.novelId === novelId);
      if (!existing || !Array.isArray(existing.labels)) {
        sendJson(res, 404, { error: "Label record not found." });
        return;
      }

      const oldIndex = existing.labels.findIndex((label) => label === oldLabel);
      if (oldIndex === -1) {
        sendJson(res, 404, { error: "Label not found." });
        return;
      }

      if (!newLabel) {
        existing.labels.splice(oldIndex, 1);
      } else if (newLabel !== oldLabel) {
        if (!existing.labels.includes(newLabel)) {
          existing.labels[oldIndex] = newLabel;
        } else {
          existing.labels.splice(oldIndex, 1);
        }
      }

      existing.updatedAt = new Date().toISOString();

      const nextItems = items.filter((item) => Array.isArray(item.labels) && item.labels.length > 0);
      writeBookLabels(nextItems);
      sendJson(res, 200, { ok: true, items: nextItems });
    } catch (error) {
      sendJson(res, 400, { error: error.message });
    }
    return;
  }

  if (req.method === "PUT" && parsedUrl.pathname === "/api/default-search-urls") {
    try {
      const body = await parseRequestBody(req);
      const items = Array.isArray(body.items) ? body.items : [];
      const sanitized = items
        .map((item) => String(item || "").trim())
        .filter((item, index, array) => item && array.indexOf(item) === index);

      for (const item of sanitized) {
        if (!isAllowedJjwxcUrl(item)) {
          sendJson(res, 400, { error: "Default URL list contains an invalid JJWXC URL." });
          return;
        }
      }

      writeDefaultSearchUrls(sanitized);
      sendJson(res, 200, { ok: true, items: sanitized });
    } catch (error) {
      sendJson(res, 400, { error: error.message });
    }
    return;
  }

  if (req.method === "GET" && parsedUrl.pathname === "/api/fetch-page") {
    const rawUrl = parsedUrl.searchParams.get("url") || "";
    if (!rawUrl) {
      sendJson(res, 400, { error: "url is required." });
      return;
    }

    if (!isAllowedJjwxcUrl(rawUrl)) {
      sendJson(res, 400, { error: "Only JJWXC search result URLs are allowed." });
      return;
    }

    try {
      const result = await fetchJjwxcPage(rawUrl);
      sendJson(res, 200, result);
    } catch (error) {
      sendJson(res, 502, {
        error: "Failed to fetch JJWXC page.",
        detail: error.message
      });
    }
    return;
  }

  sendJson(res, 404, { error: "Not Found" });
}

const server = http.createServer(async (req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host}`);

  if (parsedUrl.pathname.startsWith("/api/")) {
    await handleApi(req, res, parsedUrl);
    return;
  }

  serveStaticFile(parsedUrl.pathname, res);
});

server.listen(PORT, () => {
  console.log(`JJWXC filter tool is running at http://localhost:${PORT}`);
});
