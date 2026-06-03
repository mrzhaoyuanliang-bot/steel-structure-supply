import { promises as fs } from "node:fs";
import path from "node:path";

type IndexSection = "current" | "completed" | "research";

type IndexEntry = {
  section: IndexSection;
  feature: string;
  file: string;
  status: string | null;
  line: number;
};

const ROOT = process.cwd();
const SISYPHUS_DIR = path.join(ROOT, ".sisyphus");
const INDEX_PATH = path.join(SISYPHUS_DIR, "INDEX.md");
const PLANS_DIR = path.join(SISYPHUS_DIR, "plans");

function normalizeRelativeFile(value: string) {
  return value.replace(/^`|`$/g, "").trim();
}

function extractPlanStatus(markdown: string) {
  const matched = markdown.match(/^- 状态：(.+)$/m);
  return matched ? matched[1].trim() : null;
}

function normalizePlanStatus(status: string | null) {
  const text = String(status || "")
    .trim()
    .replace(/^`|`$/g, "");
  if (text === "✅ 完成") return "已完成";
  return text;
}

function parseTableRows(section: IndexSection, lines: string[], startLine: number) {
  const entries: IndexEntry[] = [];

  for (let index = 0; index < lines.length; index += 1) {
    const raw = lines[index]?.trim() || "";
    if (!raw.startsWith("|")) continue;
    if (raw.includes("---")) continue;

    const cells = raw
      .split("|")
      .slice(1, -1)
      .map((cell) => cell.trim());
    if (cells.length < 2) continue;

    const feature = cells[0] || "";
    const fileCell = cells[1] || "";
    const file = normalizeRelativeFile(fileCell);

    if (!file || file === "文件" || file === "—") continue;
    if (!file.endsWith(".md")) continue;

    entries.push({
      section,
      feature,
      file,
      status: section === "current" ? normalizePlanStatus(cells[2] || null) : null,
      line: startLine + index,
    });
  }

  return entries;
}

function parseIndexSections(markdown: string) {
  const lines = markdown.split("\n");
  const sections = new Map<IndexSection, { start: number; lines: string[] }>();
  const sectionTitles: Array<{ section: IndexSection; title: string }> = [
    { section: "current", title: "## 当前进行中" },
    { section: "completed", title: "## 已完成功能" },
    { section: "research", title: "## 研究与背景" },
  ];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]?.trim() || "";
    const matched = sectionTitles.find((item) => item.title === line);
    if (!matched) continue;

    const nextHeaderIndex = lines.findIndex(
      (candidate, candidateIndex) => candidateIndex > i && candidate.startsWith("## ")
    );
    const end = nextHeaderIndex === -1 ? lines.length : nextHeaderIndex;
    sections.set(matched.section, {
      start: i + 1,
      lines: lines.slice(i + 1, end),
    });
  }

  return sections;
}

async function main() {
  const problems: string[] = [];

  const [indexMarkdown, planDirEntries] = await Promise.all([
    fs.readFile(INDEX_PATH, "utf8"),
    fs.readdir(PLANS_DIR, { withFileTypes: true }),
  ]);

  const sections = parseIndexSections(indexMarkdown);
  const currentSection = sections.get("current");
  const completedSection = sections.get("completed");
  const researchSection = sections.get("research");

  if (!currentSection) {
    problems.push("INDEX.md 缺少“当前进行中”章节。");
  }
  if (!completedSection) {
    problems.push("INDEX.md 缺少“已完成功能”章节。");
  }

  const currentEntries = currentSection
    ? parseTableRows("current", currentSection.lines, currentSection.start)
    : [];
  const completedEntries = completedSection
    ? parseTableRows("completed", completedSection.lines, completedSection.start)
    : [];
  const researchEntries = researchSection
    ? parseTableRows("research", researchSection.lines, researchSection.start)
    : [];

  const activeEntries = [...currentEntries, ...completedEntries];
  const activeFileToEntries = new Map<string, IndexEntry[]>();
  for (const entry of activeEntries) {
    const existing = activeFileToEntries.get(entry.file) || [];
    existing.push(entry);
    activeFileToEntries.set(entry.file, existing);
  }

  for (const [file, entries] of activeFileToEntries.entries()) {
    if (entries.length > 1) {
      const positions = entries.map((entry) => `${entry.section}@L${entry.line}`).join("、");
      problems.push(`${file} 在 INDEX.md 中重复登记：${positions}`);
    }
  }

  const researchFiles = new Set(researchEntries.map((entry) => entry.file));
  const planFiles = planDirEntries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
    .map((entry) => `plans/${entry.name}`);

  for (const file of planFiles) {
    if (!activeFileToEntries.has(file) && !researchFiles.has(file)) {
      problems.push(`${file} 未登记在 INDEX.md 的“当前进行中”或“已完成功能”中。`);
    }
  }

  for (const entry of activeEntries) {
    const absolutePath = path.join(SISYPHUS_DIR, entry.file);

    try {
      const content = await fs.readFile(absolutePath, "utf8");
      const status = normalizePlanStatus(extractPlanStatus(content));
      if (!status) {
        problems.push(`${entry.file} 缺少“状态”字段。`);
        continue;
      }

      if (entry.section === "current" && status !== entry.status) {
        problems.push(
          `${entry.file} 在 INDEX.md 当前表状态是“${entry.status || "空"}”，但文档状态是“${status}”。`
        );
      }

      if (entry.section === "completed" && status !== "已完成") {
        problems.push(`${entry.file} 在 INDEX.md 中标记为“已完成功能”，但文档状态是“${status}”。`);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      problems.push(`${entry.file} 读取失败：${message}`);
    }
  }

  if (problems.length > 0) {
    console.error("Sisyphus 文档一致性检查失败：");
    for (const problem of problems) {
      console.error(`- ${problem}`);
    }
    process.exitCode = 1;
    return;
  }

  console.log(
    `Sisyphus 文档一致性检查通过：${currentEntries.length} 个进行中，${completedEntries.length} 个已完成。`
  );
}

void main();
