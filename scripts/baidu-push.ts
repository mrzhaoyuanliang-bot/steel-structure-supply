#!/usr/bin/env npx tsx
import "dotenv/config";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

type ParsedArgs = {
  filePath: string;
  site: string;
  token: string;
  dryRun: boolean;
  sitemapUrl: string;
  maxUrls: number;
  coreUrls: string[];
  statePath: string;
  source: "sitemap" | "file";
};

function getArgValue(args: string[], ...keys: string[]): string | undefined {
  for (let i = 0; i < args.length; i += 1) {
    const current = args[i];
    if (keys.includes(current)) {
      return args[i + 1];
    }
  }
  return undefined;
}

function parseArgs(): ParsedArgs {
  const args = process.argv.slice(2);
  const filePath = getArgValue(args, "--file", "-f") ?? "urls.txt";
  const site = getArgValue(args, "--site") ?? process.env.BAIDU_PUSH_SITE ?? "";
  const token = getArgValue(args, "--token") ?? process.env.BAIDU_PUSH_TOKEN ?? "";
  const dryRun = args.includes("--dry-run");
  const sourceArg = getArgValue(args, "--source") ?? process.env.BAIDU_PUSH_SOURCE ?? "sitemap";
  const source = sourceArg === "file" ? "file" : "sitemap";
  const sitemapUrl =
    getArgValue(args, "--sitemap") ?? process.env.BAIDU_PUSH_SITEMAP_URL ?? `${site}/sitemap.xml`;
  const maxUrlsRaw = getArgValue(args, "--max-urls") ?? process.env.BAIDU_PUSH_MAX_URLS ?? "200";
  const maxUrls = Number.parseInt(maxUrlsRaw, 10);
  const coreUrlsRaw = getArgValue(args, "--core-urls") ?? process.env.BAIDU_PUSH_CORE_URLS ?? "";
  const statePath =
    getArgValue(args, "--state") ??
    process.env.BAIDU_PUSH_STATE_PATH ??
    "logs/baidu-push-state.json";

  if (!site || !token) {
    throw new Error(
      "缺少 site 或 token。请通过参数传入 --site/--token，或在 .env 配置 BAIDU_PUSH_SITE/BAIDU_PUSH_TOKEN。"
    );
  }

  let parsedSite: URL;
  try {
    parsedSite = new URL(site);
  } catch {
    throw new Error(`site 格式错误：${site}。示例：https://gangxintong.com`);
  }

  if (!/^https?:$/.test(parsedSite.protocol)) {
    throw new Error(`site 协议必须是 http 或 https：${site}`);
  }

  if (!Number.isFinite(maxUrls) || maxUrls <= 0) {
    throw new Error(`max-urls 必须是正整数，当前值：${maxUrlsRaw}`);
  }

  const defaultCore = [
    `${site}/`,
    `${site}/products`,
    `${site}/news`,
    `${site}/prices`,
    `${site}/projects`,
    `${site}/contact`,
  ];
  const coreUrls = coreUrlsRaw
    ? coreUrlsRaw
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)
    : defaultCore;

  return {
    filePath,
    site,
    token,
    dryRun,
    sitemapUrl,
    maxUrls,
    coreUrls,
    statePath,
    source,
  };
}

function parseXmlLocTags(xml: string): string[] {
  const matches = xml.matchAll(/<loc>([\s\S]*?)<\/loc>/gi);
  const urls: string[] = [];
  for (const match of matches) {
    const value = match[1]?.trim();
    if (value) {
      urls.push(value);
    }
  }
  return urls;
}

function isLikelySitemapIndex(xml: string): boolean {
  return /<sitemapindex[\s>]/i.test(xml);
}

function normalizeAndValidateUrls(input: string[], site: string): string[] {
  const siteUrl = new URL(site);
  const deduped = Array.from(new Set(input));
  const invalid: string[] = [];
  const notSameSite: string[] = [];
  const valid: string[] = [];

  for (const item of deduped) {
    try {
      const parsed = new URL(item);
      if (!/^https?:$/.test(parsed.protocol)) {
        invalid.push(item);
        continue;
      }
      if (parsed.host !== siteUrl.host) {
        notSameSite.push(item);
        continue;
      }
      valid.push(parsed.toString());
    } catch {
      invalid.push(item);
    }
  }

  if (invalid.length) {
    throw new Error(`检测到非法 URL（最多显示 10 条）：\n${invalid.slice(0, 10).join("\n")}`);
  }

  if (notSameSite.length) {
    throw new Error(`检测到非本站 URL（最多显示 10 条）：\n${notSameSite.slice(0, 10).join("\n")}`);
  }

  return valid;
}

async function readUrlsFromFile(filePath: string, site: string): Promise<string[]> {
  const absolutePath = path.resolve(process.cwd(), filePath);
  const raw = await readFile(absolutePath, "utf8");
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"));

  if (!lines.length) {
    throw new Error(`URL 文件为空：${absolutePath}`);
  }

  return normalizeAndValidateUrls(lines, site);
}

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`抓取失败 ${url}，HTTP 状态码：${response.status}`);
  }
  return response.text();
}

