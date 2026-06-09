const BOT_USER_AGENT_KEYWORDS = [
  "bot",
  "spider",
  "crawler",
  "slurp",
  "bingpreview",
  "headless",
  "headlesschrome",
  "facebookexternalhit",
  "bytespider",
  "petalbot",
  "semrush",
  "ahrefs",
  "yandex",
  "baiduspider",
  "googlebot",
  "sogou",
  "yisou",
  "360spider",
  "duckduckbot",
  "mj12bot",
  "dotbot",
  "python-requests",
  "curl",
  "wget",
];

export const BOT_USER_AGENT_SQL_PATTERN = BOT_USER_AGENT_KEYWORDS.join("|");

export function isBotUserAgent(userAgent: string | null | undefined) {
  const ua = String(userAgent || "").toLowerCase();
  if (!ua) return false;
  return BOT_USER_AGENT_KEYWORDS.some((keyword) => ua.includes(keyword));
}
