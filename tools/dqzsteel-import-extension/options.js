const apiBaseUrlEl = document.getElementById("apiBaseUrl");
const tokenEl = document.getElementById("token");
const saveBtn = document.getElementById("saveBtn");
const statusEl = document.getElementById("status");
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

function showStatus(text, isError = false) {
  statusEl.textContent = text;
  statusEl.style.color = isError ? "#b91c1c" : "#065f46";
}

async function loadConfig() {
  const defaults = {
    gangxintongImportToken: "",
    gangxintongApiBaseUrl: "https://gangxintong.com",
  };

  const data = await extensionStorage.get(defaults);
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

  await extensionStorage.set({
    gangxintongApiBaseUrl: apiBaseUrl,
    gangxintongImportToken: token,
  });

  showStatus("保存成功");
}

saveBtn.addEventListener("click", () => {
  void saveConfig();
});

void loadConfig();
