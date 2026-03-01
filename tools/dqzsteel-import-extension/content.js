(() => {
  if (window.__DQZ_GXT_IMPORT_LOADED__) return;
  window.__DQZ_GXT_IMPORT_LOADED__ = true;

  const BUTTON_ID = "dqzsteel-import-btn";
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
    toast.style.maxWidth = "420px";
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
    }, 5000);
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

    const datePart = date.replace(/[/.]/g, "-");
    let timePart = time || "00:00:00";
    if (/^\d{1,2}:\d{1,2}$/.test(timePart)) timePart += ":00";
    const segments = timePart.split(":").map((x) => x.padStart(2, "0"));

    return `${datePart} ${segments.join(":")}`;
  }

  function detectFactoryName() {
    const title = (document.title || "").replace(/\s+/g, " ").trim();
    if (!title) return "";

    const splitter = ["-", "_", "|", "丨"];
    for (const sep of splitter) {
      if (title.includes(sep)) {
        const left = title.split(sep)[0].trim();
        if (left) return left;
      }
    }

    return title;
  }

  function buildHeaderMap(headerCells) {
    const map = {};
    headerCells.forEach((cell, idx) => {
      const text = cleanText(cell);
      if (!text) return;

      if (text.includes("产品类型")) map.product = idx;
      else if (text.includes("规格")) map.spec = idx;
      else if (text.includes("价格")) map.price = idx;
      else if (text.includes("昨日")) map.yesterday = idx;
      else if (text.includes("包装")) map.pack = idx;
      else if (text.includes("备注")) map.remark = idx;
      else if (text.includes("更新")) map.updatedAt = idx;
    });

    return map;
  }

  function parseTableRows() {
    const docs = [document];
    const frameEls = Array.from(document.querySelectorAll("iframe,frame"));
    frameEls.forEach((el) => {
      try {
        const d = el.contentWindow && el.contentWindow.document;
        if (d) docs.push(d);
      } catch {
        // ignore cross-origin frame
      }
    });

    let tables = [];
    docs.forEach((d) => {
      tables = tables.concat(Array.from(d.querySelectorAll("table")));
    });

    let targetTable = null;
    let headerMap = null;

    for (const table of tables) {
      const rows = Array.from(table.querySelectorAll("tr"));
      for (const row of rows) {
        const cells = Array.from(row.querySelectorAll("th,td"));
        if (cells.length < 8) continue;

        const allText = cells.map(cleanText).join("|");
        if (
          allText.includes("产品类型") &&
          allText.includes("规格") &&
          allText.includes("价格") &&
          allText.includes("更新时间")
        ) {
          targetTable = table;
          headerMap = buildHeaderMap(cells);
          break;
        }
      }
      if (targetTable) break;
    }

    function pickBestDataTable() {
      let best = null;
      let bestScore = 0;
      for (const table of tables) {
        const rows = Array.from(table.querySelectorAll("tr"));
        let score = 0;
        rows.forEach((row) => {
          const tds = Array.from(row.querySelectorAll("td"));
          if (tds.length < 8) return;
          const product = cleanText(tds[0]);
          const spec = cleanText(tds[1]);
          const price = parseNumber(cleanText(tds[6]));
          if (product && spec && price != null && price > 0) score += 1;
        });
        if (score > bestScore) {
          bestScore = score;
          best = table;
        }
      }
      if (best && bestScore > 2) {
        return {
          table: best,
          map: { product: 0, spec: 1, price: 6, yesterday: 7, pack: 8, remark: 9, updatedAt: 10 },
        };
      }
      return null;
    }

    if (!targetTable) {
      const picked = pickBestDataTable();
      if (picked) {
        targetTable = picked.table;
        headerMap = picked.map;
      }
    }

    if (!targetTable) return [];
    if (!headerMap) {
      headerMap = { product: 0, spec: 1, price: 6, yesterday: 7, pack: 8, remark: 9, updatedAt: 10 };
    }

    const rows = Array.from(targetTable.querySelectorAll("tr"));
    const output = [];

    rows.forEach((row) => {
      const cells = Array.from(row.querySelectorAll("td"));
      if (cells.length < 8) return;

      const product = cleanText(cells[headerMap.product ?? 0]);
      const spec = cleanText(cells[headerMap.spec ?? 1]);

      if (!product || !spec || product === "产品类型" || spec === "规格") return;

      const basePrice = parseNumber(cleanText(cells[headerMap.price ?? 6]));
      if (basePrice == null) return;

      const priceYesterday = parseNumber(cleanText(cells[headerMap.yesterday ?? 7]));
      const pack = cleanText(cells[headerMap.pack ?? 8]);
      const remark = cleanText(cells[headerMap.remark ?? 9]);

      const updatedCell = cells[headerMap.updatedAt ?? 10];
      const updatedAt = normalizeUpdatedAt(updatedCell ? updatedCell.innerText || "" : "");

      output.push({
        dqzProductName: product,
        spec,
        basePrice,
        priceYesterday,
        pack,
        remark,
        updatedAt,
      });
    });

    // 有些 dqz 页面表头和数据拆在不同 table：命中表头后 output 可能为空，再兜底找数据表
    if (!output.length) {
      const picked = pickBestDataTable();
      if (picked && picked.table !== targetTable) {
        const fallbackRows = Array.from(picked.table.querySelectorAll("tr"));
        fallbackRows.forEach((row) => {
          const cells = Array.from(row.querySelectorAll("td"));
          if (cells.length < 8) return;
          const product = cleanText(cells[picked.map.product]);
          const spec = cleanText(cells[picked.map.spec]);
          if (!product || !spec || product === "产品类型" || spec === "规格") return;
          const basePrice = parseNumber(cleanText(cells[picked.map.price]));
          if (basePrice == null) return;
          const priceYesterday = parseNumber(cleanText(cells[picked.map.yesterday]));
          const pack = cleanText(cells[picked.map.pack]);
          const remark = cleanText(cells[picked.map.remark]);
          const updatedCell = cells[picked.map.updatedAt];
          const updatedAt = normalizeUpdatedAt(updatedCell ? updatedCell.innerText || "" : "");
          output.push({
            dqzProductName: product,
            spec,
            basePrice,
            priceYesterday,
            pack,
            remark,
            updatedAt,
          });
        });
      }
    }

    return output;
  }

  function getFactoryIdFromUrl() {
    const sp = new URLSearchParams(window.location.search);
    return sp.get("FACTORY_ID") || "";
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

  async function ensureConfigInteractive() {
    const current = await readConfig();
    if (current.token) return current;

    const tokenInput = window.prompt("请输入钢信通 X-Admin-Import-Token：", "");
    const token = (tokenInput || "").trim();
    if (!token) return null;

    const apiInput = window.prompt(
      "请输入钢信通 API 域名（直接回车使用默认 https://gangxintong.com）：",
      current.apiBaseUrl || "https://gangxintong.com"
    );
    const apiBaseUrl = (apiInput || "").trim() || "https://gangxintong.com";

    await chrome.storage.local.set({
      gangxintongImportToken: token,
      gangxintongApiBaseUrl: apiBaseUrl,
    });

    return { token, apiBaseUrl };
  }

  async function runImport(button) {
    button.disabled = true;
    const oldText = button.textContent;
    button.textContent = "入库中...";

    try {
      const config = await ensureConfigInteractive();
      if (!config || !config.token) {
        showToast("未配置 token，已取消入库", true);
        return;
      }
      const { token, apiBaseUrl } = config;

      const rows = parseTableRows();
      if (!rows.length) {
        showToast("未识别到可导入的表格数据", true);
        return;
      }

      const factoryName = detectFactoryName();
      const factoryId = getFactoryIdFromUrl();

      const payload = {
        factoryId,
        factoryName,
        sourceUrl: window.location.href,
        rows: rows.map((row) => ({
          ...row,
          factoryId,
          factoryName,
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
        showToast(`入库失败: ${msg}`, true);
        return;
      }

      const batchTips =
        Array.isArray(data.batches) && data.batches.length > 1
          ? `批次:${data.batches.length}个`
          : `批次:${data.batchId || "-"}`;
      const msg = `导入完成 ${batchTips} 新增:${data.created ?? 0} 更新:${data.updated ?? 0} 跳过:${data.skipped ?? 0}`;
      showToast(msg);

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

  function mountButton() {
    if (document.getElementById(BUTTON_ID)) return;
    if (!document.body) return;

    const button = document.createElement("button");
    button.id = BUTTON_ID;
    button.textContent = "入库钢信通";
    button.style.position = "fixed";
    button.style.top = "20px";
    button.style.right = "20px";
    button.style.zIndex = "2147483647";
    button.style.padding = "10px 14px";
    button.style.background = "#f59e0b";
    button.style.color = "#111827";
    button.style.border = "none";
    button.style.borderRadius = "8px";
    button.style.fontSize = "13px";
    button.style.fontWeight = "700";
    button.style.cursor = "pointer";
    button.style.boxShadow = "0 8px 20px rgba(0,0,0,0.2)";

    button.addEventListener("click", () => {
      void runImport(button);
    });

    document.body.appendChild(button);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountButton);
  } else {
    mountButton();
  }

  setTimeout(mountButton, 800);
  setTimeout(mountButton, 1800);
})();
