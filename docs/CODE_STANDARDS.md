# 代码规范和最佳实践指南

## 📋 目录

1. [TypeScript 规范](#typescript-规范)
2. [React 组件规范](#react-组件规范)
3. [API 设计规范](#api-设计规范)
4. [文件和命名规范](#文件和命名规范)
5. [Git 工作流程](#git-工作流程)
6. [代码审查流程](#代码审查流程)
7. [文档编写规范](#文档编写规范)

---

## 🔧 TypeScript 规范

### 类型定义

```typescript
// ✅ 优先使用 interface
interface User {
  id: number;
  name: string;
}

// ✅ 需要联合类型或工具类型时使用 type
type UserRole = "admin" | "user" | "guest";
type ApiCallback<T> = (data: T) => void;

// ✅ 避免使用 any，使用具体类型或 unknown
function processData(data: unknown) {
  if (typeof data === "string") {
    return data.trim();
  }
  throw new Error("Invalid data type");
}

// ✅ 使用泛型提高代码复用性
interface ApiResponse<T> {
  ok: boolean;
  data?: T;
  error?: string;
}
```

### 类型守卫

```typescript
// ✅ 自定义类型守卫
function isUser(value: unknown): value is User {
  return typeof value === "object" && value !== null && "id" in value && "name" in value;
}

// ✅ 使用类型守卫
function processUser(input: unknown) {
  if (isUser(input)) {
    // input 现在 TypeScript 知道是 User 类型
    return input.name.toUpperCase();
  }
}
```

### 枚举使用

```typescript
// ✅ 使用 const enum 提高性能
const enum ErrorCode {
  INVALID_REQUEST = "INVALID_REQUEST",
  NOT_FOUND = "NOT_FOUND",
  SERVER_ERROR = "SERVER_ERROR",
}

// ✅ 字符串枚举用于API响应
type UserRole = "admin" | "user" | "guest";
```

---

## ⚛️ React 组件规范

### 组件定义

```typescript
// ✅ 函数组件，使用 React.FC
interface ButtonProps {
  children: React.ReactNode;
  onClick?: () => void;
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  onClick,
  variant = 'primary',
  disabled = false
}) => {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`btn btn-${variant}`}
    >
      {children}
    </button>
  );
};
```

### Hooks 使用规范

```typescript
// ✅ 自定义 Hook 命名以 use 开头
function useUserProfile(userId: string) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!userId) return;

    setLoading(true);
    fetchUserProfile(userId)
      .then(setProfile)
      .finally(() => setLoading(false));
  }, [userId]);

  return { profile, loading };
}

// ✅ 正确的依赖数组
useEffect(() => {
  // 依赖项必须包含所有外部使用的变量
  fetchData(id, options);
}, [id, options.sortBy, options.filter]);
```

### 组件结构

```typescript
// ✅ 标准组件结构
interface ProductCardProps {
  product: Product;
  onEdit?: (product: Product) => void;
  onDelete?: (productId: number) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  onEdit,
  onDelete
}) => {
  // 1. Hooks
  const [isExpanded, setIsExpanded] = useState(false);
  const { isFavorite, toggleFavorite } = useFavorites();

  // 2. 事件处理函数
  const handleEdit = useCallback(() => {
    onEdit?.(product);
  }, [product, onEdit]);

  const handleDelete = useCallback(() => {
    if (confirm('确定要删除吗？')) {
      onDelete?.(product.id);
    }
  }, [product.id, onDelete]);

  // 3. 渲染逻辑
  return (
    <div className="product-card">
      <ProductHeader product={product} />
      {isExpanded && <ProductDetails product={product} />}
      <ProductActions
        onEdit={handleEdit}
        onDelete={handleDelete}
        onFavorite={toggleFavorite}
      />
    </div>
  );
};
```

---

## 🌐 API 设计规范

### RESTful API 设计

```typescript
// ✅ 统一的响应格式
interface ApiResponse<T = any> {
  ok: boolean;
  data?: T;
  msg?: string;
  error?: string;
  code?: string;
}

// ✅ GET 请求参数类型
interface GetProductsParams {
  page?: number;
  pageSize?: number;
  category?: string;
  search?: string;
}

// ✅ POST 请求体类型
interface CreateProductRequest {
  name: string;
  category: string;
  price: number;
}
```

### API 路由实现

```typescript
// ✅ 标准路由结构
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const validatedParams = validateGetParams(searchParams);

    const products = await getProducts(validatedParams);

    return createSuccessResponse(products);
  } catch (error) {
    return ErrorHandler.handle(error);
  }
}

// ✅ 输入验证
function validateGetParams(searchParams: URLSearchParams): GetProductsParams {
  const page = Math.max(1, Number(searchParams.get("page") || "1"));
  const pageSize = Math.min(100, Math.max(1, Number(searchParams.get("pageSize") || "20")));

  if (page < 1 || pageSize < 1) {
    throw new ValidationError("分页参数无效");
  }

  return {
    page,
    pageSize,
    category: searchParams.get("category") || undefined,
    search: searchParams.get("search")?.trim(),
  };
}
```

---

## 📁 文件和命名规范

### 文件命名

```
src/
├── components/           # 组件目录
│   ├── Button.tsx       # PascalCase，React 组件
│   ├── useUserProfile.tsx # PascalCase，含 Hook 的组件
│   └── index.ts         # 导出文件
├── hooks/              # Hook 目录
│   ├── useApi.ts         # camelCase，以 use 开头
│   └── useLocalStorage.ts
├── lib/                # 工具库
│   ├── utils.ts          # 工具函数
│   ├── constants.ts      # 常量
│   └── types.ts          # 类型定义
├── pages/              # Next.js 页面
│   ├── api/            # API 路由
│   │   └── users.ts
│   └── index.tsx        # 页面组件
└── styles/             # 样式文件
    ├── globals.css      # 全局样式
    └── components/      # 组件样式
```

### 命名规范

```typescript
// ✅ 变量和函数：camelCase
const userProfile = getUserProfile();
const handleSubmit = () => { };

// ✅ 常量：UPPER_SNAKE_CASE
const API_BASE_URL = 'https://api.example.com';
const MAX_RETRY_ATTEMPTS = 3;

// ✅ 类型和接口：PascalCase
interface UserProfile {
  id: number;
  name: string;
}

type UserRole = 'admin' | 'user';

// ✅ 枚举：PascalCase
enum HttpStatus {
  OK = 200,
  NOT_FOUND = 404,
  INTERNAL_SERVER_ERROR = 500
}

// ✅ CSS 类名：kebab-case
.product-card {
  padding: 16px;
  border-radius: 8px;
}

.product-card--large {
  padding: 24px;
}

.product-card__title {
  font-size: 18px;
  font-weight: bold;
}
```

---

## 🔄 Git 工作流程

### 分支命名规范

```bash
# 功能分支
feature/user-authentication
feature/product-search

# 修复分支
fix/login-validation-error
fix/memory-leak-in-dashboard

# 热修复分支
hotfix/critical-security-patch

# 发布分支
release/v2.1.0

# 开发分支
develop
main
```

### Commit 消息规范

```bash
# 格式：<type>(<scope>): <description>

# 功能
feat(auth): add user login functionality
feat(products): implement product search with filters

# 修复
fix(api): handle null response in user profile
fix(ui): resolve button alignment issue on mobile

# 文档
docs(readme): update installation instructions
docs(api): add authentication endpoint documentation

# 样式
style(components): update button hover effects
style(layout): improve mobile responsiveness

# 重构
refactor(hooks): optimize useUserProfile performance
refactor(api): extract common response utilities

# 测试
test(auth): add unit tests for login validation
test(e2e): add checkout flow end-to-end tests

# 构建
build(webpack): upgrade to version 5.0
build(deps): update react to v18.2.0
```

### 提交消息示例

```bash
feat(auth): implement OAuth2.0 authentication with Google

- Add Google OAuth provider configuration
- Implement OAuth callback handling
- Update user model to store OAuth provider info
- Add login and logout functionality

Closes #123
```

---

## 👥 代码审查流程

### Pull Request 模板

```markdown
## 📝 变更描述

简要描述本次变更的内容和目的。

## 🎯 变更类型

- [ ] 新功能
- [ ] Bug 修复
- [ ] 重构
- [ ] 文档更新
- [ ] 性能优化
- [ ] 样式调整

## 📋 检查清单

- [ ] 代码遵循项目编码规范
- [ ] 自测通过，无 console.error
- [ ] 添加了必要的类型定义
- [ ] 添加了错误处理
- [ ] 更新了相关文档
- [ ] 添加了单元测试（如需要）
- [ ] 兼容性检查通过

## 🧪 测试说明

描述如何测试这些变更。

## 📸 截图（如适用）

添加相关截图或 GIF。

## 🔗 相关 Issue

Closes #(issue number)
```

### 审查要点

1. **代码质量**
   - 是否遵循编码规范
   - 是否有明显的性能问题
   - 是否有潜在的安全隐患

2. **功能正确性**
   - 是否实现了预期功能
   - 边界情况是否处理正确
   - 是否有兼容性问题

3. **可维护性**
   - 代码结构是否清晰
   - 注释是否充分
   - 是否过度设计

---

## 📚 文档编写规范

### JSDoc 注释规范

````typescript
/**
 * 获取用户信息
 * @param userId - 用户ID
 * @param includeProfile - 是否包含详细资料
 * @returns 用户信息，如果用户不存在返回 null
 * @throws {ValidationError} 当 userId 无效时
 * @example
 * ```typescript
 * const user = await getUser(123, true);
 * console.log(user.name); // 'John Doe'
 * ```
 */
async function getUser(userId: number, includeProfile = false): Promise<User | null> {
  // 实现代码
}
````

### README 文档结构

```markdown
# 项目名称

简短的项目描述。

## 🚀 功能特性

- 功能一
- 功能二
- 功能三

## 📦 安装说明

\`\`\`bash
npm install project-name
\`\`\`

## 🛠️ 使用示例

基本的使用方法。

## 🔧 配置选项

可配置的选项说明。

## 📚 API 文档

详细的 API 说明。

## 🧪 测试

如何运行测试。

## 🤝 贡献指南

如何参与贡献。

## 📄 许可证

许可证信息。
```

### 内联注释规范

```typescript
// ✅ 单行注释：解释代码意图
const retryCount = 3; // 重试次数限制，避免无限循环

// ✅ 块注释：解释复杂逻辑
/*
 * 这里需要特殊处理价格的取整规则：
 * 1. 个位数小于3时舍去
 * 2. 个位数大于等于3时进位到10
 */
function roundPrice(price: number): number {
  // 实现逻辑
}

// ✅ TODO 注释：标记待完成的工作
// TODO: 添加国际语言支持

// ✅ FIXME 注释：标记需要修复的问题
// FIXME: 这里在移动端有布局问题

// ✅ HACK 注释：标记临时解决方案
// HACK: 临时修复，下个版本重构
```

---

## 🔍 静态分析工具

### ESLint 配置

```json
{
  "extends": [
    "@typescript-eslint/recommended",
    "plugin:react/recommended",
    "plugin:react-hooks/recommended"
  ],
  "rules": {
    "@typescript-eslint/no-unused-vars": "error",
    "@typescript-eslint/explicit-function-return-type": "warn",
    "react/prop-types": "off",
    "react-hooks/rules-of-hooks": "error",
    "react-hooks/exhaustive-deps": "warn"
  }
}
```

### Prettier 配置

```json
{
  "semi": true,
  "trailingComma": "es5",
  "singleQuote": true,
  "printWidth": 100,
  "tabWidth": 2,
  "useTabs": false
}
```

---

## 📈 性能优化指南

### React 性能优化

```typescript
// ✅ 使用 React.memo 避免不必要的重渲染
export const ProductCard = React.memo<ProductCardProps>(({ product }) => {
  return <div>{product.name}</div>;
});

// ✅ 使用 useMemo 缓存计算结果
const expensiveValue = useMemo(() => {
  return calculateExpensiveValue(items);
}, [items]);

// ✅ 使用 useCallback 缓存函数
const handleClick = useCallback(() => {
  onItemClick(item.id);
}, [item.id, onItemClick]);

// ✅ 避免在渲染中创建新对象/数组
const style = useMemo(() => ({
  backgroundColor: isSelected ? 'blue' : 'white'
}), [isSelected]);
```

### 代码分割

```typescript
// ✅ 动态导入组件
const HeavyComponent = lazy(() => import('./HeavyComponent'));

// ✅ 使用 Suspense 处理加载状态
<Suspense fallback={<div>Loading...</div>}>
  <HeavyComponent />
</Suspense>
```

---

## 🧪 测试规范

### 单元测试

```typescript
describe("UserUtils", () => {
  describe("formatUserName", () => {
    it("should format user name correctly", () => {
      // Arrange
      const user = { firstName: "John", lastName: "Doe" };

      // Act
      const result = formatUserName(user);

      // Assert
      expect(result).toBe("John Doe");
    });

    it("should handle empty last name", () => {
      // Arrange
      const user = { firstName: "John", lastName: "" };

      // Act
      const result = formatUserName(user);

      // Assert
      expect(result).toBe("John");
    });
  });
});
```

---

这个规范文档涵盖了从代码编写到提交审查的完整流程，确保团队代码质量和一致性。
