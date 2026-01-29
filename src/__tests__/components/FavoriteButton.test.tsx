// 收藏功能测试示例
import { render, screen, fireEvent, waitFor } from "@/__tests__/utils/testUtils";
import FavoriteButton from "@/components/FavoriteButton";
import "@testing-library/jest-dom";

describe("FavoriteButton", () => {
  const mockProductId = 123;
  const mockKey = "strip_hot|355*2.5";

  beforeEach(() => {
    // 清除所有mock
    jest.clearAllMocks();

    // Mock fetch
    global.fetch = jest.fn();
  });

  it("应该渲染收藏按钮", () => {
    render(
      <FavoriteButton
        productId={mockProductId}
        keyValue={mockKey}
        initial={false}
        onNeedLogin={() => {}}
      />
    );

    expect(screen.getByRole("button")).toBeInTheDocument();
  });

  it("应该显示收藏状态", async () => {
    // Mock 检查收藏状态的API响应
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      favorited: true,
    });

    render(
      <FavoriteButton
        productId={mockProductId}
        keyValue={mockKey}
        initial={true}
        onNeedLogin={() => {}}
      />
    );

    await waitFor(() => {
      expect(screen.getByRole("button")).toHaveClass("text-red-500");
    });
  });

  it("应该能够切换收藏状态", async () => {
    // Mock 切换收藏状态的API响应
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      favorited: true,
    });

    render(
      <FavoriteButton
        productId={mockProductId}
        keyValue={mockKey}
        initial={false}
        onNeedLogin={() => {}}
      />
    );

    const button = screen.getByRole("button");

    // 点击按钮切换收藏状态
    fireEvent.click(button);

    await waitFor(() => {
      expect(button).toHaveClass("text-red-500");
    });

    // 验证API调用
    expect(global.fetch).toHaveBeenCalledWith("/api/favorites/toggle", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        key: mockKey,
        productId: mockProductId,
      }),
    });
  });

  it("应该处理API错误", async () => {
    // Mock API错误响应
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: false,
      msg: "服务器错误",
    });

    render(
      <FavoriteButton
        productId={mockProductId}
        keyValue={mockKey}
        initial={false}
        onNeedLogin={() => {}}
      />
    );

    const button = screen.getByRole("button");
    fireEvent.click(button);

    // 验证按钮状态没有改变
    expect(button).not.toHaveClass("text-red-500");
  });

  it("未登录时应该显示登录提示", async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: false,
      msg: "请先登录",
    });

    const mockOnNeedLogin = jest.fn();

    render(
      <FavoriteButton
        productId={mockProductId}
        keyValue={mockKey}
        initial={false}
        onNeedLogin={mockOnNeedLogin}
      />
    );

    const button = screen.getByRole("button");
    fireEvent.click(button);

    await waitFor(() => {
      expect(mockOnNeedLogin).toHaveBeenCalled();
    });
  });
});
