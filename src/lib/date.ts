// src/lib/date.ts

export const SHANGHAI_TIME_ZONE = "Asia/Shanghai";
const SHANGHAI_OFFSET = "+08:00";

function normalizeDateInput(value: string) {
  const text = value.trim();
  if (!text) return text;

  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return `${text}T00:00:00+08:00`;
  }

  const matched = text.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?$/);
  if (matched && !/[zZ]|[+-]\d{2}:\d{2}$/.test(text)) {
    const [, datePart, hour, minute, second] = matched;
    return `${datePart}T${hour}:${minute}:${second || "00"}+08:00`;
  }

  return text;
}

export function parseBusinessDate(value: unknown) {
  if (value == null || value === "") return null;

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }

  if (typeof value !== "string" && typeof value !== "number") return null;

  const date = typeof value === "string" ? new Date(normalizeDateInput(value)) : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function toBusinessIsoString(value: unknown) {
  const date = parseBusinessDate(value);
  return date ? toShanghaiIsoString(date) : null;
}

function getShanghaiDateParts(value: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: SHANGHAI_TIME_ZONE,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    fractionalSecondDigits: 3,
  }).formatToParts(value);

  const read = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value || "";

  return {
    year: read("year"),
    month: read("month"),
    day: read("day"),
    hour: read("hour"),
    minute: read("minute"),
    second: read("second"),
    fractionalSecond: read("fractionalSecond") || "000",
  };
}

export function formatDateKeyInShanghai(value: Date | string | number = new Date()) {
  const date = parseBusinessDate(value);
  if (!date) return "";
  const parts = getShanghaiDateParts(date);
  return `${parts.year}${parts.month}${parts.day}`;
}

export function toShanghaiIsoString(value: Date | string | number = new Date()) {
  const date = parseBusinessDate(value);
  if (!date) return "";
  const parts = getShanghaiDateParts(date);
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}.${parts.fractionalSecond}${SHANGHAI_OFFSET}`;
}

export function nowBusinessIsoString() {
  return toShanghaiIsoString(new Date());
}

export function toShanghaiSqlDateTime(value: Date | string | number = new Date()) {
  const date = parseBusinessDate(value);
  if (!date) return "";
  const parts = getShanghaiDateParts(date);
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}:${parts.second}`;
}

export function nowShanghaiSqlDateTime() {
  return toShanghaiSqlDateTime(new Date());
}

export function formatDateTimeInShanghai(value: Date | string | number | null | undefined) {
  const date = parseBusinessDate(value);
  if (!date) return typeof value === "string" ? value : "—";

  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: SHANGHAI_TIME_ZONE,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(date);
}

export function formatTimeInShanghai(value: Date | string | number | null | undefined) {
  const date = parseBusinessDate(value);
  if (!date) return typeof value === "string" ? value : "—";

  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: SHANGHAI_TIME_ZONE,
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(date);
}

export function formatDateInShanghai(value: Date | string | number | null | undefined) {
  const date = parseBusinessDate(value);
  if (!date) return typeof value === "string" ? value : "—";

  const parts = new Intl.DateTimeFormat("zh-CN", {
    timeZone: SHANGHAI_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;

  if (!year || !month || !day) return typeof value === "string" ? value : "—";
  return `${year}-${month}-${day}`;
}

export function formatDateCnInShanghai(value: Date | string | number | null | undefined) {
  const date = parseBusinessDate(value);
  if (!date) return typeof value === "string" ? value : "—";

  const parts = new Intl.DateTimeFormat("zh-CN", {
    timeZone: SHANGHAI_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;

  if (!year || !month || !day) return typeof value === "string" ? value : "—";
  return `${year}年${month}月${day}日`;
}
