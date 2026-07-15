import { randomUUID } from "crypto";
import { promises as fs } from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendInquiryNotification } from "@/lib/contactNotification";
import { getUploadsRoot } from "@/utils/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_REQUEST_SIZE = 12 * 1024 * 1024;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX = 5;
const ALLOWED_FILE_TYPES = new Map([
  ["application/pdf", ".pdf"],
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
]);

type RateLimitEntry = { count: number; resetAt: number };
const globalRateLimit = globalThis as typeof globalThis & {
  rfqRateLimit?: Map<string, RateLimitEntry>;
};
const rateLimitStore = globalRateLimit.rfqRateLimit || new Map<string, RateLimitEntry>();
globalRateLimit.rfqRateLimit = rateLimitStore;

function json(body: unknown, status = 200) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "no-store");
  return response;
}

function readText(form: FormData, key: string, maxLength: number) {
  return String(form.get(key) || "")
    .trim()
    .slice(0, maxLength);
}

function getClientIp(req: Request) {
  return (
    req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-real-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

function isRateLimited(ip: string) {
  const now = Date.now();
  const current = rateLimitStore.get(ip);
  if (!current || current.resetAt <= now) {
    rateLimitStore.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return false;
  }
  current.count += 1;
  return current.count > RATE_LIMIT_MAX;
}

function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export async function POST(req: Request) {
  const contentLength = Number(req.headers.get("content-length") || "0");
  if (contentLength > MAX_REQUEST_SIZE) {
    return json({ ok: false, msg: "The request is too large." }, 413);
  }
  if (isRateLimited(getClientIp(req))) {
    return json({ ok: false, msg: "Too many submissions. Please try again later." }, 429);
  }

  let savedFilePath: string | null = null;
  try {
    const form = await req.formData();
    if (readText(form, "website", 200)) {
      return json({ ok: true });
    }

    const name = readText(form, "name", 120);
    const email = readText(form, "email", 180);
    const phone = readText(form, "phone", 80);
    const company = readText(form, "company", 180);
    const productInterest = readText(form, "productInterest", 240);
    const quantity = readText(form, "quantity", 120);
    const destinationPort = readText(form, "destinationPort", 180);
    const packing = readText(form, "packing", 180);
    const message = readText(form, "message", 4000);
    const privacyConsent = readText(form, "privacyConsent", 20);

    if (!name || !email || !phone) {
      return json({ ok: false, msg: "Name, email, and phone are required." }, 400);
    }
    if (!isValidEmail(email)) {
      return json({ ok: false, msg: "Please enter a valid email address." }, 400);
    }
    if (privacyConsent !== "accepted") {
      return json({ ok: false, msg: "Privacy consent is required." }, 400);
    }

    const fileValue = form.get("image");
    const file = fileValue instanceof File && fileValue.size > 0 ? fileValue : null;
    let imageUrl: string | null = null;

    if (file) {
      const extension = ALLOWED_FILE_TYPES.get(file.type);
      if (!extension) {
        return json({ ok: false, msg: "Only PDF, JPG, PNG, and WebP files are supported." }, 400);
      }
      if (file.size > MAX_FILE_SIZE) {
        return json({ ok: false, msg: "The attachment must be 10 MB or smaller." }, 400);
      }

      const uploadDir = path.join(getUploadsRoot(), "contact");
      await fs.mkdir(uploadDir, { recursive: true });
      const filename = `${Date.now()}-${randomUUID()}${extension}`;
      savedFilePath = path.join(uploadDir, filename);
      await fs.writeFile(savedFilePath, Buffer.from(await file.arrayBuffer()));
      imageUrl = `/uploads/contact/${filename}`;
    }

    const storedMessage = [
      `Name: ${name}`,
      `Email: ${email}`,
      company ? `Company: ${company}` : "",
      productInterest ? `Product Interest: ${productInterest}` : "",
      quantity ? `Quantity: ${quantity}` : "",
      destinationPort ? `Destination Port/City: ${destinationPort}` : "",
      packing ? `Packing: ${packing}` : "",
      `Message: ${message || "(no additional message)"}`,
      `Privacy Consent: Accepted at ${new Date().toISOString()}`,
    ]
      .filter(Boolean)
      .join("\n");

    const record = await prisma.contactRequest.create({
      data: { phone, message: storedMessage, imageUrl, status: "pending" },
    });

    let notificationSent = false;
    try {
      const result = await sendInquiryNotification({
        id: record.id,
        name,
        email,
        phone,
        company,
        productInterest,
        quantity,
        destinationPort,
        packing,
        message,
        attachmentUrl: imageUrl,
        createdAt: record.createdAt,
      });
      notificationSent = result.sent;
      if (!result.sent) {
        console.warn(`RFQ #${record.id} saved but email notification is not configured.`);
      }
    } catch (error) {
      console.error(`RFQ #${record.id} saved but email notification failed:`, error);
    }

    return json({ ok: true, data: { id: record.id, notificationSent } });
  } catch (error) {
    if (savedFilePath) {
      await fs.unlink(savedFilePath).catch(() => undefined);
    }
    console.error("RFQ submission failed:", error);
    return json({ ok: false, msg: "Server error. Please try again later." }, 500);
  }
}
