// E2E 测试示例：完整的用户流程
import { test, expect } from "@playwright/test";

test.describe("产品收藏完整流程", () => {
  test.beforeEach(async ({ page }) => {
    // 访问首页
    await page.goto("/");

    // 等待页面加载完成
    await page.waitForLoadState("networkidle");
  });

  test("用户应该能够收藏产品", async ({ page }) => {
    // 1. 搜索产品
    await page.fill('[data-testid="search-input"]', "热轧带钢");
    await page.press('[data-testid="search-input"]', "Enter");

    // 2. 等待搜索结果
    await page.waitForSelector('[data-testid="product-list"]');

    // 3. 点击第一个产品
    await page.click('[data-testid="product-item-0"]');

    // 4. 等待产品详情页加载
    await page.waitForSelector('[data-testid="product-detail"]');

    // 5. 点击收藏按钮
    await page.click('[data-testid="favorite-button"]');

    // 6. 验证收藏成功提示
    await expect(page.locator('[data-testid="toast"]')).toContainText("收藏成功");

    // 7. 验证收藏按钮状态变化
    await expect(page.locator('[data-testid="favorite-button"]')).toHaveClass("favorited");
  });

  test("用户应该能够查看收藏列表", async ({ page }) => {
    // 1. 导航到收藏页面
    await page.click('[data-testid="nav-favorites"]');

    // 2. 等待收藏列表加载
    await page.waitForSelector('[data-testid="favorites-list"]');

    // 3. 验证收藏的产品显示
    const favoriteItems = page.locator('[data-testid="favorite-item"]');
    await expect(favoriteItems.first()).toBeVisible();

    // 4. 点击收藏项查看详情
    await favoriteItems.first().click();

    // 5. 验证跳转到产品详情页
    await expect(page).toHaveURL(/\/products\/.+/);
  });

  test("用户应该能够取消收藏", async ({ page }) => {
    // 1. 导航到产品详情页
    await page.goto("/products/strip-hot-355-2.5");
    await page.waitForSelector('[data-testid="product-detail"]');

    // 2. 确认产品已收藏（通过按钮状态）
    const favoriteButton = page.locator('[data-testid="favorite-button"]');
    if (await favoriteButton.hasClass("favorited")) {
      // 3. 点击取消收藏
      await favoriteButton.click();

      // 4. 验证取消成功提示
      await expect(page.locator('[data-testid="toast"]')).toContainText("取消收藏");

      // 5. 验证按钮状态变化
      await expect(favoriteButton).not.toHaveClass("favorited");
    }
  });
});

test.describe("价格计算功能", () => {
  test("价格应该根据规格和规则正确计算", async ({ page }) => {
    // 1. 访问价格计算页面
    await page.goto("/calculator");

    // 2. 选择产品类型
    await page.selectOption('[data-testid="product-type"]', "strip_hot");

    // 3. 输入规格参数
    await page.fill('[data-testid="width"]', "355");
    await page.fill('[data-testid="thickness"]', "2.5");
    await page.selectOption('[data-testid="material"]', "Q235");

    // 4. 选择供应商
    await page.selectOption('[data-testid="supplier"]', "宝钢");

    // 5. 点击计算按钮
    await page.click('[data-testid="calculate-button"]');

    // 6. 验证计算结果显示
    await expect(page.locator('[data-testid="price-result"]')).toBeVisible();

    // 7. 验证价格数值合理性
    const priceElement = page.locator('[data-testid="calculated-price"]');
    const priceText = await priceElement.textContent();
    const price = parseFloat(priceText?.replace(/[^0-9.]/g, "") || "0");

    expect(price).toBeGreaterThan(0);
    expect(price).toBeLessThan(10000); // 合理的价格范围
  });
});

test.describe("响应式设计", () => {
  ["desktop", "tablet", "mobile"].forEach((device) => {
    test(`${device} 设备上的页面布局`, async ({ page }) => {
      // 设置视口大小
      const viewports = {
        desktop: { width: 1280, height: 720 },
        tablet: { width: 768, height: 1024 },
        mobile: { width: 375, height: 667 },
      };

      await page.setViewportSize(viewports[device]);

      // 访问首页
      await page.goto("/");
      await page.waitForLoadState("networkidle");

      // 验证关键元素可见性
      if (device === "mobile") {
        // 移动端应该有汉堡菜单
        await expect(page.locator('[data-testid="mobile-menu"]')).toBeVisible();

        // 导航栏应该是折叠的
        await expect(page.locator('[data-testid="desktop-nav"]')).not.toBeVisible();
      } else {
        // 桌面端应该有完整导航
        await expect(page.locator('[data-testid="desktop-nav"]')).toBeVisible();

        // 移动端菜单应该隐藏
        await expect(page.locator('[data-testid="mobile-menu"]')).not.toBeVisible();
      }
    });
  });
});

