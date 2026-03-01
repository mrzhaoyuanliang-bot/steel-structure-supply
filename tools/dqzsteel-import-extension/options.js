const apiBaseUrlEl = document.getElementById("apiBaseUrl");
const tokenEl = document.getElementById("token");
const saveBtn = document.getElementById("saveBtn");
const statusEl = document.getElementById("status");

function showStatus(text, isError = false) {
  statusEl.textContent = text;
  statusEl.style.color = isError ? "#b91c1c" : "#065f46";
}

async function loadConfig() {
  const defaults = {
    gangxintongImportToken: "",
    gangxintongApiBaseUrl: "https://gangxintong.com",
  };

  const data = await chrome.storage.local.get(defaults);
  apiBaseUrlEl.value = data.gangxintongApiBaseUrl || defaults.gangxintongApiBaseUrl;
  tokenEl.value = data.gangxintongImportToken || "";
}

async function saveConfig() {
  const apiBaseUrl = (apiBaseUrlEl.value || "").trim() || "https://gangxintong.com";
  const token = (tokenEl.value || "").trim();

  if (!token) {
    showStatus("token 不能为空", true);
    return;
  }

  await chrome.storage.local.set({
    gangxintongApiBaseUrl: apiBaseUrl,
    gangxintongImportToken: token,
  });

  showStatus("保存成功");
}

saveBtn.addEventListener("click", () => {
  void saveConfig();
});

void loadConfig();