async function readUrlsFromSitemap(sitemapUrl: string, site: string): Promise<string[]> {
  const xml = await fetchText(sitemapUrl);
  let urls: string[] = [];

  if (isLikelySitemapIndex(xml)) {
    const childSitemaps = parseXmlLocTags(xml);
    for (const child of childSitemaps) {
      try {
        const childXml = await fetchText(child);
        urls.push(...parseXmlLocTags(childXml));
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.warn(`跳过子 sitemap：${child}，原因：${message}`);
      }
    }
  } else {
    urls = parseXmlLocTags(xml);
  }

  if (!urls.length) {
    throw new Error(`sitemap 未解析到 URL：${sitemapUrl}`);
  }

  return normalizeAndValidateUrls(urls, site);
}

type PushState = {
  lastSeenUrls: string[];
  updatedAt: string;
};

async function readPushState(statePath: string): Promise<PushState> {
  const absolutePath = path.resolve(process.cwd(), statePath);
  try {
    const raw = await readFile(absolutePath, "utf8");
    const parsed = JSON.parse(raw) as Partial<PushState>;
    if (Array.isArray(parsed.lastSeenUrls)) {
      return {
        lastSeenUrls: parsed.lastSeenUrls.filter(
          (item): item is string => typeof item === "string"
        ),
        updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : "",
      };
    }
    return { lastSeenUrls: [], updatedAt: "" };
  } catch {
    return { lastSeenUrls: [], updatedAt: "" };
  }
}

async function writePushState(statePath: string, state: PushState): Promise<void> {
  const absolutePath = path.resolve(process.cwd(), statePath);
  const dir = path.dirname(absolutePath);
  await mkdir(dir, { recursive: true });
  await writeFile(absolutePath, JSON.stringify(state, null, 2), "utf8");
}

function pickUrlsToPush(
  sitemapUrls: string[],
  previousUrls: string[],
  coreUrls: string[],
  maxUrls: number
): { urls: string[]; strategy: "incremental" | "core_fallback"; incrementalCount: number } {
  const previousSet = new Set(previousUrls);
  const incremental = sitemapUrls.filter((url) => !previousSet.has(url));

  if (incremental.length > 0) {
    return {
      urls: incremental.slice(0, maxUrls),
      strategy: "incremental",
      incrementalCount: incremental.length,
    };
  }

  return {
    urls: Array.from(new Set(coreUrls)).slice(0, maxUrls),
    strategy: "core_fallback",
    incrementalCount: 0,
  };
}

async function main() {
  const { filePath, site, token, dryRun, sitemapUrl, maxUrls, coreUrls, statePath, source } =
    parseArgs();
  const state = await readPushState(statePath);
  const allUrls =
    source === "file"
      ? await readUrlsFromFile(filePath, site)
      : await readUrlsFromSitemap(sitemapUrl, site);
  const { urls, strategy, incrementalCount } = pickUrlsToPush(
    allUrls,
    state.lastSeenUrls,
    normalizeAndValidateUrls(coreUrls, site),
    maxUrls
  );
  // Baidu接口对site参数较敏感，按官方示例使用原样拼接。
  const endpoint = `http://data.zz.baidu.com/urls?site=${site}&token=${token}`;

  if (dryRun) {
    console.log("Dry run 模式，不会真正提交。");
    console.log(
      `URL 来源: ${source === "sitemap" ? `sitemap (${sitemapUrl})` : `file (${filePath})`}`
    );
    console.log(`策略: ${strategy === "incremental" ? "增量优先" : "核心页兜底"}`);
    console.log(`sitemap 总数: ${allUrls.length}`);
    console.log(`增量数量: ${incrementalCount}`);
    console.log(`接口地址: ${endpoint}`);
    console.log(`URL 数量: ${urls.length}`);
    console.log("前 10 条 URL:");
    for (const url of urls.slice(0, 10)) {
      console.log(url);
    }
    return;
  }

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "text/plain",
    },
    body: urls.join("\n"),
  });

  const text = await response.text();
  let parsed: unknown = text;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = text;
  }

  console.log("百度 API 响应:");
  console.log(parsed);

  const hasBaiduError =
    typeof parsed === "object" &&
    parsed !== null &&
    "error" in parsed &&
    typeof (parsed as { error: unknown }).error === "number";

  if (!response.ok) {
    throw new Error(`提交失败，HTTP 状态码：${response.status}`);
  }

  if (hasBaiduError) {
    throw new Error(`提交失败，百度返回错误：${text}`);
  }

  await writePushState(statePath, {
    lastSeenUrls: allUrls,
    updatedAt: new Date().toISOString(),
  });

  console.log(
    `推送完成。策略：${strategy === "incremental" ? "增量优先" : "核心页兜底"}，提交 ${urls.length} 条。`
  );
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`baidu:push 执行失败: ${message}`);
  process.exitCode = 1;
});