test.describe("性能测试", () => {
  test("页面加载性能应该在可接受范围内", async ({ page }) => {
    // 开始性能监控
    const startTime = Date.now();

    // 访问产品列表页
    await page.goto("/products");

    // 等待页面完全加载
    await page.waitForLoadState("networkidle");

    const loadTime = Date.now() - startTime;

    // 验证加载时间在合理范围内（3秒）
    expect(loadTime).toBeLessThan(3000);

    // 获取性能指标
    const performanceMetrics = await page.evaluate(() => {
      const navigation = performance.getEntriesByType(
        "navigation"
      )[0] as PerformanceNavigationTiming;
      return {
        domContentLoaded:
          navigation.domContentLoadedEventEnd - navigation.domContentLoadedEventStart,
        loadComplete: navigation.loadEventEnd - navigation.loadEventStart,
        firstPaint: performance.getEntriesByName("first-paint")[0]?.startTime || 0,
        firstContentfulPaint:
          performance.getEntriesByName("first-contentful-paint")[0]?.startTime || 0,
      };
    });

    // 验证关键性能指标
    expect(performanceMetrics.domContentLoaded).toBeLessThan(2000);
    expect(performanceMetrics.firstContentfulPaint).toBeLessThan(1500);
  });
});

test.describe("可访问性测试", () => {
  test("页面应该满足基本的可访问性要求", async ({ page }) => {
    // 1. 访问首页
    await page.goto("/");
    await page.waitForLoadState("networkidle");

    // 2. 检查页面语言和标题
    const lang = await page.getAttribute("html", "lang");
    expect(lang).toBe("zh-CN");

    const title = await page.title();
    expect(title).toBeTruthy();
    expect(title.length).toBeGreaterThan(0);

    // 3. 检查关键元素的ARIA属性
    const main = page.locator("main");
    await expect(main).toHaveAttribute("role", "main");

    const navigation = page.locator("nav");
    await expect(navigation).toHaveAttribute("role", "navigation");

    // 4. 检查表单可访问性
    const searchInput = page.locator('[data-testid="search-input"]');
    await expect(searchInput).toHaveAttribute("type", "text");
    await expect(searchInput).toHaveAttribute("aria-label");

    // 5. 检查按钮可访问性
    const buttons = page.locator("button");
    const buttonCount = await buttons.count();

    for (let i = 0; i < buttonCount; i++) {
      const button = buttons.nth(i);
      await expect(button).toHaveAttribute("type", "button");
      // 重要按钮应该有aria-label或文本内容
      const hasText = await button.textContent();
      const hasAriaLabel = await button.getAttribute("aria-label");
      expect(hasText || hasAriaLabel).toBeTruthy();
    }

    // 6. 检查图片alt属性
    const images = page.locator("img");
    const imageCount = await images.count();

    for (let i = 0; i < imageCount; i++) {
      const image = images.nth(i);
      await expect(image).toHaveAttribute("alt");
    }
  });
});

test.describe("错误处理", () => {
  test("网络错误应该显示友好的错误信息", async ({ page }) => {
    // Mock网络错误
    await page.route("/api/products", (route) =>
      route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ ok: false, error: "服务器错误" }),
      })
    );

    // 访问产品页面
    await page.goto("/products");

    // 验证错误信息显示
    await expect(page.locator('[data-testid="error-message"]')).toContainText("加载失败");

    // 验证重试按钮
    await expect(page.locator('[data-testid="retry-button"]')).toBeVisible();

    // 点击重试
    await page.click('[data-testid="retry-button"]');

    // 验证重试状态
    await expect(page.locator('[data-testid="loading-spinner"]')).toBeVisible();
  });

  test("404页面应该显示友好的错误页面", async ({ page }) => {
    // 访问不存在的页面
    await page.goto("/non-existent-page");

    // 验证404页面元素
    await expect(page.locator("h1")).toContainText("页面未找到");
    await expect(page.locator('[data-testid="back-to-home"]')).toBeVisible();

    // 点击返回首页
    await page.click('[data-testid="back-to-home"]');

    // 验证跳转到首页
    await expect(page).toHaveURL("/");
  });
});
