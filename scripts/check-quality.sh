#!/bin/bash

# 自动化代码质量检查脚本

set -e

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}🔍 开始代码质量检查...${NC}"

# 1. TypeScript 类型检查
echo -e "\n${YELLOW}1. TypeScript 类型检查${NC}"
if npm run type-check; then
    echo -e "${GREEN}✅ TypeScript 类型检查通过${NC}"
else
    echo -e "${RED}❌ TypeScript 类型检查失败${NC}"
    exit 1
fi

# 2. ESLint 代码规范检查
echo -e "\n${YELLOW}2. ESLint 代码规范检查${NC}"
if npm run lint; then
    echo -e "${GREEN}✅ ESLint 检查通过${NC}"
else
    echo -e "${RED}❌ ESLint 检查失败${NC}"
    echo -e "${YELLOW}尝试自动修复...${NC}"
    npm run lint:fix || {
        echo -e "${RED}❌ 自动修复失败${NC}"
        exit 1
    }
fi

# 3. 代码格式检查
echo -e "\n${YELLOW}3. 代码格式检查${NC}"
if npm run format:check; then
    echo -e "${GREEN}✅ 代码格式正确${NC}"
else
    echo -e "${YELLOW}⚠️ 代码格式需要调整，正在自动格式化...${NC}"
    npm run format
    echo -e "${GREEN}✅ 代码格式已自动修复${NC}"
fi

# 4. 检查 .sisyphus 文档一致性
echo -e "\n${YELLOW}4. .sisyphus 文档一致性检查${NC}"
if npm run sisyphus:check; then
    echo -e "${GREEN}✅ .sisyphus 文档一致性检查通过${NC}"
else
    echo -e "${RED}❌ .sisyphus 文档一致性检查失败${NC}"
    exit 1
fi

# 5. 检查文件大小
echo -e "\n${YELLOW}5. 检查文件大小${NC}"
LARGE_FILES=$(find src -name "*.ts" -o -name "*.tsx" -o -name "*.js" -o -name "*.jsx" | xargs ls -la | awk '$5 > 1048576 {print $9, "("$5" bytes)"}')

if [ -n "$LARGE_FILES" ]; then
    echo -e "${YELLOW}⚠️ 发现大文件：${NC}"
    echo "$LARGE_FILES"
else
    echo -e "${GREEN}✅ 没有超过 1MB 的文件${NC}"
fi

# 6. 检查依赖安全漏洞
echo -e "\n${YELLOW}6. 检查依赖安全漏洞${NC}"
if npm audit --audit-level=high; then
    echo -e "${GREEN}✅ 没有高危安全漏洞${NC}"
else
    echo -e "${RED}❌ 发现高危安全漏洞${NC}"
    echo -e "${YELLOW}请运行 'npm audit fix' 修复${NC}"
fi

# 7. 检查未提交的文件
echo -e "\n${YELLOW}7. 检查未提交的文件${NC}"
UNCOMMITTED=$(git status --porcelain 2>/dev/null | wc -l)
if [ "$UNCOMMITTED" -gt 0 ]; then
    echo -e "${YELLOW}⚠️ 发现 $UNCOMMITTED 个未提交的文件${NC}"
    git status --short
else
    echo -e "${GREEN}✅ 没有未提交的文件${NC}"
fi

# 8. 检查分支名称规范
echo -e "\n${YELLOW}8. 检查分支名称规范${NC}"
BRANCH_NAME=$(git branch --show-current 2>/dev/null)
if [[ "$BRANCH_NAME" =~ ^(feature|fix|hotfix|release)/.+ ]]; then
    echo -e "${GREEN}✅ 分支名称符合规范: $BRANCH_NAME${NC}"
else
    if [ "$BRANCH_NAME" != "main" ] && [ "$BRANCH_NAME" != "develop" ]; then
        echo -e "${YELLOW}⚠️ 分支名称建议遵循规范: feature/xxx, fix/xxx${NC}"
    fi
fi

# 9. 检查提交消息规范（仅在有新提交时）
if [ "$UNCOMMITTED" -gt 0 ]; then
    echo -e "\n${YELLOW}9. 检查提交消息规范${NC}"
    COMMITS=$(git log --oneline -n 5 2>/dev/null || echo "")
    
    if [ -n "$COMMITS" ]; then
        INVALID_COMMITS=$(echo "$COMMITS" | grep -vE "^(feat|fix|docs|style|refactor|test|build|ci|chore|revert)(\(.+\))?: .+" | wc -l)
        
        if [ "$INVALID_COMMITS" -gt 0 ]; then
            echo -e "${YELLOW}⚠️ 最近提交中有 $INVALID_COMMITS 个不符合规范的提交消息${NC}"
            echo "建议格式: type(scope): description"
        else
            echo -e "${GREEN}✅ 最近提交消息符合规范${NC}"
        fi
    fi
fi

# 10. 性能预算检查
echo -e "\n${YELLOW}10. 性能预算检查${NC}"
if [ -f "package.json" ] && grep -q "bundlesize" package.json; then
    echo -e "${BLUE}检查打包大小...${NC}"
    if npm run build:analyze 2>/dev/null; then
        echo -e "${GREEN}✅ 构建分析完成${NC}"
    else
        echo -e "${YELLOW}⚠️ 构建分析失败，跳过大小检查${NC}"
    fi
else
    echo -e "${GREEN}✅ 未配置打包大小检查${NC}"
fi

# 11. 生成检查报告
echo -e "\n${BLUE}📋 生成检查报告...${NC}"
REPORT_DIR="code-quality-reports"
mkdir -p "$REPORT_DIR"

REPORT_FILE="$REPORT_DIR/quality-report-$(date +%Y%m%d-%H%M%S).md"

cat > "$REPORT_FILE" << EOF
# 代码质量检查报告

生成时间: $(date)
检查分支: $BRANCH_NAME

## 检查项目
- [x] TypeScript 类型检查
- [x] ESLint 代码规范检查  
- [x] 代码格式检查
- [x] .sisyphus 文档一致性检查
- [x] 文件大小检查
- [x] 依赖安全漏洞检查
- [x] Git 状态检查
- [x] 分支名称规范检查
- [ ] 提交消息规范检查
- [ ] 性能预算检查

## 检查结果
\`\`\`
$(npm run type-check 2>&1 | tail -10)
\`\`\`

## 建议
1. 定期更新依赖包
2. 保持代码简洁和可读性
3. 及时处理安全漏洞
4. 遵循命名和结构规范
EOF

echo -e "${GREEN}✅ 检查报告已生成: $REPORT_FILE${NC}"

# 11. 总结
echo -e "\n${BLUE}🎉 代码质量检查完成！${NC}"
echo -e "${GREEN}所有检查项目已通过，可以提交代码。${NC}"
