// src/lib/contract-format.ts

import { formatDateCnInShanghai, formatDateInShanghai } from "@/lib/date";
import type {
  ContractDetail,
  ContractItemDetail,
  ContractPriceMode,
  ContractStatus,
} from "@/types/contract";

function formatNumber(value: number, digits: number) {
  return value.toLocaleString("zh-CN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  });
}

function toFiniteNumber(value: unknown) {
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

export function formatContractWeight(value?: number | null) {
  const num = toFiniteNumber(value);
  return num != null && num > 0 ? `${formatNumber(num, 3)} 吨` : "";
}

export function formatContractAmount(value?: number | null) {
  const num = toFiniteNumber(value);
  return num != null ? `${formatNumber(num, 2)} 元` : "";
}

export function formatContractPrice(value?: number | null) {
  const num = toFiniteNumber(value);
  return num != null ? formatNumber(num, 2) : "";
}

export function formatContractPriceText(value?: number | null) {
  const num = toFiniteNumber(value);
  return num != null ? formatNumber(num, 2) : "待定";
}

export function formatContractDate(value?: string | null) {
  if (!value) return "";
  return formatDateInShanghai(value);
}

export function formatContractDateCn(value?: string | null) {
  if (!value) return "";
  return formatDateCnInShanghai(value);
}

export function formatContractTaxRate(value?: number | null) {
  const num = toFiniteNumber(value);
  if (num == null) return "";
  return `${formatNumber(num * 100, 2).replace(/\.?0+$/, "")}%`;
}

export function formatContractAmountRaw(value?: number | null) {
  const num = toFiniteNumber(value);
  return num != null ? formatNumber(num, 2) : "";
}

export function toContractBlank(value?: string | number | null) {
  const text = String(value ?? "").trim();
  return text || "______";
}

export function toContractPending(value?: string | number | null) {
  const text = String(value ?? "").trim();
  return text || "待定";
}

export function formatChineseUppercaseAmount(value?: number | null) {
  const num = toFiniteNumber(value);
  if (num == null || num <= 0) return "人民币 ____________";

  const digits = ["零", "壹", "贰", "叁", "肆", "伍", "陆", "柒", "捌", "玖"];
  const radices = ["", "拾", "佰", "仟"];
  const bigRadices = ["", "万", "亿", "兆"];
  const decimals = ["角", "分"];

  const money = Math.round(num * 100);
  const integerNum = Math.floor(money / 100);
  const decimalNum = money % 100;

  let output = "人民币";

  if (integerNum === 0) {
    output += "零元";
  } else {
    const segments: string[] = [];
    let remaining = integerNum;
    let bigIndex = 0;

    while (remaining > 0) {
      const section = remaining % 10000;
      if (section !== 0) {
        let sectionText = "";
        let zeroCount = 0;
        for (let i = 0; i < 4; i += 1) {
          const digit = (section % Math.pow(10, i + 1)) / Math.pow(10, i);
          const current = Math.floor(digit) % 10;
          if (current === 0) {
            zeroCount += 1;
          } else {
            if (zeroCount > 0) sectionText = digits[0] + sectionText;
            zeroCount = 0;
            sectionText = digits[current] + radices[i] + sectionText;
          }
        }
        segments.unshift(sectionText + bigRadices[bigIndex]);
      }
      remaining = Math.floor(remaining / 10000);
      bigIndex += 1;
    }

    output +=
      segments
        .join("")
        .replace(/零+/g, "零")
        .replace(/零(万|亿|兆)/g, "$1")
        .replace(/零元/, "元") + "元";
  }

  if (decimalNum === 0) {
    output += "整";
  } else {
    const jiao = Math.floor(decimalNum / 10);
    const fen = decimalNum % 10;
    if (jiao > 0) output += `${digits[jiao]}${decimals[0]}`;
    if (fen > 0) output += `${digits[fen]}${decimals[1]}`;
  }

  return output;
}

export function getContractStatusLabel(status: ContractStatus) {
  return status === "CONFIRMED" ? "已确认" : "草稿";
}

export function getContractCloseTypeLabel(value?: string | null) {
  if (value === "NORMAL") return "正常完结";
  if (value === "TOLERANCE") return "尾差完结";
  if (value === "MANUAL_SHORT_CLOSE") return "手动短结";
  return "未完结";
}

export function getContractPriceModeLabel(mode: ContractPriceMode | null) {
  if (mode === "EXCLUDED") return "不含税";
  if (mode === "INCLUDED") return "含税";
  return "";
}

export function getDefaultContractTerms() {
  return [
    "1. 本合同价格口径以合同确认锁定结果为准。",
    "2. 交货数量、规格、重量以双方最终确认结果为准。",
    "3. 结算单价格以本合同为依据，不得在结算单中直接修改。",
    "4. 未尽事宜，由双方协商解决。",
  ].join("\n");
}

export function buildContractSpecDisplay(input: {
  spec?: string | null;
  thickness?: string | null;
  specDisplay?: string | null;
}) {
  const explicit = String(input.specDisplay || "").trim();
  if (explicit) return explicit;
  const spec = String(input.spec || "").trim();
  const thickness = String(input.thickness || "").trim();
  if (!spec) return "";
  if (!thickness) return spec;
  if (spec.includes(thickness)) return spec;
  return `${spec}*${thickness}`;
}

export function buildContractItemLine(item: ContractItemDetail) {
  const pieces: string[] = [];
  if (item.quantityPiece != null && item.quantityPiece > 0) {
    pieces.push(`${item.quantityPiece} 支`);
  } else if (item.quantityText) {
    pieces.push(item.quantityText);
  }
  if (item.weight != null) pieces.push(`重量 ${formatContractWeight(item.weight)}`);
  if (item.contractPrice != null) pieces.push(`合同价 ${formatContractPrice(item.contractPrice)}`);
  if (item.amount != null) pieces.push(`金额 ${formatContractAmount(item.amount)}`);
  return pieces.join("，");
}

export function buildContractCopyText(order: ContractDetail) {
  const lines = [
    "天津市钢信通合同单",
    `合同编号：${order.contractNo}`,
    `签订日期：${formatContractDate(order.signDate)}`,
    `签订地点：${order.signPlace || ""}`,
    "",
    "合同信息",
    "--------------------------------",
    `供方：${order.sellerName || ""}`,
    `需方：${order.buyerName || order.customerName || ""}`,
    `联系人：${order.contactPerson || ""}`,
    `联系电话：${order.contactPhone || order.customerPhone || ""}`,
    `价格口径：${getContractPriceModeLabel(order.priceMode)}`,
    `税率：${order.taxRate ?? ""}`,
    `付款方式：${order.paymentMode || ""}`,
    `是否锁价：${order.isPriceLocked ? "是" : "否"}`,
    order.remark ? `备注：${order.remark}` : "",
    "",
    "商品明细",
    "--------------------------------",
  ];

  order.items.forEach((item, index) => {
    lines.push(`${index + 1}. ${item.productName} ${buildContractSpecDisplay(item)}`.trim());
    lines.push(`   ${buildContractItemLine(item)}`);
    lines.push("");
  });

  lines.push("--------------------------------");
  lines.push(`合计重量：${formatContractWeight(order.totalWeight)}`);
  lines.push(`合计金额：${formatContractAmount(order.totalAmount)}`);
  lines.push("");
  lines.push("合同条款");
  lines.push("--------------------------------");
  lines.push(getDefaultContractTerms());
  if (order.termsExtra) {
    lines.push("");
    lines.push("附加条款：");
    lines.push(order.termsExtra);
  }
  lines.push("");
  lines.push("签章区");
  lines.push("--------------------------------");
  lines.push(`供方：${order.sellerName || "天津市钢信通"}`);
  lines.push(`需方：${order.buyerName || order.customerName || ""}`);
  lines.push(`日期：${formatContractDate(order.signDate)}`);
  return lines.filter(Boolean).join("\n");
}
