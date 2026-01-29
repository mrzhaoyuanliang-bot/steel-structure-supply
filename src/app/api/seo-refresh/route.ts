import { NextResponse } from "next/server";
import { exec } from "child_process";
import fs from "fs";
import path from "path";

export async function POST() {
  return new Promise((resolve) => {
    exec("npm run seo:auto", (error, stdout) => {
      const logPath = path.resolve("logs/seo-refresh.log");

      if (error) {
        fs.appendFileSync(logPath, `[ERROR] ${(error as Error).message}\n`);
        return resolve(
          NextResponse.json({ success: false, message: (error as Error).message }, { status: 500 })
        );
      }

      fs.appendFileSync(logPath, `[SUCCESS] ${stdout}\n`);
      resolve(NextResponse.json({ success: true, message: "SEO refreshed successfully" }));
    });
  });
}
