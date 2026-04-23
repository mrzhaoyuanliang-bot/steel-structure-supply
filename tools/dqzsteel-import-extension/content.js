(() => {
  if (window.top !== window) return;
  if (window.__DQZ_GXT_IMPORT_LOADED__) return;
  window.__DQZ_GXT_IMPORT_LOADED__ = true;

  const SINGLE_BUTTON_ID = "dqzsteel-import-btn";
  const TOAST_ID = "dqzsteel-import-toast";
  const ROW_HISTORY_KEY = "gangxintongDqzRowHistory";
  const LOCAL_FALLBACK_PREFIX = "dqzsteel:";

  function getExtensionStorage() {
    const ext = globalThis.chrome && chrome.storage && chrome.storage.local;
    if (ext && typeof ext.get === "function" && typeof ext.set === "function") {
      return {
        async get(defaults) {
          return await ext.get(defaults);
        },
        async set(values) {
          await ext.set(values);
        },
      };
    }

    return {
      async get(defaults) {
        const base = defaults && typeof defaults === "object" ? defaults : {};
        const result = { ...base };
        Object.keys(base).forEach((key) => {
          try {
            const raw = globalThis.localStorage.getItem(`${LOCAL_FALLBACK_PREFIX}${key}`);
            if (raw == null) return;
            result[key] = JSON.parse(raw);
          } catch {
            // ignore malformed cache
          }
        });
        return result;
      },
      async set(values) {
        const data = values && typeof values === "object" ? values : {};
        Object.keys(data).forEach((key) => {
          try {
            globalThis.localStorage.setItem(
              `${LOCAL_FALLBACK_PREFIX}${key}`,
              JSON.stringify(data[key])
            );
          } catch {
            // ignore storage quota / access errors
          }
        });
      },
    };
  }

  const extensionStorage = getExtensionStorage();

  function showToast(message, isError = false) {
    const old = document.getElementById(TOAST_ID);
    if (old) old.remove();

    const toast = document.createElement("div");
    toast.id = TOAST_ID;
    toast.textContent = message;
    toast.style.position = "fixed";
    toast.style.top = "72px";
    toast.style.right = "20px";
    toast.style.zIndex = "2147483647";
    toast.style.maxWidth = "460px";
    toast.style.padding = "10px 14px";
    toast.style.borderRadius = "8px";
    toast.style.fontSize = "13px";
    toast.style.lineHeight = "1.5";
    toast.style.color = "#fff";
    toast.style.boxShadow = "0 8px 24px rgba(0,0,0,0.2)";
    toast.style.background = isError ? "#b91c1c" : "#065f46";

    document.body.appendChild(toast);
    setTimeout(() => {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    }, 6000);
  }

  function cleanText(el) {
    if (!el) return "";
    return (el.textContent || "").replace(/\s+/g, " ").trim();
  }

  function readCellRichText(cell) {
    if (!cell) return "";
    const text = [cell.getAttribute && cell.getAttribute("title"), cell.innerText, cell.textContent]
      .map((x) =>
        String(x || "")
          .replace(/\s+/g, " ")
          .trim()
      )
      .filter(Boolean)
      .join(" ");
    return text.replace(/\s+/g, " ").trim();
  }

  function extractMaterial(text) {
    const s = String(text || "")
      .replace(/\s+/g, " ")
      .trim();
    if (!s) return null;
    const match = s.match(/材质[:：]?\s*([A-Za-z0-9]+(?:\/[A-Za-z0-9]+)?)/i);
    return match
      ? String(match[1] || "")
          .trim()
          .toUpperCase() || null
      : null;
  }

  function parseNumber(text) {
    if (!text) return null;
    const normalized = String(text)
      .replace(/,/g, "")
      .replace(/[^0-9.\-]/g, "");
    if (!normalized) return null;
    const n = Number(normalized);
    return Number.isFinite(n) ? n : null;
  }

  function normalizeUpdatedAt(text) {
    if (!text) return "";
    const compact = text.replace(/\s+/g, " ").trim();
    const date = compact.match(/\d{4}[-/.]\d{1,2}[-/.]\d{1,2}/)?.[0] || "";
    const time = compact.match(/\d{1,2}:\d{1,2}(?::\d{1,2})?/)?.[0] || "";
    if (!date) return compact;

    const datePart = date
      .replace(/[/.]/g, "-")
      .split("-")
      .map((part, idx) => (idx === 0 ? part : part.padStart(2, "0")))
      .join("-");

    let timePart = time || "00:00:00";
    if (/^\d{1,2}:\d{1,2}$/.test(timePart)) timePart += ":00";
    const segments = timePart.split(":").map((x) => x.padStart(2, "0"));

    return `${datePart} ${segments.join(":")}`;
  }

  function detectFactoryNameFromDocument(doc) {
    const titleLikeEls = Array.from(doc.querySelectorAll("h1, h2, h3, .title, b, strong, font"));
    const fromDom = titleLikeEls
      .map((el) => cleanText(el))
      .find((v) => /(公司|贸易|钢铁|商贸|物资)/.test(v) && v.length >= 6);
    if (fromDom) return fromDom;

    const title = (doc.title || "").replace(/\s+/g, " ").trim();
    return title || "";
  }

  function collectDocs(rootDoc) {
    const docs = [rootDoc];
    const frameEls = Array.from(rootDoc.querySelectorAll("iframe,frame"));
    frameEls.forEach((el) => {
      try {
        const d = el.contentWindow && el.contentWindow.document;
        if (d) docs.push(d);
      } catch {
        // ignore cross-origin frame
      }
    });
    return docs;
  }

  function parseRowsFromDocuments(docs) {
    const output = [];

    docs.forEach((d) => {
      const rows = Array.from(d.querySelectorAll("table tr"));
      rows.forEach((row) => {
        const cells = Array.from(row.querySelectorAll("td"));
        if (cells.length < 8) return;

        const product = cleanText(cells[0]);
        const spec = cleanText(cells[1]);
        if (!product || !spec || product === "产品类型" || spec === "规格") return;

        const basePrice = parseNumber(cleanText(cells[6]));
        if (!Number.isFinite(basePrice) || basePrice <= 0) return;

        const remarkText = readCellRichText(cells[9]);
        output.push({
          dqzProductName: product,
          spec,
          material: extractMaterial(remarkText),
          basePrice,
          priceYesterday: parseNumber(cleanText(cells[7])),
          pack: cleanText(cells[8]),
          remark: remarkText,
          updatedAt: normalizeUpdatedAt(
            (cells[10] && (cells[10].innerText || cells[10].textContent)) || ""
          ),
        });
      });
    });

    const dedup = new Map();
    output.forEach((row) => {
      // 去重键要足够细，避免把“同规格同价格但包装/备注不同”的有效行误合并
      const key = [
        row.dqzProductName,
        row.spec,
        row.material || "",
        row.basePrice,
        row.priceYesterday ?? "",
        row.pack || "",
        row.remark || "",
        row.updatedAt || "",
      ].join("|");
      if (!dedup.has(key)) dedup.set(key, row);
    });
    return Array.from(dedup.values());
  }

  function parseTableRowsFromDocument(doc) {
    return parseRowsFromDocuments(collectDocs(doc));
  }

  function parseTableRows() {
    return parseTableRowsFromDocument(document);
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async function waitRowsReady({
    parser,
    timeoutMs = 20000,
    intervalMs = 800,
    minRows = 1,
    minWaitMs = 0,
  }) {
    const start = Date.now();
    let lastRows = [];
    let bestRows = [];
    let stableCount = 0;
    let lastLen = -1;
    while (Date.now() - start < timeoutMs) {
      try {
        const rows = parser();
        lastRows = Array.isArray(rows) ? rows : [];
        if (lastRows.length > bestRows.length) bestRows = lastRows;

        if (lastRows.length === lastLen) {
          stableCount += 1;
        } else {
          stableCount = 0;
          lastLen = lastRows.length;
        }

        // 自动模式下增加最短等待时间，避免过早卡在默认分页（如 50 行）
        if (
          lastRows.length >= minRows &&
          stableCount >= 3 &&
          Date.now() - start >= Math.max(0, minWaitMs)
        ) {
          return bestRows.length >= lastRows.length ? bestRows : lastRows;
        }
      } catch {
        // ignore and retry
      }
      await sleep(intervalMs);
    }
    // 超时时返回观测到的最大行数，避免拿到后期变少的瞬时结果
    return bestRows.length > 0 ? bestRows : lastRows;
  }

  function getFactoryIdFromUrl(urlText = window.location.href) {
    try {
      return new URL(urlText).searchParams.get("FACTORY_ID") || "";
    } catch {
      return "";
    }
  }

  function buildHistoryKey({ sourceUrl, factoryId, factoryName }) {
    const url = String(sourceUrl || "").trim();
    const id = String(factoryId || "").trim();
    const name = String(factoryName || "").trim();
    if (id) return `${url}#${id}`;
    return `${url}#${name || "unknown"}`;
  }

  async function readRowHistory() {
    const data = await extensionStorage.get({ [ROW_HISTORY_KEY]: {} });
    const rec = data && data[ROW_HISTORY_KEY];
    return rec && typeof rec === "object" ? rec : {};
  }

  async function saveRowHistory(history) {
    await extensionStorage.set({ [ROW_HISTORY_KEY]: history || {} });
  }

  async function updateRowHistory(historyKey, rowCount) {
    if (!historyKey || !Number.isFinite(rowCount) || rowCount <= 0) return;
    const history = await readRowHistory();
    const prev = history[historyKey] || {};
    const prevMax = Number(prev.maxRows || 0);
    const next = {
      maxRows: Math.max(prevMax, rowCount),
      lastRows: rowCount,
      updatedAt: Date.now(),
    };
    history[historyKey] = next;
    await saveRowHistory(history);
  }

  async function enforceRowThreshold({ rows, parser, waitConfig, historyKey, sourceName }) {
    const list = Array.isArray(rows) ? rows : [];
    const history = await readRowHistory();
    const prev = history[historyKey] || {};
    const maxRows = Number(prev.maxRows || 0);
    const minRows = maxRows >= 50 ? Math.floor(maxRows * 0.6) : 0;

    if (minRows <= 0 || list.length >= minRows) {
      return list;
    }

    showToast(
      `检测到 ${sourceName || "当前来源"} 行数偏低（${list.length}/${maxRows}），正在重试一次...`,
      false
    );

    const retryRows = await waitRowsReady({
      parser,
      timeoutMs: waitConfig.timeoutMs + 8000,
      intervalMs: waitConfig.intervalMs,
      minRows: waitConfig.minRows,
    });
    const chosen = retryRows.length >= list.length ? retryRows : list;

    if (chosen.length < minRows) {
      throw new Error(
        `采集行数异常：本次${chosen.length}行，历史峰值${maxRows}行（阈值${minRows}行）`
      );
    }

    return chosen;
  }

  async function readConfig() {
    const defaults = {
      gangxintongImportToken: "",
      gangxintongApiBaseUrl: "https://gangxintong.com",
    };
    const data = await extensionStorage.get(defaults);
    return {
      token: (data.gangxintongImportToken || "").trim(),
      apiBaseUrl: (data.gangxintongApiBaseUrl || "").trim() || defaults.gangxintongApiBaseUrl,
    };
  }

  function readRuntimeParams() {
    const sp = new URLSearchParams(window.location.search);
    return {
      autoImport: sp.get("GXT_AUTO_IMPORT") === "1",
      apiBaseUrlOverride: (sp.get("GXT_API_BASE") || "").trim(),
    };
  }

  async function ensureConfigInteractive(apiBaseUrlOverride = "") {
    const current = await readConfig();
    const currentApiBaseUrl = apiBaseUrlOverride || current.apiBaseUrl;
    if (current.token) {
      // 允许后台通过 URL 参数强制指定当前导入目标（本地/线上切换）
      return {
        token: current.token,
        apiBaseUrl: currentApiBaseUrl || current.apiBaseUrl,
      };
    }

    const tokenInput = window.prompt("请输入钢信通 X-Admin-Import-Token：", "");
    const token = (tokenInput || "").trim();
    if (!token) return null;

    const apiInput = window.prompt(
      "请输入钢信通 API 域名（直接回车使用默认 https://gangxintong.com）：",
      currentApiBaseUrl || "https://gangxintong.com"
    );
    const apiBaseUrl = (apiInput || "").trim() || currentApiBaseUrl || "https://gangxintong.com";

    await extensionStorage.set({
      gangxintongImportToken: token,
      gangxintongApiBaseUrl: apiBaseUrl,
    });

    return { token, apiBaseUrl };
  }

  async function postRows({
    rows,
    factoryId,
    factoryName,
    warehouseName,
    sourceUrl,
    token,
    apiBaseUrl,
  }) {
    const payload = {
      factoryId,
      factoryName,
      sourceUrl,
      rows: rows.map((row) => ({
        ...row,
        factoryId,
        factoryName,
        warehouseName: warehouseName || null,
      })),
    };

    const url = `${apiBaseUrl.replace(/\/$/, "")}/api/admin/import/dqzsteel`;
    const resp = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Admin-Import-Token": token,
      },
      body: JSON.stringify(payload),
    });

    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data || data.ok === false) {
      const msg = data?.msg || data?.error || `请求失败(${resp.status})`;
      throw new Error(msg);
    }
    return data;
  }

  async function runSingleImport(button, opts = {}) {
    button.disabled = true;
    const oldText = button.textContent;
    button.textContent = "入库中...";

    try {
      const apiBaseUrlOverride = (opts && opts.apiBaseUrlOverride) || "";
      const config = await ensureConfigInteractive(apiBaseUrlOverride);
      if (!config || !config.token) {
        showToast("未配置 token，已取消入库", true);
        return;
      }
      const token = config.token;
      const apiBaseUrl = apiBaseUrlOverride || config.apiBaseUrl;

      const factoryId = getFactoryIdFromUrl();
      const rowsReady = await waitRowsReady({
        parser: parseTableRows,
        timeoutMs: opts.autoImport ? 30000 : 8000,
        intervalMs: 800,
        minRows: 1,
        minWaitMs: opts.autoImport ? 8000 : 0,
      });
      const factoryName = detectFactoryNameFromDocument(document);
      const historyKey = buildHistoryKey({
        sourceUrl: window.location.href,
        factoryId,
        factoryName,
      });
      const rows = await enforceRowThreshold({
        rows: rowsReady,
        parser: parseTableRows,
        waitConfig: {
          timeoutMs: opts.autoImport ? 30000 : 8000,
          intervalMs: 800,
          minRows: 1,
          minWaitMs: opts.autoImport ? 8000 : 0,
        },
        historyKey,
        sourceName: factoryName,
      });

      if (!rows.length) {
        showToast("未识别到可导入的表格数据", true);
        return;
      }

      const data = await postRows({
        rows,
        factoryId,
        factoryName,
        warehouseName: "",
        sourceUrl: window.location.href,
        token,
        apiBaseUrl,
      });
      await updateRowHistory(historyKey, rows.length);

      const batchTips =
        Array.isArray(data.batches) && data.batches.length > 1
          ? `批次:${data.batches.length}个`
          : `批次:${data.batchId || "-"}`;
      showToast(
        `导入完成 ${batchTips} 新增:${data.created ?? 0} 更新:${data.updated ?? 0} 跳过:${data.skipped ?? 0}`
      );

      if (Array.isArray(data.errors) && data.errors.length) {
        const errorSummary = data.errors
          .map((item) => {
            if (!item || typeof item !== "object") return String(item || "").trim();
            const reason = String(item.reason || "").trim();
            const spec = String(item.spec || "").trim();
            const index =
              typeof item.index === "number" && Number.isFinite(item.index)
                ? `#${item.index + 1}`
                : "";
            return [index, spec, reason].filter(Boolean).join(" ");
          })
          .filter(Boolean)
          .slice(0, 8);

        console.info("dqzsteel import skipped rows:", {
          count: data.errors.length,
          items: errorSummary,
        });
      }
    } catch (error) {
      showToast(`导入异常: ${error?.message || error}`, true);
    } finally {
      button.disabled = false;
      button.textContent = oldText;
    }
  }

  function mountButtons() {
    const path = window.location.pathname || "";
    const isDqzPriceDetail =
      (/\/Software\/Salesman\/SpotPrice\//i.test(path) ||
        /\/Software\/Salesman\/SpotPriceJquery\//i.test(path)) &&
      /Producer.*Detail\.jsp/i.test(path);
    if (!isDqzPriceDetail) {
      return;
    }

    if (document.getElementById(SINGLE_BUTTON_ID)) return;
    if (!document.body) return;

    const singleBtn = document.createElement("button");
    singleBtn.id = SINGLE_BUTTON_ID;
    singleBtn.textContent = "入库钢信通";
    singleBtn.style.position = "fixed";
    singleBtn.style.top = "20px";
    singleBtn.style.right = "20px";
    singleBtn.style.zIndex = "2147483647";
    singleBtn.style.padding = "10px 14px";
    singleBtn.style.background = "#f59e0b";
    singleBtn.style.color = "#111827";
    singleBtn.style.border = "none";
    singleBtn.style.borderRadius = "8px";
    singleBtn.style.fontSize = "13px";
    singleBtn.style.fontWeight = "700";
    singleBtn.style.cursor = "pointer";
    singleBtn.style.boxShadow = "0 8px 20px rgba(0,0,0,0.2)";
    singleBtn.addEventListener("click", () => {
      void runSingleImport(singleBtn);
    });

    document.body.appendChild(singleBtn);

    const runtime = readRuntimeParams();
    if (runtime.autoImport) {
      setTimeout(() => {
        void runSingleImport(singleBtn, {
          apiBaseUrlOverride: runtime.apiBaseUrlOverride,
          autoImport: true,
        });
      }, 400);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountButtons);
  } else {
    mountButtons();
  }

  setTimeout(mountButtons, 800);
  setTimeout(mountButtons, 1800);
})();
