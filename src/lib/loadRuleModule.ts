// src/lib/loadRuleModule.ts

/**
 * ⭐ 同步加载规则模块（不再用动态 import）
 *
 * 全站统一规则模块入口：
 *   热轧带钢：stripHotRules
 *   镀锌带钢：galvanizedStripRules
 *   管材类：pipeRules
 *   型钢类：steelRules
 */

import stripHotRules from "@/lib/pricing/rules/stripHotRules";
import galvanizedStripRules from "@/lib/pricing/rules/galvanizedStripRules";

import pipeRules from "@/lib/pricing/rules/pipeRules";
import steelRules from "@/lib/pricing/rules/steelRules";

import coilGalvanizedRules from "@/lib/pricing/rules/coil_galvanizedRules";
import coilColorRules from "@/lib/pricing/rules/coil_colorRules";

import cSteelRules from "@/lib/pricing/rules/cSteelRules";
import zSteelRules from "@/lib/pricing/rules/zSteelRules";

/**
 * 所有规则模块映射（同步）
 */
const RULE_MODULES: Record<string, unknown> = {
  // 带钢
  strip_hot: stripHotRules,
  strip_galvanized: galvanizedStripRules,

  // 卷板
  coil_galvanized: coilGalvanizedRules,
  coil_color: coilColorRules,

  // C 型钢 / Z 型钢
  c_steel: cSteelRules,
  z_steel: zSteelRules,

  // 管材
  pipe_black: pipeRules,
  pipe_gi: pipeRules,
  strip_galvanized_round_pipe: pipeRules,
  zam_round_pipe: pipeRules,
  square_rect_pipe: pipeRules,
  galvanized_square_rect_pipe: pipeRules,
  strip_galvanized_square_rect_pipe: pipeRules,
  zam_square_rect_pipe: pipeRules,

  // 型钢
  angle_steel: steelRules,
  channel_steel: steelRules,
  hbeam: steelRules,
};

/**
 * ⭐ 返回对应规则处理函数（同步）
 */
export function loadRuleModule(productType: string) {
  return RULE_MODULES[productType] ?? null;
}
