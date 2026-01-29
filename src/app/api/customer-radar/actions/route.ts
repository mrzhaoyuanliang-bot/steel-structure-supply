// src/app/api/customer-radar/actions/route.ts
import { NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";
import OpenAI from "openai";

const prisma = new PrismaClient();

/** 计算意向得分 & 等级（要和 list 接口逻辑保持一致，可以后面再抽成公共函数） */
function calcScoreAndLevel(params: {
  viewCount: number;
  favCount: number;
  callCount: number;
  wechatCount: number;
  productCount: number;
  visitDays: number;
  totalDurationSec: number;
}) {
  const { viewCount, favCount, callCount, wechatCount, productCount, visitDays, totalDurationSec } =
    params;

  // 把总停留时间转换成「分钟」，避免数值太大
  const totalMinutes = totalDurationSec / 60;

  // 一个简单可调的评分公式（和 list 里保持一致的风格）
  let score = 0;
  score += Math.min(viewCount, 200) * 0.5; // 浏览最多算 200 次
  score += favCount * 5;
  score += (callCount + wechatCount) * 25;
  score += productCount * 3;
  score += Math.min(visitDays, 10) * 4;
  score += Math.min(totalMinutes, 300) * 0.3; // 最多 300 分钟计入

  // 范围压一压
  if (score > 100) score = Math.round(score);
  else score = Math.round(score);

  let level: "高" | "中" | "低" = "低";
  if (score >= 80) level = "高";
  else if (score >= 40) level = "中";

  return { score, level };
}

/** 从行为数据里，按规则生成推荐动作 */
function buildRuleActions(params: {
  viewCount: number;
  favCount: number;
  callCount: number;
  wechatCount: number;
  productCount: number;
  visitDays: number;
  lastVisit: Date | null;
  level: "高" | "中" | "低";
}) {
  const { viewCount, favCount, callCount, wechatCount, productCount, visitDays, lastVisit, level } =
    params;

  type ActionType = "call" | "wechat" | "quote" | "keep_warm" | "wake_up" | "observe";

  interface Action {
    type: ActionType;
    title: string;
    reason: string;
    priority: 1 | 2 | 3; // 1 = 最高优先级
  }

  const actions: Action[] = [];
  const consultCount = callCount + wechatCount;

  const now = new Date();
  const lastVisitGapDays = lastVisit
    ? Math.floor((+now - +lastVisit) / (1000 * 60 * 60 * 24))
    : null;

  // 1️⃣ 直接咨询 & 收藏多 → 首选电话/微信强跟进
  if (consultCount > 0 || favCount > 0) {
    actions.push({
      type: "call",
      title: "优先电话沟通，确认需求与成交时间",
      reason: "该客户已产生收藏/咨询行为，说明有明确采购意向，适合由业务员电话直接推进。",
      priority: 1,
    });

    actions.push({
      type: "wechat",
      title: "补充企业微信，加好友建立长期联系",
      reason: "有过咨询或收藏，建议通过企业微信建立更稳定的沟通渠道，方便后续报价与发图纸。",
      priority: 1,
    });
  }

  // 2️⃣ 浏览很多但没咨询 → 主动报一次价 / 发产品资料
  if (viewCount >= 20 && consultCount === 0) {
    actions.push({
      type: "quote",
      title: "根据浏览产品主动发一版报价单",
      reason: "浏览次数较多但一直没有咨询，说明客户在犹豫或对价格不确定，可以主动给一版参考报价。",
      priority: level === "高" ? 1 : 2,
    });
  }

  // 3️⃣ 产品数多 & 访问天数多 → 重点维护型客户
  if (productCount >= 3 && visitDays >= 3) {
    actions.push({
      type: "keep_warm",
      title: "加入重点跟进名单，定期推送价格与现货",
      reason: "该客户浏览了多个产品并多天访问，说明对你公司整体产品有兴趣，应列入重点维护客户。",
      priority: 2,
    });
  }

  // 4️⃣ 最近几天没再来 → 可做一次“流失挽回”
  if (lastVisitGapDays !== null && lastVisitGapDays >= 7 && level !== "低") {
    actions.push({
      type: "wake_up",
      title: "客户 7 天未访问，发送一次问候 + 价格更新",
      reason:
        "该客户之前有较多行为记录，但最近一段时间没有再访问，可用“价格更新 / 仓库有现货”等理由进行一次唤醒。",
      priority: 2,
    });
  }

  // 5️⃣ 行为整体较少 → 先观察
  if (actions.length === 0) {
    actions.push({
      type: "observe",
      title: "暂不主动打扰，继续观察行为",
      reason: "目前客户行为较少或意向指数偏低，建议先通过网站和内容继续触达，不急于电话打扰。",
      priority: 3,
    });
  }

  // 按优先级排序
  actions.sort((a, b) => a.priority - b.priority);

  return actions;
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const ip = (body.ip as string | undefined)?.trim();
    const days = Number(body.days || 7);

    if (!ip) {
      return NextResponse.json({ ok: false, error: "缺少客户 IP" }, { status: 400 });
    }

    const usedDays = Number.isFinite(days) ? days : 7;

    // ===== 1) 取行为数据 =====
    let dateFilter: unknown = {};
    if (usedDays > 0) {
      const from = new Date();
      from.setHours(0, 0, 0, 0);
      from.setDate(from.getDate() - usedDays);
      dateFilter = { gte: from };
    }

    const logs = await prisma.user_behavior.findMany({
      where: {
        ip,
        ...(usedDays > 0 ? { createdAt: dateFilter } : {}),
      },
      orderBy: { createdAt: "asc" }, // 为了算 firstVisit
    });

    if (!logs || logs.length === 0) {
      return NextResponse.json({
        ok: false,
        error: "该 IP 暂无行为记录",
      });
    }

    // ===== 2) 聚合基本统计 =====
    const viewCount = logs.filter((l) => l.behavior === "view_time").length;
    const favCount = logs.filter((l) => l.behavior === "favorite").length;
    const callCount = logs.filter((l) => l.behavior === "call").length;
    const wechatCount = logs.filter((l) => l.behavior === "wechat").length;

    const totalDurationSec = logs.reduce((sum, l) => sum + (l.duration || 0), 0);

    // 不同产品数
    const productIds = new Set(
      logs.map((l) => (l.productId ? String(l.productId) : null)).filter(Boolean) as string[]
    );
    const productCount = productIds.size;

    // 访问天数
    const daySet = new Set(logs.map((l) => l.createdAt.toISOString().split("T")[0]));
    const visitDays = daySet.size;

    const firstVisit = logs[0]?.createdAt || (null as any);
    const lastVisit = logs[logs.length - 1]?.createdAt || (null as any);

    const { score, level } = calcScoreAndLevel({
      viewCount,
      favCount,
      callCount,
      wechatCount,
      productCount,
      visitDays,
      totalDurationSec,
    });

    const ruleActions = buildRuleActions({
      viewCount,
      favCount,
      callCount,
      wechatCount,
      productCount,
      visitDays,
      lastVisit,
      level,
    });

    // ===== 3) 可选：调用通义千问生成一段「销售动作说明」 =====
    let aiComment = "";
    try {
      const apiKey = process.env.QWEN_API_KEY;
      const baseURL = process.env.QWEN_BASE_URL;

      if (apiKey && baseURL) {
        const client = new OpenAI({
          apiKey,
          baseURL,
        });

        const actionsText = ruleActions
          .map((a, idx) => `${idx + 1}.【${a.title}】原因：${a.reason}（优先级：${a.priority}）`)
          .join("\n");

        const prompt =
          `你是钢材行业的销售经理，请根据以下客户行为数据，帮老板用简短的口吻总结「该客户目前的状态」并给出「下一步具体销售动作」建议。\n\n` +
          `客户意向等级：${level}（分数：${score}）\n` +
          `最近 ${usedDays > 0 ? usedDays + " 天" : "全部时间"} 行为数据：\n` +
          `- 浏览次数：${viewCount}\n` +
          `- 收藏次数：${favCount}\n` +
          `- 电话咨询次数：${callCount}\n` +
          `- 微信咨询次数：${wechatCount}\n` +
          `- 访问天数：${visitDays}\n` +
          `- 涉及产品数：${productCount}\n` +
          `- 总停留时长（秒）：${Math.round(totalDurationSec)}\n\n` +
          `系统根据规则已经给出如下建议动作：\n${actionsText}\n\n` +
          `请你在此基础上：\n` +
          `1）先用 2~3 句话判断这个客户大概什么水平（比如：工程客户 / 批发客户 / 单次采购、是否有时间紧迫感等，按行为合理猜测即可）；\n` +
          `2）再用列表形式写出 2~4 个「具体要做的动作」，每个动作尽量短（比如“今天下午先电话确认用量和工期”、“微信发一份报价单模板给他”等），方便老板直接照着执行。\n` +
          `3）不要输出任何和AI、模型相关的话，只站在钢材老板的视角说话。`;

        const completion = await client.chat.completions.create({
          model: process.env.QWEN_MODEL || "qwen-plus",
          messages: [
            {
              role: "system",
              content: "你是一个懂钢材行业的销售主管，专门帮老板判断客户优先级和给出销售动作建议。",
            },
            { role: "user", content: prompt },
          ],
          temperature: 0.6,
        });

        aiComment = (completion.choices[0]?.message as any)?.content?.toString().trim() || "";
      }
    } catch (err) {
      console.error("生成 AI 销售动作说明失败：", err);
      // 不影响接口整体返回
      aiComment = "";
    }

    // ===== 4) 返回结果 =====
    return NextResponse.json({
      ok: true,
      data: {
        ip,
        days: usedDays,
        summary: {
          viewCount,
          favCount,
          callCount,
          wechatCount,
          totalDuration: totalDurationSec,
          visitDays,
          productCount,
          firstVisit,
          lastVisit,
          score,
          level,
        },
        actions: ruleActions,
        aiComment, // 前端可以直接展示在「智能销售动作」区域
      },
    });
  } catch (error) {
    console.error("客户销售动作建议接口错误：", error);
    return NextResponse.json({ ok: false, error: "服务器错误" }, { status: 500 });
  }
}
