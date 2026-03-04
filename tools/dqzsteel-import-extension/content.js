(() => {
  if (window.top !== window) return;
  if (window.__DQZ_GXT_IMPORT_LOADED__) return;
  window.__DQZ_GXT_IMPORT_LOADED__ = true;

  const SINGLE_BUTTON_ID = "dqzsteel-import-btn";
  const BATCH_BUTTON_ID = "dqzsteel-batch-import-btn";
  const TOAST_ID = "dqzsteel-import-toast";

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

  function parseNumber(text) {
    if (!text) return null;
    const normalized = String(text).replace(/,/g, "").replace(/[^0-9.\-]/g, "");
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

        output.push({
          dqzProductName: product,
          spec,
          basePrice,
          priceYesterday: parseNumber(cleanText(cells[7])),
          pack: cleanText(cells[8]),
          remark: cleanText(cells[9]),
          updatedAt: normalizeUpdatedAt((cells[10] && (cells[10].innerText || cells[10].textContent)) || ""),
        });
      });
    });

    const dedup = new Map();
    output.forEach((row) => {
      const key = [row.dqzProductName, row.spec, row.basePrice, row.updatedAt].join("|");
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

  function getFactoryIdFromUrl(urlText = window.location.href) {
    try {
      return new URL(urlText).searchParams.get("FACTORY_ID") || "";
    } catch {
      return "";
    }
  }

  async function readConfig() {
    const defaults = {
      gangxintongImportToken: "",
      gangxintongApiBaseUrl: "https://gangxintong.com",
    };
    const data = await chrome.storage.local.get(defaults);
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
    if (current.token) return current;

    const tokenInput = window.prompt("请输入钢信通 X-Admin-Import-Token：", "");
    const token = (tokenInput || "").trim();
    if (!token) return null;

    const apiInput = window.prompt(
      "请输入钢信通 API 域名（直接回车使用默认 https://gangxintong.com）：",
      currentApiBaseUrl || "https://gangxintong.com"
    );
    const apiBaseUrl = (apiInput || "").trim() || currentApiBaseUrl || "https://gangxintong.com";

    await chrome.storage.local.set({
      gangxintongImportToken: token,
      gangxintongApiBaseUrl: apiBaseUrl,
    });

    return { token, apiBaseUrl };
  }

  async function postRows({ rows, factoryId, factoryName, warehouseName, sourceUrl, token, apiBaseUrl }) {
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

  async function loadDocumentByIframe(url) {
    return new Promise((resolve, reject) => {
      const iframe = document.createElement("iframe");
      iframe.style.position = "fixed";
      iframe.style.left = "-99999px";
      iframe.style.top = "-99999px";
      iframe.style.width = "1200px";
      iframe.style.height = "800px";
      iframe.src = url;

      const timeout = setTimeout(() => {
        cleanup();
        reject(new Error("页面加载超时"));
      }, 15000);

      function cleanup() {
        clearTimeout(timeout);
        iframe.onload = null;
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }

      iframe.onload = () => {
        try {
          const doc = iframe.contentWindow && iframe.contentWindow.document;
          if (!doc) throw new Error("无法读取页面文档");
          const ready = doc.readyState;
          if (ready === "loading") {
            setTimeout(() => {
              try {
                const d2 = iframe.contentWindow && iframe.contentWindow.document;
                if (!d2) throw new Error("页面未就绪");
                cleanup();
                resolve(d2);
              } catch (e) {
                cleanup();
                reject(e);
              }
            }, 1000);
            return;
          }
          cleanup();
          resolve(doc);
        } catch (e) {
          cleanup();
          reject(e);
        }
      };

      document.body.appendChild(iframe);
    });
  }

  async function fetchBatchSources({ token, apiBaseUrl }) {
    const url = `${apiBaseUrl.replace(/\/$/, "")}/api/admin/import/dqzsteel/sources`;
    const resp = await fetch(url, {
      method: "GET",
      headers: {
        "X-Admin-Import-Token": token,
      },
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data || data.ok === false) {
      const msg = data?.msg || data?.error || `请求失败(${resp.status})`;
      throw new Error(msg);
    }
    return Array.isArray(data.list) ? data.list : [];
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

      const rows = parseTableRows();
      if (!rows.length) {
        showToast("未识别到可导入的表格数据", true);
        return;
      }

      const factoryName = detectFactoryNameFromDocument(document);
      const factoryId = getFactoryIdFromUrl();
      const data = await postRows({
        rows,
        factoryId,
        factoryName,
        warehouseName: "",
        sourceUrl: window.location.href,
        token,
        apiBaseUrl,
      });

      const batchTips =
        Array.isArray(data.batches) && data.batches.length > 1
          ? `批次:${data.batches.length}个`
          : `批次:${data.batchId || "-"}`;
      showToast(
        `导入完成 ${batchTips} 新增:${data.created ?? 0} 更新:${data.updated ?? 0} 跳过:${data.skipped ?? 0}`
      );

      if (Array.isArray(data.errors) && data.errors.length) {
        console.warn("dqzsteel import errors:", data.errors);
      }
    } catch (error) {
      showToast(`导入异常: ${error?.message || error}`, true);
    } finally {
      button.disabled = false;
      button.textContent = oldText;
    }
  }

  async function runBatchImport(button) {
    button.disabled = true;
    const oldText = button.textContent;
    button.textContent = "批量中...";

    try {
      const config = await ensureConfigInteractive();
      if (!config || !config.token) {
        showToast("未配置 token，已取消批量入库", true);
        return;
      }
      const { token, apiBaseUrl } = config;

      const sources = await fetchBatchSources({ token, apiBaseUrl });
      if (!sources.length) {
        showToast("未配置可用采集源，请先在后台新增 URL", true);
        return;
      }

      let success = 0;
      let failed = 0;
      let totalRows = 0;
      const failTips = [];

      for (let i = 0; i < sources.length; i += 1) {
        const source = sources[i] || {};
        const sourceUrl = String(source.url || "").trim();
        if (!sourceUrl) {
          failed += 1;
          failTips.push(`#${i + 1} URL 为空`);
          continue;
        }

        try {
          const doc = await loadDocumentByIframe(sourceUrl);
          const rows = parseTableRowsFromDocument(doc);
          if (!rows.length) {
            failed += 1;
            failTips.push(`#${i + 1} 未识别到数据`);
            continue;
          }

          const factoryId = String(source.factoryId || "").trim() || getFactoryIdFromUrl(sourceUrl);
          const factoryName =
            String(source.factoryName || "").trim() || detectFactoryNameFromDocument(doc) || "未知厂家";
          const warehouseName = String(source.warehouseName || "").trim();

          const data = await postRows({
            rows,
            factoryId,
            factoryName,
            warehouseName,
            sourceUrl,
            token,
            apiBaseUrl,
          });

          totalRows += Number(data.created || 0);
          success += 1;
        } catch (err) {
          failed += 1;
          failTips.push(`#${i + 1} ${err?.message || err}`);
        }
      }

      if (success === 0) {
        showToast(`批量入库失败：${failTips.slice(0, 2).join("；") || "全部失败"}`, true);
      } else if (failed > 0) {
        showToast(`批量完成：成功${success}个，失败${failed}个，导入${totalRows}行`);
        console.warn("dqzsteel batch import failures:", failTips);
      } else {
        showToast(`批量完成：成功${success}个，导入${totalRows}行`);
      }
    } catch (error) {
      showToast(`批量导入异常: ${error?.message || error}`, true);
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

    if (document.getElementById(SINGLE_BUTTON_ID) || document.getElementById(BATCH_BUTTON_ID)) return;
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

    const batchBtn = document.createElement("button");
    batchBtn.id = BATCH_BUTTON_ID;
    batchBtn.textContent = "批量采集入库";
    batchBtn.style.position = "fixed";
    batchBtn.style.top = "62px";
    batchBtn.style.right = "20px";
    batchBtn.style.zIndex = "2147483647";
    batchBtn.style.padding = "8px 12px";
    batchBtn.style.background = "#2563eb";
    batchBtn.style.color = "#fff";
    batchBtn.style.border = "none";
    batchBtn.style.borderRadius = "8px";
    batchBtn.style.fontSize = "12px";
    batchBtn.style.fontWeight = "700";
    batchBtn.style.cursor = "pointer";
    batchBtn.style.boxShadow = "0 8px 20px rgba(0,0,0,0.2)";
    batchBtn.addEventListener("click", () => {
      void runBatchImport(batchBtn);
    });

    document.body.appendChild(singleBtn);
    document.body.appendChild(batchBtn);

    const runtime = readRuntimeParams();
    if (runtime.autoImport) {
      setTimeout(() => {
        void runSingleImport(singleBtn, { apiBaseUrlOverride: runtime.apiBaseUrlOverride });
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
