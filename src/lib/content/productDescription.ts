// src/lib/content/productDescription.ts

export type DescInput = {
  id: number;
  name: string;
  spec?: string | null;
  material?: string | null;
  standard?: string | null;
  origin?: string | null;
  features?: string | null;

  // 可选：未来从 ProductClientView 传入 productType（如 strip_hot / strip_galvanized）
  productType?: string | null;
};

// -----------------------------
// 稳定 hash（SSR/CSR 一致）
// -----------------------------
function hashToInt(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

function clean(v?: string | null) {
  const s = (v || "").trim();
  return s.length ? s : null;
}

function safeSpec(spec?: string | null) {
  return clean(spec) || "多规格";
}
function safeMaterial(material?: string | null) {
  return clean(material) || "Q235/Q355";
}
function safeStandard(standard?: string | null) {
  return clean(standard) || "GB/T 国标";
}
function safeOrigin(origin?: string | null) {
  return clean(origin) || "天津";
}

// -----------------------------
// 从句库里“尽量不重复”挑 N 条
// -----------------------------
function pickNUnique(arr: string[], seed: number, n: number) {
  if (!Array.isArray(arr) || arr.length === 0) return [];
  const out: string[] = [];
  const used = new Set<number>();

  // 最多尝试 arr.length * 2 次，足够避开重复
  for (let k = 0; k < arr.length * 2 && out.length < Math.min(n, arr.length); k++) {
    const idx = (seed + k) % arr.length;
    if (used.has(idx)) continue;
    used.add(idx);
    out.push(arr[idx]);
  }

  // 如果 arr 太短导致取不够，就不硬凑（避免重复）
  return out;
}

// -----------------------------
// 轻量“品类识别”
// -----------------------------
type Kind =
  | "strip"
  | "pipe"
  | "square_tube"
  | "flat_bar"
  | "round_bar"
  | "angle"
  | "channel"
  | "i_beam"
  | "h_beam"
  | "coil_color"
  | "general";

function detectKind(input: DescInput): Kind {
  const n = (input.name || "").toLowerCase();
  const pt = (input.productType || "").toLowerCase();

  if (pt.includes("strip")) return "strip";
  if (pt.includes("pipe")) return "pipe";
  if (pt.includes("square") || pt.includes("rect")) return "square_tube";
  if (
    pt.includes("flat_bar") ||
    pt.includes("flat-bar") ||
    pt.includes("flat_hot_steel") ||
    pt.includes("flat_gi_steel")
  )
    return "flat_bar";
  if (pt.includes("round_steel") || pt.includes("round_gi_steel") || pt.includes("round-bar"))
    return "round_bar";
  if (pt.includes("angle")) return "angle";
  if (pt.includes("channel") || pt.includes("u_")) return "channel";
  if (pt.includes("i_beam") || pt.includes("i-beam")) return "i_beam";
  if (pt.includes("h_") || pt.includes("hbeam") || pt.includes("h-beam")) return "h_beam";
  if (pt.includes("coil_color") || pt.includes("color")) return "coil_color";

  if (n.includes("带钢")) return "strip";
  if (n.includes("圆管") || n.includes("镀锌管") || n.includes("焊管") || n.includes("无缝管"))
    return "pipe";
  if (n.includes("方管") || n.includes("方矩") || n.includes("矩管")) return "square_tube";
  if (n.includes("扁钢")) return "flat_bar";
  if (n.includes("圆钢")) return "round_bar";
  if (n.includes("角钢")) return "angle";
  if (n.includes("槽钢")) return "channel";
  if (n.includes("工字钢") || n.includes("i型钢") || n.includes("i 字钢")) return "i_beam";
  if (n.includes("h型钢") || n.includes("h 型钢") || n.includes("h钢")) return "h_beam";
  if (n.includes("彩涂") || n.includes("彩钢") || n.includes("彩涂卷")) return "coil_color";

  return "general";
}

// -----------------------------
// 句库
// -----------------------------
function scenarioBank(kind: Kind) {
  const commonUse = [
    "适用于：钢结构、设备制造、工程配套、机械加工等场景。",
    "适用于：加工配套、工程用钢、标准件供应与项目备料。",
    "适用于：本地工程配货、工厂加工用料、批量持续供货。",
  ];

  const commonProcess = [
    "加工支持：可按需求分条/开平/定尺，按单组织排产与调货。",
    "配货方式：支持按规格组合配货，减少现场二次分拣成本。",
    "交付方式：支持仓库装车、同城配送或整车直发（以实际为准）。",
  ];

  const stripUse = [
    "用途建议：可用于焊管/方矩管原料、综剪开平、冲压件、钢结构辅材等。",
    "用途建议：适合做冷弯成型、压型加工、纵剪分条、工程配套用料。",
    "用途建议：适用于制管、开平加工、零切备料、项目持续供货。",
  ];
  const stripProcess = [
    "加工能力：支持开平、分条、按宽度定制；常用厚度/宽度可快速匹配。",
    "加工能力：支持纵剪分条、开平校平、按需求打包与标识。",
    "加工能力：可按项目清单配货，厚度/宽度组合报价更灵活。",
  ];

  const pipeUse = [
    "用途建议：适用于脚手架、护栏、消防/给排水配套、结构支撑与工程管网。",
    "用途建议：适用于市政工程、钢结构配套、车间搭建、设备支架与维护工程。",
    "用途建议：适用于工程配套、加工切割、焊接制作与现场安装。",
  ];
  const pipeProcess = [
    "加工支持：可切割/打孔/套丝（如适用），按项目清单组织配货。",
    "交付支持：常用规格可快速调货，支持整车/零担发运。",
    "验收要点：按外径/壁厚/长度抽检，按国标或合同约定执行。",
  ];

  const squareUse = [
    "用途建议：适用于钢结构、门窗护栏、厂房檩条/支架、设备框架等。",
    "用途建议：适用于工程支撑、围挡骨架、桁架结构、二次焊接制作。",
    "用途建议：适用于制造加工、工程搭建、货架/平台骨架与结构件。",
  ];
  const squareProcess = [
    "加工支持：可定尺切割、成捆打包、按项目规格组合配货。",
    "交付支持：本地仓库资源优先，常规规格可快速出库。",
    "选型提示：按承载与跨度选择壁厚，必要时可提供推荐规格思路。",
  ];

  const angleUse = [
    "用途建议：适用于钢结构连接件、支撑角码、机架、货架与工程加固。",
    "用途建议：适用于设备支架、楼梯平台、围挡骨架与工装制作。",
    "用途建议：适用于工程配套、加工焊接、结构加强与维护改造。",
  ];

  const flatBarUse = [
    "用途建议：适用于钢结构连接件、预埋件、支撑条、设备底座与加工备料。",
    "用途建议：适用于五金加工、构件加固、机械配件与工程配套。",
    "用途建议：适用于焊接制作、切割下料、平台骨架与项目批量供货。",
  ];
  const flatBarProcess = [
    "交付支持：可按定尺切割、成捆发运，常见规格支持快速报价。",
    "验收要点：重点确认宽度、厚度、长度与过磅/理论计重口径。",
    "选型提示：同宽厚组合适合做下料与焊接件，报价前建议确认材质与长度要求。",
  ];

  const roundBarUse = [
    "用途建议：适用于机械加工、地脚螺栓、锚固件、拉杆与构件连接件备料。",
    "用途建议：适用于钢结构配件、五金加工、设备轴类与工程辅材供应。",
    "用途建议：适用于切断下料、二次车削加工与项目批量配货。",
  ];
  const roundBarProcess = [
    "交付支持：常见直径支持定尺下料与整捆发运，报价口径以吨价为主。",
    "验收要点：重点确认直径、公差、长度与材质牌号要求。",
    "选型提示：圆钢理论重量按直径计算米重，适合按米数与吨数双口径换算。",
  ];
  const angleProcess = [
    "交付支持：可按定尺切割/打孔（如适用），按图纸清单配货更省心。",
    "验收要点：边宽/厚度/直线度抽检，执行标准按合同与行业惯例。",
    "选型提示：同型号不同理论重量差异较大，报价以理论/过磅方式确认。",
  ];

  const channelUse = [
    "用途建议：适用于檩条、支撑梁、设备底座、钢结构框架与工程配套。",
    "用途建议：适用于厂房结构、平台托梁、设备机架与项目备料。",
    "用途建议：适用于工程加固、结构件制作、设备安装与维护改造。",
  ];
  const channelProcess = [
    "交付支持：支持定尺，配套角钢/板材等组合出库，减少二次采购。",
    "验收要点：高度/腿宽/厚度抽检，按国标或合同约定执行。",
    "选型提示：同“号”可能对应不同重量（轻型/普通型），下单前请确认。",
  ];

  const hUse = [
    "用途建议：适用于厂房/桥梁钢结构、承重梁柱、平台托梁与大型工程配套。",
    "用途建议：适用于结构承重、设备基础、框架主梁与项目备料。",
    "用途建议：适用于工程主材配套，可按项目清单组织批量供货。",
  ];
  const hProcess = [
    "交付支持：可按定尺切割、整车直发；大吨位项目可协助排产与锁价。",
    "验收要点：截面尺寸/长度/直线度抽检，重量方式按合同约定。",
    "选型提示：常见型号可快速报价，特殊规格需按库存与排产确认。",
  ];

  const iUse = [
    "用途建议：适用于钢结构次梁、平台骨架、支撑构件与工程配套备料。",
    "用途建议：适用于厂房结构、设备底座、框架加固与项目批量供货。",
    "用途建议：适用于承载构件、钢结构加工与现场安装配套。",
  ];
  const iProcess = [
    "交付支持：常见型号可快速报价，支持定尺切割与整车发运。",
    "验收要点：型号、长度、支重口径需在下单前确认清楚。",
    "选型提示：轻型/普通工字钢口径不同，报价前建议确认执行标准与理论重量。",
  ];

  const colorUse = [
    "用途建议：适用于建筑围护、压型瓦、彩钢板加工、厂房屋面/墙面与配套。",
    "用途建议：适用于板材加工、彩钢瓦/夹芯板、工程围挡与配套用料。",
    "用途建议：适用于轻钢结构围护系统，颜色/涂层/锌层可按需求匹配。",
  ];
  const colorProcess = [
    "选型提示：可按颜色、涂层、厚度、锌层要求组合报价，适配不同项目预算。",
    "交付支持：可按卷/平板形式供货（如适用），并支持加工配套对接。",
    "质量提示：涂层耐候与锌层要求会影响价格，下单前建议确认关键指标。",
  ];

  switch (kind) {
    case "strip":
      return { use: stripUse, process: stripProcess, commonUse, commonProcess };
    case "pipe":
      return { use: pipeUse, process: pipeProcess, commonUse, commonProcess };
    case "square_tube":
      return { use: squareUse, process: squareProcess, commonUse, commonProcess };
    case "flat_bar":
      return { use: flatBarUse, process: flatBarProcess, commonUse, commonProcess };
    case "round_bar":
      return { use: roundBarUse, process: roundBarProcess, commonUse, commonProcess };
    case "angle":
      return { use: angleUse, process: angleProcess, commonUse, commonProcess };
    case "channel":
      return { use: channelUse, process: channelProcess, commonUse, commonProcess };
    case "i_beam":
      return { use: iUse, process: iProcess, commonUse, commonProcess };
    case "h_beam":
      return { use: hUse, process: hProcess, commonUse, commonProcess };
    case "coil_color":
      return { use: colorUse, process: colorProcess, commonUse, commonProcess };
    default:
      return { use: commonUse, process: commonProcess, commonUse, commonProcess };
  }
}

// -----------------------------
// 主函数：稳定、丰富、同产品恒定
// -----------------------------
export function buildProductDescription(input: DescInput) {
  const name = input.name || "钢材产品";
  const spec = safeSpec(input.spec);
  const material = safeMaterial(input.material);
  const standard = safeStandard(input.standard);
  const origin = safeOrigin(input.origin);

  const kind = detectKind(input);

  const seed = hashToInt(
    [
      input.id,
      name,
      input.productType || "",
      spec,
      material,
      standard,
      origin,
      input.features || "",
    ].join("|")
  );

  const { use, process, commonProcess } = scenarioBank(kind);

  const openers = [
    `【${name}】${spec}，现货资源优先匹配，支持按需配货与加工，报价随行情实时更新。`,
    `【${name}】规格：${spec}（材质参考：${material}），厂家/仓库资源直连，支持对公与开票。`,
    `【${name}】${spec}，适合工程备料与加工用钢；可按清单组合配货，出库更高效。`,
    `【${name}】${spec}，本地现货优先，支持锁价、配货、发运（以实际库存与排产为准）。`,
  ];
  const opener = openers[seed % openers.length];

  const serviceLines = [
    "服务支持：可按项目清单配货，减少重复沟通；常用规格可快速出库。",
    "服务支持：支持对公转账/开票（如需专票请提前说明），可提供发货与装车协助。",
    "服务支持：支持同城配送或整车直发；大单可协助锁价与排期。",
  ];

  const qualityLines = [
    "质量支持：可提供质保书/材质证明（如有），支持第三方取样检测（按约定执行）。",
    "质量支持：到货可按外观/尺寸/重量抽检；争议以合同条款与行业惯例为准。",
    "质量支持：支持按关键指标确认（材质、标准、规格、重量方式），确保交付一致性。",
  ];

  const notes = [
    "提示：钢材价格波动频繁，页面价格为参考，最终以当日锁价与合同为准。",
    "说明：受行情与库存影响，报价以实时匹配结果为准；项目单可联系业务经理拿专属方案。",
    "提醒：同规格在不同厂家/仓库存在差异（负差、重量方式、交付周期等），下单前请确认关键点。",
  ];

  // ✅ 关键修复：核心参数固定输出，不再随机 pick，彻底杜绝“三条一样”
  const coreParams = [
    `- 执行标准：${standard}`,
    `- 材质参考：${material}`,
    `- 产地/仓库：${origin}`,
    `- 规格参考：${spec}`,
  ];

  const useLines = pickNUnique(use, seed + 23, 2);
  const processLines = pickNUnique(process, seed + 31, 2);

  const featureBlock = clean(input.features)
    ? [
        "**产品特点**",
        `- ${clean(input.features)}`,
        "- 若需更精确匹配（厚度/宽度/锌层/公差/长度等），建议按项目清单询价。",
      ]
    : [
        "**产品特点**",
        `- ${pickNUnique(commonProcess, seed + 13, 1)[0] || "加工支持：可按需求组织配货与发运。"}`,
      ];

  const blocks: string[] = [
    opener,
    "",
    "**核心参数**",
    ...coreParams,
    "",
    "**规格与用途**",
    ...useLines.map((t) => `- ${t}`),
    "",
    "**加工与交付**",
    ...processLines.map((t) => `- ${t}`),
    "",
    ...featureBlock,
    "",
    "**质量与验收**",
    `- ${pickNUnique(qualityLines, seed + 41, 1)[0] || qualityLines[0]}`,
    `- ${pickNUnique(qualityLines, seed + 47, 1)[0] || qualityLines[1]}`,
    "",
    "**报价说明**",
    `- ${pickNUnique(serviceLines, seed + 53, 1)[0] || serviceLines[0]}`,
    `- ${pickNUnique(notes, seed + 59, 1)[0] || notes[0]}`,
  ];

  return blocks.join("\n");
}

export function buildProductDescriptionPrompt(input: DescInput) {
  const name = input.name || "钢材产品";
  const spec = safeSpec(input.spec);
  const material = safeMaterial(input.material);
  const standard = safeStandard(input.standard);
  const origin = safeOrigin(input.origin);
  const features = clean(input.features);
  const productType = clean(input.productType) || "未知品类";

  return [
    "你是钢材行业内容编辑，请为产品生成对外展示的详情描述。",
    "要求：",
    "1) 150-300字，中文自然，不要列表符号；",
    "2) 不要出现“AI/模型/机器人”字样；",
    "3) 内容要包含规格、材质、标准、产地、用途/应用场景、供货/交付优势；",
    "4) 用于SEO，请保证信息丰富但不堆砌，尽量避免与其他产品重复；",
    "5) 不要出现价格与承诺性条款。",
    "",
    "产品信息：",
    `- 品名：${name}`,
    `- 品类：${productType}`,
    `- 规格：${spec}`,
    `- 材质：${material}`,
    `- 标准：${standard}`,
    `- 产地/仓库：${origin}`,
    features ? `- 特点：${features}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}
