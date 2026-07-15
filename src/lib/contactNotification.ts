import nodemailer from "nodemailer";

export type InquiryNotification = {
  id: number;
  name: string;
  email: string;
  phone: string;
  company: string;
  productInterest: string;
  quantity: string;
  destinationPort: string;
  packing: string;
  message: string;
  attachmentUrl: string | null;
  createdAt: Date;
};

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function getAttachmentUrl(pathname: string | null) {
  if (!pathname) return "";
  const baseUrl = (process.env.NEXT_PUBLIC_BASE_URL || "https://mysteelhub.com").replace(
    /\/+$/,
    ""
  );
  return `${baseUrl}${pathname.startsWith("/") ? pathname : `/${pathname}`}`;
}

export async function sendInquiryNotification(inquiry: InquiryNotification) {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();

  if (!host || !user || !pass) {
    return { sent: false, reason: "smtp_not_configured" } as const;
  }

  const port = Number(process.env.SMTP_PORT || "465");
  const secure = (process.env.SMTP_SECURE || "true").toLowerCase() !== "false";
  const to = process.env.RFQ_NOTIFICATION_TO?.trim() || "wangnazhao@gmail.com";
  const attachmentUrl = getAttachmentUrl(inquiry.attachmentUrl);
  const rows = [
    ["询盘编号", String(inquiry.id)],
    ["客户姓名", inquiry.name],
    ["邮箱", inquiry.email],
    ["电话 / WhatsApp", inquiry.phone],
    ["公司", inquiry.company || "未填写"],
    ["产品", inquiry.productInterest || "未填写"],
    ["预计数量", inquiry.quantity || "未填写"],
    ["目的港 / 城市", inquiry.destinationPort || "未填写"],
    ["包装要求", inquiry.packing || "未填写"],
    ["详细需求", inquiry.message || "未填写"],
    ["附件", attachmentUrl || "无"],
  ];
  const text = rows.map(([label, value]) => `${label}: ${value}`).join("\n");
  const htmlRows = rows
    .map(
      ([label, value]) =>
        `<tr><th style="padding:8px;text-align:left;vertical-align:top;background:#f3f4f6">${escapeHtml(label)}</th><td style="padding:8px;white-space:pre-wrap">${escapeHtml(value)}</td></tr>`
    )
    .join("");

  const transporter = nodemailer.createTransport({
    host,
    port: Number.isFinite(port) ? port : 465,
    secure,
    auth: { user, pass },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 12000,
  });

  await transporter.sendMail({
    from: process.env.SMTP_FROM?.trim() || `GXT Steel Hub <${user}>`,
    to,
    replyTo: inquiry.email,
    subject: `[GXT RFQ #${inquiry.id}] ${inquiry.productInterest || inquiry.name}`,
    text: `GXT Steel Hub 收到新的外贸询盘\n\n${text}`,
    html: `<h2>GXT Steel Hub 新询盘</h2><table style="border-collapse:collapse;border:1px solid #e5e7eb">${htmlRows}</table>`,
  });

  return { sent: true } as const;
}
