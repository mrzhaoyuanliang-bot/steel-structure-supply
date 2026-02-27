#!/usr/bin/env npx tsx
import "dotenv/config";
import { readFile } from "node:fs/promises";
import path from "node:path";

type ParsedArgs = {
  filePath: string;
  site: string;
  token: string;
  dryRun: boolean;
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

  if (!site || !token) {
    throw new Error(
      "缺少 site 或 token。请通过参数传入 --site/--token，或在 .env 配置 BAIDU_PUSH_SITE/BAIDU_PUSH_TOKEN。",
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

  return { filePath, site, token, dryRun };
}

async function readUrls(filePath: string, site: string): Promise<string[]> {
  const absolutePath = path.resolve(process.cwd(), filePath);
  const raw = await readFile(absolutePath, "utf8");
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"));

  if (!lines.length) {
    throw new Error(`URL 文件为空：${absolutePath}`);
  }

  const siteUrl = new URL(site);
  const deduped = Array.from(new Set(lines));
  const invalid: string[] = [];
  const notSameSite: string[] = [];

  for (const url of deduped) {
    try {
      const parsed = new URL(url);
      if (!/^https?:$/.test(parsed.protocol)) {
        invalid.push(url);
        continue;
      }
      if (parsed.host !== siteUrl.host) {
        notSameSite.push(url);
      }
    } catch {
      invalid.push(url);
    }
  }

  if (invalid.length) {
    throw new Error(`检测到非法 URL（最多显示 10 条）：\n${invalid.slice(0, 10).join("\n")}`);
  }

  if (notSameSite.length) {
    throw new Error(
      `检测到非本站 URL（最多显示 10 条）：\n${notSameSite.slice(0, 10).join("\n")}`,
    );
  }

  return deduped;
}

async function main() {
  const { filePath, site, token, dryRun } = parseArgs();
  const urls = await readUrls(filePath, site);
  // Baidu接口对site参数较敏感，按官方示例使用原样拼接。
  const endpoint = `http://data.zz.baidu.com/urls?site=${site}&token=${token}`;

  if (dryRun) {
    console.log("Dry run 模式，不会真正提交。");
    console.log(`接口地址: ${endpoint}`);
    console.log(`URL 数量: ${urls.length}`);
    console.log(`文件路径: ${path.resolve(process.cwd(), filePath)}`);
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

  if (!response.ok) {
    throw new Error(`提交失败，HTTP 状态码：${response.status}`);
  }

  if (
    typeof parsed === "object" &&
    parsed !== null &&
    "error" in parsed &&
    typeof (parsed as { error: unknown }).error === "number"
  ) {
    throw new Error(`提交失败，百度返回错误：${text}`);
  }
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`baidu:push 执行失败: ${message}`);
  process.exitCode = 1;
});
