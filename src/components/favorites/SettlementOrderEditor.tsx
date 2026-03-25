// src/components/favorites/SettlementOrderEditor.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import {
  buildSettlementItemText,
  formatSettlementAmount,
  formatSettlementWeight,
  getSettlementStatusLabel,
} from "@/lib/settlement-order-format";
import type {
  SettlementOrderDetail,
  SettlementOrderStatus,
} from "@/types/settlement-order";

type SettlementOrderEditorProps = {
  order: SettlementOrderDetail;
  onSaved: (order: SettlementOrderDetail) => void;
};

export default function SettlementOrderEditor({ order, onSaved }: SettlementOrderEditorProps) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<SettlementOrderStatus>(order.status);
  const [remark, setRemark] = useState(order.remark || "");

  useEffect(() => {
    setStatus(order.status);
    setRemark(order.remark || "");
  }, [order]);

  const previewTotals = useMemo(() => {
    const totalWeight = order.items.reduce((sum, item) => sum + (item.weight || 0), 0);
    const totalAmount = order.items.reduce((sum, item) => sum + (item.amount || 0), 0);
    return {
      totalWeight: totalWeight > 0 ? Math.round(totalWeight * 1000) / 1000 : null,
      totalAmount: totalAmount > 0 ? Math.round(totalAmount * 100) / 100 : null,
    };
  }, [order.items]);

  const handleSave = async () => {
    if (!editing || saving) return;

    try {
      setSaving(true);
      const res = await fetch(`/api/settlement-orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          remark: remark.trim() || null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false || !json?.order) {
        throw new Error(json?.msg || "保存失败");
      }

      toast.success("结算单已更新");
      setEditing(false);
      onSaved(json.order as SettlementOrderDetail);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-3xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div className="text-base font-bold text-gray-900">编辑结算单</div>
        {!editing ? (
          <Button
            onClick={() => setEditing(true)}
            className="h-9 rounded-full bg-gray-900 px-4 text-sm font-semibold text-white hover:bg-black"
          >
            编辑
          </Button>
        ) : (
          <div className="flex gap-3">
            <Button
              variant="outline"
              onClick={() => setEditing(false)}
              className="h-9 rounded-full px-4 text-sm font-semibold"
            >
              取消
            </Button>
            <Button
              onClick={handleSave}
              disabled={saving}
              className="h-9 rounded-full bg-gray-900 px-4 text-sm font-semibold text-white hover:bg-black disabled:bg-gray-300"
            >
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {saving ? "保存中..." : "保存"}
            </Button>
          </div>
        )}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
        <section className="rounded-2xl border border-gray-200 bg-gray-50/70 p-4">
          <div className="text-sm font-semibold text-gray-900">客户信息</div>
          <div className="mt-3 space-y-3 text-sm text-gray-700">
            <div>客户名称：{order.customerName || "—"}</div>
            <div>联系电话：{order.customerPhone || "—"}</div>
            <div>来源合同：{order.contractNo || "—"}</div>
            <div>来源发货单：{order.deliveryNo || "—"}</div>
          </div>
        </section>

        <section className="rounded-2xl border border-gray-200 bg-gray-50/70 p-4">
          <div className="text-sm font-semibold text-gray-900">单据信息</div>
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            <label className="block">
              <div className="mb-1 text-xs text-gray-500">状态</div>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as SettlementOrderStatus)}
                disabled={!editing}
                className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50"
              >
                <option value="UNPAID">{getSettlementStatusLabel("UNPAID")}</option>
                <option value="PAID">{getSettlementStatusLabel("PAID")}</option>
                <option value="RELEASED">{getSettlementStatusLabel("RELEASED")}</option>
              </select>
            </label>
            <label className="block">
              <div className="mb-1 text-xs text-gray-500">备注</div>
              <input
                value={remark}
                onChange={(e) => setRemark(e.target.value)}
                disabled={!editing}
                placeholder="填写备注"
                className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50"
              />
            </label>
          </div>
        </section>
      </div>

      <div className="mt-4 space-y-3">
        {order.items.map((item) => {
          return (
            <div key={item.id} className="rounded-2xl border border-gray-200 bg-gray-50 p-4">
              <div className="text-base font-semibold text-gray-900">
                {item.productName} {item.spec || ""}
              </div>
              <div className="mt-2 text-sm text-gray-600">{buildSettlementItemText(item)}</div>
              <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-4">
                <label className="block">
                  <div className="mb-1 text-xs text-gray-500">合同价</div>
                  <input
                    value={item.contractPrice ?? ""}
                    disabled
                    className="h-11 w-full rounded-2xl border border-gray-200 bg-gray-100 px-4 text-sm text-gray-500"
                  />
                </label>
                <label className="block">
                  <div className="mb-1 text-xs text-gray-500">结算单价</div>
                  <input
                    value={item.finalPrice ?? ""}
                    disabled
                    className="h-11 w-full rounded-2xl border border-gray-200 bg-gray-100 px-4 text-sm text-gray-500"
                  />
                </label>
                <label className="block">
                  <div className="mb-1 text-xs text-gray-500">价格口径</div>
                  <input
                    value={item.priceMode === "EXCLUDED" ? "不含税" : item.priceMode === "INCLUDED" ? "含税" : ""}
                    disabled
                    className="h-11 w-full rounded-2xl border border-gray-200 bg-gray-100 px-4 text-sm text-gray-500"
                  />
                </label>
                <label className="block">
                  <div className="mb-1 text-xs text-gray-500">税率</div>
                  <input
                    value={item.taxRate ?? ""}
                    disabled
                    className="h-11 w-full rounded-2xl border border-gray-200 bg-gray-100 px-4 text-sm text-gray-500"
                  />
                </label>
              </div>
              <div className="mt-3 flex flex-wrap gap-4 text-sm text-gray-600">
                <span>重量：{formatSettlementWeight(item.weight)}</span>
                <span>金额：{formatSettlementAmount(item.amount)}</span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-4 rounded-2xl bg-gray-900 px-4 py-4 text-sm text-white">
        合计重量：{formatSettlementWeight(previewTotals.totalWeight)} ｜ 合计金额：{formatSettlementAmount(previewTotals.totalAmount)}
      </div>
    </div>
  );
}
