// Playwright E2E 测试配置
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",

  // 全局测试配置
  use: {
    // 基础URL
    baseURL: process.env.E2E_BASE_URL || "http://localhost:3000",

    // 截图配置
    trace: "on-first-retry",
    screenshot: "only-on-failure",

    // 视频录制（仅在失败时）
    video: "retain-on-failure",

    // 浏览器上下文
    contextOptions: {
      // 视口大小
      viewport: { width: 1280, height: 720 },

      // 忽略 HTTPS 证书错误
      ignoreHTTPSErrors: true,

      // 用户代理
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
    },
  },

  // 测试超时
  timeout: 30000,

  // 测试文件匹配模式
  testMatch: "**/*.e2e.ts",

  // 并发工作进程数
  workers: process.env.CI ? 1 : undefined,

  // 报告配置
  reporter: [
    ["html", { outputFolder: "e2e-results" }],
    ["junit", { outputFile: "e2e-results.xml" }],
  ],

  // 项目配置
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "firefox",
      use: { ...devices["Desktop Firefox"] },
    },
    {
      name: "webkit",
      use: { ...devices["Desktop Safari"] },
    },
    // 移动端测试
    {
      name: "mobile-chrome",
      use: {
        ...devices["Desktop Chrome"],
        contextOptions: {
          viewport: { width: 375, height: 667 },
          isMobile: true,
          hasTouch: true,
        },
      },
    },
  ],

  // Web 服务器配置（如果需要）
  webServer: {
    command: "npm run dev",
    port: 3000,
    reuseExistingServer: !process.env.CI,
  },

  // 全局设置文件
  globalSetup: "./e2e/global-setup.ts",
  globalTeardown: "./e2e/global-teardown.ts",

  // 输出目录
  outputDir: "e2e-results",

  // 环境变量
  env: {
    NODE_ENV: "test",
  },
});
