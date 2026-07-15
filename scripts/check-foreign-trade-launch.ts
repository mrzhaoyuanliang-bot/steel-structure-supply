import "dotenv/config";
import { access, readdir } from "node:fs/promises";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

const EXPECTED_ORIGIN = "https://mysteelhub.com";
const prisma = new PrismaClient();
const failures: string[] = [];

function check(condition: boolean, message: string) {
  const status = condition ? "PASS" : "FAIL";
  console.log(`[${status}] ${message}`);
  if (!condition) failures.push(message);
}

async function main() {
  check(
    process.env.NEXT_PUBLIC_BASE_URL === EXPECTED_ORIGIN,
    `NEXT_PUBLIC_BASE_URL is ${EXPECTED_ORIGIN}`
  );
  check(
    process.env.NEXT_PUBLIC_SITE_URL === EXPECTED_ORIGIN,
    `NEXT_PUBLIC_SITE_URL is ${EXPECTED_ORIGIN}`
  );

  const columns = await prisma.$queryRawUnsafe<Array<{ Field: string; Type: string }>>(
    "SHOW COLUMNS FROM ContactRequest"
  );
  const messageColumn = columns.find((column) => column.Field === "message");
  check(messageColumn?.Type.toLowerCase() === "text", "ContactRequest.message uses TEXT");

  const smtpKeys = ["SMTP_HOST", "SMTP_USER", "SMTP_PASS", "SMTP_FROM", "RFQ_NOTIFICATION_TO"];
  check(
    smtpKeys.every((key) => Boolean(process.env[key]?.trim())),
    "SMTP notification is configured"
  );
  check(
    Boolean(process.env.GOOGLE_SITE_VERIFICATION?.trim()),
    "Google site verification is configured"
  );

  const uploadsPath = path.join(process.cwd(), "public", "uploads");
  try {
    await access(uploadsPath);
    const entries = await readdir(uploadsPath);
    check(entries.length > 0, "public/uploads exists and contains files");
  } catch {
    check(false, "public/uploads exists and contains files");
  }

  if (failures.length) {
    console.error(`\nLaunch readiness failed: ${failures.length} item(s) require attention.`);
    process.exitCode = 1;
  } else {
    console.log("\nLaunch readiness checks passed.");
  }
}

main()
  .catch((error) => {
    console.error("Launch readiness check failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
