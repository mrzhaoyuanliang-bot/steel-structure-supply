// 测试工具函数
import { RenderOptions, render as rtlRender } from "@testing-library/react";
import { ReactElement } from "react";

// 自定义渲染函数，包含所有Provider
export interface CustomRenderOptions extends Omit<RenderOptions, "wrapper"> {
  initialRoute?: string;
  initialRouterQuery?: Record<string, string>;
}

// 自定义渲染函数
export function render(ui: ReactElement, options: CustomRenderOptions = {}) {
  const { ...renderOptions } = options;
  return rtlRender(ui, renderOptions);
}

// 重新导出所有 testing-library 工具
export * from "@testing-library/react";
import userEvent from "@testing-library/user-event";
export { userEvent };

// 测试数据工厂
export const createTestUser = (overrides = {}) => ({
  id: 1,
  name: "Test User",
  email: "test@example.com",
  ...overrides,
});

export const createTestProduct = (overrides = {}) => ({
  id: 1,
  name: "Test Product",
  productType: "strip_hot",
  price: 1000,
  ...overrides,
});

export const createTestFavorite = (overrides = {}) => ({
  id: 1,
  userId: "user123",
  productType: "strip_hot",
  spec: "355*2.5",
  thickness: "2.5",
  material: "Q235",
  factory: "宝钢",
  createdAt: new Date(),
  ...overrides,
});

// Mock 数据生成器
export class MockDataGenerator {
  static generateProducts(count = 10) {
    return Array.from({ length: count }, (_, index) =>
      createTestProduct({
        id: index + 1,
        name: `Product ${index + 1}`,
      })
    );
  }

  static generateFavorites(count = 5) {
    return Array.from({ length: count }, (_, index) =>
      createTestFavorite({
        id: index + 1,
        spec: `355*${(index + 1) * 0.5}`,
      })
    );
  }

  static generatePriceRules(count = 5) {
    return Array.from({ length: count }, (_, index) => ({
      id: index + 1,
      productType: "strip_hot",
      ruleType: "thickness",
      condition: `${(index + 1) * 0.5}`,
      adjustValue: index * 10,
      remark: `Test rule ${index + 1}`,
      isActive: true,
      sourceName: null,
      updatedAt: new Date(),
    }));
  }
}

// API mock 工具
export class ApiMock {
  static mockSuccessResponse(data: unknown) {
    return Promise.resolve({
      ok: true,
      data,
      json: () => Promise.resolve({ ok: true, data }),
    });
  }

  static mockErrorResponse(message = "Error", status = 400) {
    return Promise.resolve({
      ok: false,
      error: message,
      status,
      json: () => Promise.resolve({ ok: false, error: message }),
    });
  }

  static mockFetch(response: unknown) {
    (global.fetch as jest.Mock) = jest.fn().mockResolvedValue(response);
  }

  static resetFetchMock() {
    (global.fetch as jest.Mock) = jest.fn();
  }
}

// React 测试工具
export class ReactTestUtils {
  static async waitForLoadingToFinish(getByTestId: (id: string) => HTMLElement) {
    const loadingElement = getByTestId("loading");

    if (loadingElement) {
      await expect(getByTestId("loading")).not.toBeInTheDocument();
    }
  }

  static async waitForElementToAppear(getByTestId: (id: string) => HTMLElement, testId: string) {
    const element = await getByTestId(testId);
    expect(element).toBeInTheDocument();
    return element;
  }

  static async waitForElementToDisappear(getByTestId: (id: string) => HTMLElement, testId: string) {
    await expect(getByTestId(testId)).not.toBeInTheDocument();
  }

  static async clickElement(getByTestId: (id: string) => HTMLElement, testId: string) {
    const element = await getByTestId(testId);
    await userEvent.click(element);
    return element;
  }

  static async typeText(getByTestId: (id: string) => HTMLElement, testId: string, text: string) {
    const element = await getByTestId(testId);
    await userEvent.type(element, text);
    return element;
  }

  static async fillForm(
    getByTestId: (id: string) => HTMLElement,
    formData: Record<string, string>
  ) {
    for (const [field, value] of Object.entries(formData)) {
      const element = await getByTestId(field);
      await userEvent.clear(element);
      await userEvent.type(element, value);
    }
  }
}

// 表单测试工具
export class FormTestUtils {
  static async submitForm(getByRole: (role: string) => HTMLElement) {
    const submitButton = getByRole("button") as HTMLButtonElement;
    await userEvent.click(submitButton);
    return submitButton;
  }

  static expectFieldError(
    getByTestId: (id: string) => HTMLElement,
    fieldName: string,
    errorMessage: string
  ) {
    const errorElement = document.querySelector(`[data-testid="${fieldName}-error"]`);
    expect(errorElement).toHaveTextContent(errorMessage);
  }

  static expectFieldValid(getByTestId: (id: string) => HTMLElement, fieldName: string) {
    const errorElement = document.querySelector(`[data-testid="${fieldName}-error"]`);
    expect(errorElement).not.toBeInTheDocument();
  }

  static async fillAndSubmitForm(
    getByTestId: (id: string) => HTMLElement,
    getByRole: (role: string) => HTMLElement,
    formData: Record<string, string>
  ) {
    await ReactTestUtils.fillForm(getByTestId, formData);
    await FormTestUtils.submitForm(getByRole);
  }
}

// 性能测试工具
export class PerformanceTestUtils {
  static async measureRenderTime(renderFn: () => void, iterations = 100) {
    const times: number[] = [];

    for (let i = 0; i < iterations; i++) {
      const start = performance.now();
      renderFn();
      const end = performance.now();
      times.push(end - start);
    }

    return {
      average: times.reduce((a, b) => a + b, 0) / times.length,
      min: Math.min(...times),
      max: Math.max(...times),
      median: times.sort((a, b) => a - b)[Math.floor(times.length / 2)],
    };
  }

  static expectRenderTimeBelow(renderTime: number, threshold: number) {
    expect(renderTime).toBeLessThan(threshold);
  }
}

// 可访问性测试工具
export class A11yTestUtils {
  static expectButtonToBeAccessible(button: HTMLElement) {
    expect(button).toHaveAttribute("aria-label");
    expect(button).toHaveAttribute("type");
    expect(button).not.toBeDisabled();
  }

  static expectLinkToBeAccessible(link: HTMLElement) {
    expect(link).toHaveAttribute("href");
    expect(link).toHaveAttribute("aria-label");
  }

  static expectImageToBeAccessible(image: HTMLElement) {
    expect(image).toHaveAttribute("alt");
    expect(image).toHaveAttribute("src");
  }

  static expectFormToBeAccessible(form: HTMLElement) {
    const inputs = form.querySelectorAll("input, textarea, select");
    inputs.forEach((input) => {
      expect(input).toHaveAttribute("id");
      expect(input).toHaveAttribute("name");
      if (input.tagName === "INPUT" && input.getAttribute("type") !== "hidden") {
        const label = document.querySelector(`label[for="${input.id}"]`);
        expect(label).toBeInTheDocument();
      }
    });
  }
}
