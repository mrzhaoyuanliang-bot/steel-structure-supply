📐 SPEC_CONVENTION.md

钢材统一规格（Spec）规范 · GangXinTong

适用范围：
• 矩阵生成（matrix / snapshot）
• 公共查询 API（/api/public/matrix）
• 报价、收藏、规则引擎
• 前端价格查询页、详情页

目标：
• 彻底解决 C 型钢展示成“355”等错误
• 明确【展示规格】与【工程计算参数】的边界
• 为系统长期演进提供稳定规范

⸻

一、核心原则（必须遵守）

1️⃣ spec 是展示规格，不是计算参数
• spec 只用于展示 / 收藏 / 唯一标识
• spec 禁止参与任何计算逻辑

2️⃣ 工程参数永不冒充 spec

以下字段 严禁作为 spec 使用：
• width
• stripWidth
• diameter
• height
• 任何“展开宽 / 实宽 / 计算宽度”

⸻

二、统一字段定义（后端 → 前端）

interface UnifiedSpecRow {
spec: string; // ✅ 唯一展示规格（人类可读）
thickness: string; // ✅ 厚度（mm）
material: string; // ✅ 材质

// ↓ 仅用于计算，不允许展示为规格
width?: number | null;
stripWidth?: number | null;
weight?: number | null;
}

⸻

三、各产品类型的 spec 唯一合法来源

1️⃣ 带钢 / 卷板（strip / coil）

字段 规则
spec 宽度（mm）
thickness 厚度
width 可选，等于 spec

{
"spec": "355",
"thickness": "2.5",
"material": "Q195"
}

✅ 带钢 允许 spec = 宽度

⸻

2️⃣ 管材（圆管 / 方管 / 矩形管）

类型 spec 示例
圆管 Φ89
方管 50*50
矩形管 80*40

{
"spec": "80\*40",
"thickness": "2.5",
"material": "Q235"
}

❌ spec 不拼厚度
❌ spec 不等于直径数值

⸻

3️⃣ 型钢（重点）

✅ C / Z / U 型钢

字段 规则
spec 型号尺寸（如 80*40*20）
thickness 厚度
stripWidth 展开宽（仅计算用）

{
"spec": "80*40*20",
"thickness": "2.5",
"material": "Q195",
"stripWidth": 355
}

❌ 禁止：

"spec": "355"

⸻

✅ 角钢 / 槽钢 / 工字钢 / H 型钢

类型 spec 示例
角钢 50*50
槽钢 100
工字钢 I200
H 型钢 200*200

⸻

四、矩阵生成（generateSpecs）强制规范

✅ 正确示例（C / Z 型钢）

{
spec: r.size, // 80*40*20
thickness: r.thickness, // 2.5
material: "Q235",

stripWidth: r.stripWidth, // 355（仅计算）
weight: calcWeight(...)
}

❌ 严禁行为

spec = r.stripWidth;
spec = r.width;
spec = r.weight;

⸻

五、API 层统一兜底规则

在 /api/public/matrix、/api/admin/spec-json 等出口处：

function normalizeSpec(row: any) {
switch (row.code) {
case "c_steel":
case "z_steel":
case "u_steel":
return row.spec || row.model || row.specification;

    case "strip":
    case "coil":
      return row.spec || row.width;

    default:
      return row.spec;

}
}

禁止在 normalizeSpec 中使用 stripWidth / width 兜底

⸻

六、前端使用规范（只读 spec）

前端 只能使用：

row.spec
row.thickness
row.material

前端 永远不允许：

row.width
row.stripWidth

⸻

七、收藏 / 唯一 Key 规范（全系统一致）

收藏 key 以完整报价行 key 为准，必须包含仓库维度：

key = `${productType}|${spec}|${thickness}|${material}|${warehouse}`

示例

c_steel|80*40*20|2.5|Q195|日鑫

❌ 错误示例：

c_steel|355|2.5|Q195

说明：
• 同规格、同厚度、同材质、不同仓库是不同报价行，可以分别收藏
• 价格不进入 key，收藏页按 key 回查最新价格

⸻

八、强制约束（建议执行）
• 所有 matrix / snapshot 输出必须包含 spec
• 如果 spec 为空 → 直接 reject
• 禁止通过 width / stripWidth 推断 spec

⸻

九、版本信息
• 文档版本：v1.0
• 生效范围：全项目
• 修改必须同步更新本文档
