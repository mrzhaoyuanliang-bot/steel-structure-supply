"use client";

// src/components/admin/PipeMatrixCard.tsx
import { useEffect, useMemo, useState, useRef } from "react";
import { Save, RefreshCw, X, MapPin, Calculator } from "lucide-react";
import MapPicker from "@/components/common/MapPicker";
import PipeMatrixList from "./PipeMatrixList";

const PRODUCT_CATALOG = [
  { code: "galvanized_square_rect_pipe", label: "镀锌方矩管", category: "管材" },
  { code: "strip_galvanized_square_rect_pipe", label: "镀锌带方矩管", category: "管材" },
  { code: "square_rect_pipe", label: "方矩管", category: "管材" },
  { code: "zam_square_rect_pipe", label: "锌铝镁方矩管", category: "管材" },
  { code: "pipe_black", label: "焊管（黑管）", category: "管材" },
  { code: "pipe_gi", label: "镀锌管", category: "管材" },
  { code: "strip_galvanized_round_pipe", label: "镀锌带圆管", category: "管材" },
  { code: "zam_round_pipe", label: "锌铝镁圆管", category: "管材" },
  { code: "spiral_weld_pipe", label: "螺旋焊管", category: "管材" },
];

const PIPE_PRODUCTS = PRODUCT_CATALOG.filter((p) => p.category === "管材");
const COMMON_PIPE_MATERIALS = ["Q195", "Q215B", "Q235B", "Q355B", "DX51D", "SGCC"];

function parseSide(spec: string): number | null {
  const head = String(spec || "")
    .split(/[×xX*]/)[0]
    .trim();
  const roundMap: Record<string, number> = {
    "4分": 21.3,
    "6分": 26.9,
    "1寸": 33.7,
    "1.2寸": 42.4,
    "1寸2": 42.4,
    "1.5寸": 48.3,
    "1寸半": 48.3,
    "2寸": 60.3,
    "2.5寸": 76.1,
    "3寸": 88.9,
    "4寸": 114.3,
    "5寸": 140,
    "6寸": 165,
    "8寸": 219,
  };
  if (roundMap[head]) return roundMap[head];
  const n = parseFloat(head);
  return Number.isNaN(n) ? null : n;
}

function parsePipeSides(spec: string): { side: number | null; side2: number | null } {
  const s = String(spec || "").trim();
  if (!s) return { side: null, side2: null };

  const headSide = parseSide(s);
  const parts = s
    .toLowerCase()
    .split(/[x*×]/)
    .map((x) => parseFloat(x))
    .filter((n) => !Number.isNaN(n));

  if (parts.length >= 2 && parts[0] !== parts[1]) {
    return { side: parts[0], side2: parts[1] };
  }
  return { side: headSide, side2: null };
}

function normalizePipeSpecForWeight(productType: string, spec: string): string {
  const s = String(spec || "").trim();
  if (!s) return "";
  const head = s.split(/[×xX*]/)[0].trim();

  // 圆管口径优先保留“4分/6分/1寸”等文本头，避免被尾部厚度污染
  const isSquareRectType =
    productType === "square_rect_pipe" ||
    productType === "galvanized_square_rect_pipe" ||
    productType === "strip_galvanized_square_rect_pipe" ||
    productType === "zam_square_rect_pipe";

  if (!isSquareRectType) {
    return head || s;
  }

  const parts = s
    .toLowerCase()
    .split(/[x*×]/)
    .map((x) => x.trim())
    .filter(Boolean);

  const isRectSpec = parts.length >= 2 && parts[0] !== parts[1];
  if (isRectSpec) {
    if (parts.length >= 2) return `${parts[0]}*${parts[1]}`;
    return parts[0] || s;
  }

  // square：保留边长对（40*40）；若只有一段，退化为单边
  if (parts.length >= 2) return `${parts[0]}*${parts[1]}`;
  return parts[0] || s;
}

const calculateTheoreticalWeight = (productType: string, spec: string, thickness: number) => {
  const t = thickness;
  if (!t || t <= 0) return "";
  const head = String(spec || "")
    .split(/[×xX*]/)[0]
    .trim();
  const roundPipeMap: Record<string, number> = {
    "4分": 21.3,
    "6分": 26.9,
    "1寸": 33.7,
    "1.2寸": 42.4,
    "1寸2": 42.4,
    "1.5寸": 48.3,
    "1寸半": 48.3,
    "2寸": 60.3,
    "2.5寸": 76.1,
    "3寸": 88.9,
    "4寸": 114.3,
    "5寸": 140,
    "6寸": 165,
    "8寸": 219,
  };
  let parts: number[] = [];
  const isSquareRectType =
    productType === "square_rect_pipe" ||
    productType === "galvanized_square_rect_pipe" ||
    productType === "strip_galvanized_square_rect_pipe" ||
    productType === "zam_square_rect_pipe";
  const isRoundType = !isSquareRectType;
  if (isRoundType && roundPipeMap[head]) {
    parts = [roundPipeMap[head]];
  } else {
    parts = spec
      .toLowerCase()
      .split(/[x*×]/)
      .map((s) => parseFloat(s))
      .filter((n) => !isNaN(n));
  }
  if (parts.length === 0) return "";
  const isRectSpec = parts.length === 2 && parts[0] !== parts[1];
  if (isRectSpec) {
    const w1 = parts[0];
    const w2 = parts[1] || w1;
    const w = 2 * (w1 + w2 - 2 * t) * t * 0.00785;
    return w > 0 ? w.toFixed(3) : "";
  }
  if (isSquareRectType) {
    const side = parts[0];
    if (side <= t) return "";
    const w = 4 * (side - t) * t * 0.00785;
    return w > 0 ? w.toFixed(3) : "";
  }
  if (isRoundType) {
    const diameter = parts[0];
    if (diameter <= t) return "";
    const w = (diameter - t) * t * 0.02466;
    return w > 0 ? w.toFixed(3) : "";
  }
  return "";
};

export default function PipeMatrixCard() {
  type MatrixParamField =
    | "factory"
    | "warehouseName"
    | "latitude"
    | "longitude"
    | "discountRate"
    | "profitWithTax"
    | "profitWithoutTax"
    | "includeTax";

  const [productType, setProductType] = useState<string>(PIPE_PRODUCTS[0].code);
  const [factory, setFactory] = useState("");
  const [sourceName, setSourceName] = useState("");
  const [warehouseName, setWarehouseName] = useState("");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");

  const [discountRate, setDiscountRate] = useState("0.08");
  const [profitWithTax, setProfitWithTax] = useState("60");
  const [profitWithoutTax, setProfitWithoutTax] = useState("40");
  const [includeTax, setIncludeTax] = useState(true);

  const [specList, setSpecList] = useState<string[]>([]);
  const [thicknessList, setThicknessList] = useState<string[]>(["2.5"]);
  const [matrix, setMatrix] = useState<Record<string, string>>({});
  const [materialMatrix, setMaterialMatrix] = useState<Record<string, string>>({});
  const [packMatrix, setPackMatrix] = useState<Record<string, string>>({});
  const [weightMatrix, setWeightMatrix] = useState<Record<string, string>>({});

  const [newSpec, setNewSpec] = useState("");
  const [newThickness, setNewThickness] = useState("");
  const [delta, setDelta] = useState("");
  const [bulkMaterial, setBulkMaterial] = useState("");

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [showMap, setShowMap] = useState(false);
  const [showWeightModal, setShowWeightModal] = useState(false);
  const [showMaterialModal, setShowMaterialModal] = useState(false);
  const [showPackModal, setShowPackModal] = useState(false);
  const [savingWeightOnly, setSavingWeightOnly] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [draftBatchId, setDraftBatchId] = useState<string | null>(null);
  const [parameterSourceLabel, setParameterSourceLabel] = useState("手工填写");
  const [manualFields, setManualFields] = useState<MatrixParamField[]>([]);

  const [urlBatchId, setUrlBatchId] = useState<string | null>(null);
  const listRef = useRef<{ refreshList?: () => void } | null>(null);
  const keyOf = (spec: string, thickness: string) => `${spec}__${thickness}`;
  const weightKeyOf = (side: number, thickness: string, side2?: number | null) =>
    `${side}__${side2 == null ? "-" : side2}__${Number(thickness)}`;
  const normalizeMaterial = (value: string) => value.trim().toUpperCase();
  const normalizePack = (value: string) => value.trim();
  const weightSpecList = useMemo(
    () =>
      Array.from(
        new Set(
          specList
            .map((s) => normalizePipeSpecForWeight(productType, s))
            .map((s) => String(s || "").trim())
            .filter(Boolean)
        )
      ).sort((a, b) => {
        const pa = parsePipeSides(a);
        const pb = parsePipeSides(b);
        if ((pa.side || 0) !== (pb.side || 0)) return (pa.side || 0) - (pb.side || 0);
        return (pa.side2 || 0) - (pb.side2 || 0);
      }),
    [productType, specList]
  );

  const buildWeightRows = () => {
    const dedup = new Map<
      string,
      { side: number; side2: number | null; thickness: number; weightPerMeter: number }
    >();
    const rows: Array<{
      side: number;
      side2?: number | null;
      thickness: number;
      weightPerMeter: number;
    }> = [];
    for (const spec of weightSpecList) {
      const { side: sideVal, side2: side2Val } = parsePipeSides(spec);
      if (!sideVal) continue;
      for (const th of thicknessList) {
        const key = weightKeyOf(sideVal, th, side2Val);
        let wVal = weightMatrix[key];
        if (!wVal) {
          wVal = calculateTheoreticalWeight(productType, spec, Number(th));
        }
        if (wVal && Number(wVal) > 0) {
          dedup.set(key, {
            side: sideVal,
            side2: side2Val,
            thickness: Number(th),
            weightPerMeter: Number(wVal),
          });
        }
      }
    }
    rows.push(...dedup.values());
    return rows;
  };

  const persistWeightMatrix = async () => {
    const weightRows = buildWeightRows();
    const res = await fetch("/api/admin/pipe-weight-matrix", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        productType,
        rows: weightRows,
      }),
    });
    return res.json();
  };

  useEffect(() => {
    async function fetchWeightMatrix(pt: string) {
      try {
        const res = await fetch(`/api/admin/pipe-weight-matrix?productType=${pt}`);
        const data = await res.json();
        if (!data.ok) return;
        const wm: Record<string, string> = {};
        (data.items || []).forEach((r: Record<string, unknown>) => {
          const side = Number(r.side);
          const side2Raw = r.side2;
          const side2 =
            side2Raw == null || side2Raw === ""
              ? null
              : Number.isFinite(Number(side2Raw))
                ? Number(side2Raw)
                : null;
          const th = String(r.thickness ?? "");
          if (!Number.isFinite(side) || !th) return;
          const key = weightKeyOf(side, th, side2);
          wm[key] = String(r.weightPerMeter);
        });
        setWeightMatrix((prev) => ({ ...prev, ...wm }));
      } catch (e) {
        console.error(e);
      }
    }
    fetchWeightMatrix(productType);
    setMessage(null);
    setDelta("");
  }, [productType]);

  const handleProductTypeChange = (newType: string) => {
    setProductType(newType);
    setSpecList([]);
    setMatrix({});
    setMaterialMatrix({});
    setPackMatrix({});
    setWeightMatrix({});
    setFactory("");
    setIsEditMode(false);
    setIncludeTax(true);
    setParameterSourceLabel("手工填写");
    setManualFields([]);
  };

  const markFieldManual = (field: MatrixParamField) => {
    setManualFields((prev) => (prev.includes(field) ? prev : [...prev, field]));
  };

  useEffect(() => {
    setUrlBatchId(new URLSearchParams(window.location.search).get("batchId"));
  }, []);

  const resetForm = () => {
    setFactory("");
    setSourceName("");
    setWarehouseName("");
    setLatitude("");
    setLongitude("");
    setSpecList([]);
    setMatrix({});
    setMaterialMatrix({});
    setPackMatrix({});
    setDelta("");
    setBulkMaterial("");
    setIncludeTax(true);
    setIsEditMode(false);
    setDraftBatchId(null);
    setParameterSourceLabel("手工填写");
    setManualFields([]);
    setMessage(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  function applyDelta() {
    const d = Number(delta);
    if (Number.isNaN(d) || d === 0) return;
    const next: Record<string, string> = {};
    for (const [k, v] of Object.entries(matrix)) {
      next[k] = String((Number(v) || 0) + d);
    }
    setMatrix(next);
    setMessage(`已对全表应用 ${d > 0 ? "+" + d : d} 元/吨`);
  }

  async function handleSave() {
    if (!factory.trim()) return setMessage("⚠️ 请填写厂家名称");
    setSaving(true);
    setMessage(null);

    const priceRows = [];
    for (const spec of specList) {
      const sideVal = parseSide(spec);
      if (sideVal === null) continue;
      for (const th of thicknessList) {
        const val = matrix[keyOf(spec, th)];
        if (!val) continue;
        priceRows.push({
          productType,
          specRaw: spec,
          material: normalizeMaterial(materialMatrix[keyOf(spec, th)] || "") || null,
          pack: normalizePack(packMatrix[keyOf(spec, th)] || "") || null,
          side: sideVal,
          thickness: Number(th),
          priceTax: Number(val),
          factory: factory.trim(),
          warehouseName: warehouseName.trim() || null,
          latitude: latitude ? Number(latitude) : null,
          longitude: longitude ? Number(longitude) : null,
        });
      }
    }

    try {
      const [priceRes, weightRes] = await Promise.all([
        fetch("/api/admin/pipe-matrix", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            productType,
            factory,
            sourceName: sourceName.trim() || null,
            warehouseName,
            latitude: latitude ? Number(latitude) : null,
            longitude: longitude ? Number(longitude) : null,
            discountRate: Number(discountRate),
            profitWithTax: Number(profitWithTax),
            profitWithoutTax: Number(profitWithoutTax),
            includeTax,
            draftBatchId,
            rows: priceRows,
          }),
        }),
        fetch("/api/admin/pipe-weight-matrix", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ productType, rows: buildWeightRows() }),
        }),
      ]);

      const pData = await priceRes.json();
      const wData = await weightRes.json();
      if (!pData.ok) throw new Error("价格保存失败: " + pData.error);
      if (!wData.ok) throw new Error("支重保存失败: " + wData.error);

      alert("✅ 保存成功！");
      if (listRef.current) listRef.current.refreshList();
      resetForm();
    } catch (err: unknown) {
      console.error(err);
      setMessage("❌ " + (err instanceof Error ? err.message : String(err)));
    } finally {
      setSaving(false);
    }
  }

  const applyLoadedConfig = (data: unknown, requireConfirm = true) => {
    const record = data && typeof data === "object" ? (data as Record<string, unknown>) : {};
    if (
      requireConfirm &&
      !confirm(`当前编辑内容将被覆盖，确定加载【${record.factory || ""}】吗？`)
    ) {
      return;
    }

    if (record.productType && record.productType !== productType) {
      setProductType(String(record.productType));
    }
    setFactory(String(record.factory || ""));
    setSourceName(String(record.sourceName || ""));
    setWarehouseName(String(record.warehouseName || ""));
    if (record.discountRate) setDiscountRate(String(record.discountRate));
    if (record.profitWithTax) setProfitWithTax(String(record.profitWithTax));
    if (record.profitWithoutTax) setProfitWithoutTax(String(record.profitWithoutTax));
    if (record.latitude) setLatitude(String(record.latitude));
    if (record.longitude) setLongitude(String(record.longitude));
    setDraftBatchId(record.draftBatchId ? String(record.draftBatchId) : null);
    setParameterSourceLabel(String(record.parameterSourceLabel || "手工填写"));
    setManualFields([]);

    setIncludeTax(record.includeTax !== false);

    const rowsToLoad = record.rawRows || record.rows || [];

    if (Array.isArray(rowsToLoad) && rowsToLoad.length > 0) {
      const newMatrix: Record<string, string> = {};
      const newMaterialMatrix: Record<string, string> = {};
      const newPackMatrix: Record<string, string> = {};
      const specSet = new Set<string>();
      const thickSet = new Set<string>();

      rowsToLoad.forEach((row: Record<string, unknown>) => {
        const specStr = String(row.spec ?? row.specRaw ?? row.side ?? "");
        const thickStr = String(row.thickness);
        const key = keyOf(specStr, thickStr);
        newMatrix[key] = String(row.priceTax);
        const material = normalizeMaterial(String(row.material || ""));
        if (material) newMaterialMatrix[key] = material;
        const pack = normalizePack(String(row.pack || ""));
        if (pack) newPackMatrix[key] = pack;
        specSet.add(specStr);
        thickSet.add(thickStr);
      });

      const sortedSpecs = Array.from(specSet).sort(
        (a, b) => (parseSide(a) || 0) - (parseSide(b) || 0)
      );
      const sortedThicks = Array.from(thickSet).sort((a, b) => Number(a) - Number(b));

      setSpecList(sortedSpecs);
      setThicknessList(sortedThicks);
      setMatrix(newMatrix);
      setMaterialMatrix(newMaterialMatrix);
      setPackMatrix(newPackMatrix);

      setIsEditMode(true);
      setMessage(`✅ 已加载【${String(record.factory || "")}】的配置`);
    } else {
      setSpecList([]);
      setMatrix({});
      setMaterialMatrix({});
      setPackMatrix({});
      setMessage(`⚠️ 记录加载成功，但无明细`);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleLoadConfig = (data: unknown) => {
    applyLoadedConfig(data, true);
  };

  useEffect(() => {
    if (!urlBatchId || draftBatchId === urlBatchId) return;
    let cancelled = false;
    async function loadDraftFromUrl() {
      try {
        const res = await fetch(`/api/admin/pipe-matrix?batchId=${encodeURIComponent(urlBatchId)}`);
        const result = await res.json();
        if (!cancelled && result.ok && result.data) {
          applyLoadedConfig(result.data, false);
        } else if (!cancelled) {
          setMessage("⚠️ 读取管类草稿失败: " + (result.error || "未知错误"));
        }
      } catch {
        if (!cancelled) setMessage("⚠️ 读取管类草稿失败");
      }
    }
    loadDraftFromUrl();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlBatchId, draftBatchId]);

  // ⭐⭐ 关键修复：确保 WeightModal 定义在组件 return 之前 ⭐⭐
  const WeightModal = () => {
    if (!showWeightModal) return null;
    const handleAutoCalculate = () => {
      if (!confirm("确定要根据国标公式自动计算所有空缺的支重吗？")) return;
      const nextMatrix = { ...weightMatrix };
      weightSpecList.forEach((spec) => {
        thicknessList.forEach((th) => {
          const { side: sideVal, side2: side2Val } = parsePipeSides(spec);
          if (!sideVal) return;
          const key = weightKeyOf(sideVal, th, side2Val);
          if (!nextMatrix[key]) {
            const val = calculateTheoreticalWeight(productType, spec, Number(th));
            if (val) nextMatrix[key] = val;
          }
        });
      });
      setWeightMatrix(nextMatrix);
      alert(`已自动填充数据`);
    };

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
        <div className="w-[90%] max-w-4xl space-y-4 rounded-xl bg-white p-6 shadow-2xl flex flex-col max-h-[85vh]">
          <div className="flex justify-between border-b pb-4">
            <div>
              <h3 className="text-lg font-bold text-gray-800">支重微调 (kg/m)</h3>
              <p className="text-xs text-gray-500 mt-1">
                系统已自动按国标计算。如有下差，请在此手动修改。
              </p>
            </div>
            <button
              onClick={handleAutoCalculate}
              className="bg-indigo-50 text-indigo-600 px-3 py-1 rounded text-xs border border-indigo-100 hover:bg-indigo-100"
            >
              ⚡ 一键计算
            </button>
          </div>
          <div className="flex-1 overflow-auto border rounded bg-gray-50">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-100 sticky top-0 z-10">
                <tr>
                  <th className="border-r border-b px-4 py-2 text-left bg-gray-100">规格 \ 厚度</th>
                  {thicknessList.map((th) => (
                    <th key={th} className="border-r border-b px-2 py-2 text-center bg-gray-100">
                      {th}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="bg-white">
                {weightSpecList.map((spec) => (
                  <tr key={spec} className="hover:bg-blue-50">
                    <td className="border-r border-b px-4 py-2 font-medium bg-gray-50 sticky left-0">
                      {spec}
                    </td>
                    {thicknessList.map((th) => {
                      const { side: sideVal, side2: side2Val } = parsePipeSides(spec);
                      const key = sideVal ? weightKeyOf(sideVal, th, side2Val) : "";
                      return (
                        <td key={th} className="border-r border-b p-0">
                          <input
                            className="w-full h-10 px-1 text-center bg-transparent focus:bg-white outline-none"
                            placeholder={calculateTheoreticalWeight(productType, spec, Number(th))}
                            value={(key && weightMatrix[key]) || ""}
                            onChange={(e) =>
                              key && setWeightMatrix((prev) => ({ ...prev, [key]: e.target.value }))
                            }
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex justify-end pt-2 gap-2">
            <button
              onClick={() => setShowWeightModal(false)}
              className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded"
            >
              取消
            </button>
            <button
              onClick={async () => {
                try {
                  setSavingWeightOnly(true);
                  const resp = await persistWeightMatrix();
                  if (!resp?.ok) {
                    setMessage(`❌ 支重保存失败：${resp?.error || "未知错误"}`);
                    return;
                  }
                  setMessage("✅ 支重已保存");
                  setShowWeightModal(false);
                } catch (e) {
                  setMessage(`❌ 支重保存失败：${e instanceof Error ? e.message : String(e)}`);
                } finally {
                  setSavingWeightOnly(false);
                }
              }}
              disabled={savingWeightOnly}
              className="px-6 py-2 bg-gray-800 text-white rounded hover:bg-gray-700"
            >
              {savingWeightOnly ? "保存中..." : "完成调整"}
            </button>
          </div>
        </div>
      </div>
    );
  };

  const MaterialModal = () => {
    if (!showMaterialModal) return null;

    const applyBulkMaterial = () => {
      const normalized = normalizeMaterial(bulkMaterial);
      if (!normalized) return;

      const next = { ...materialMatrix };
      for (const spec of specList) {
        for (const th of thicknessList) {
          const key = keyOf(spec, th);
          if (matrix[key] && !normalizeMaterial(next[key] || "")) {
            next[key] = normalized;
          }
        }
      }
      setMaterialMatrix(next);
      setMessage(`✅ 已为有价格的空白格填充材质 ${normalized}`);
    };

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
        <div className="flex max-h-[85vh] w-[90%] max-w-5xl flex-col space-y-4 rounded-xl bg-white p-6 shadow-2xl">
          <div className="flex justify-between border-b pb-4">
            <div>
              <h3 className="text-lg font-bold text-gray-800">材质矩阵</h3>
              <p className="mt-1 text-xs text-gray-500">
                每个规格 + 厚度只绑定一个主材质，和价格单元格按同坐标保存。
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                list="pipe-material-options"
                className="h-9 w-28 rounded border border-gray-300 px-2 text-sm outline-none focus:border-blue-500"
                placeholder="Q235B"
                value={bulkMaterial}
                onChange={(e) => setBulkMaterial(e.target.value)}
              />
              <button
                onClick={applyBulkMaterial}
                className="rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 hover:bg-emerald-100"
              >
                填充空白材质
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-auto rounded border bg-gray-50">
            <table className="min-w-full text-sm">
              <thead className="sticky top-0 z-10 bg-gray-100">
                <tr>
                  <th className="border-b border-r bg-gray-100 px-4 py-2 text-left">规格 \ 厚度</th>
                  {thicknessList.map((th) => (
                    <th key={th} className="border-b border-r bg-gray-100 px-2 py-2 text-center">
                      {th}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="bg-white">
                {specList.map((spec) => (
                  <tr key={spec} className="hover:bg-blue-50">
                    <td className="sticky left-0 border-b border-r bg-gray-50 px-4 py-2 font-medium">
                      {spec}
                    </td>
                    {thicknessList.map((th) => {
                      const key = keyOf(spec, th);
                      const hasPrice = !!matrix[key];
                      return (
                        <td key={th} className="border-b border-r p-0">
                          <input
                            list="pipe-material-options"
                            className={`h-10 w-full px-2 text-center outline-none ${
                              hasPrice
                                ? "bg-transparent focus:bg-white"
                                : "cursor-not-allowed bg-gray-100 text-gray-300"
                            }`}
                            placeholder={hasPrice ? "材质" : "-"}
                            disabled={!hasPrice}
                            value={materialMatrix[key] || ""}
                            onChange={(e) =>
                              setMaterialMatrix((prev) => ({
                                ...prev,
                                [key]: normalizeMaterial(e.target.value),
                              }))
                            }
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              onClick={() => setShowMaterialModal(false)}
              className="rounded px-4 py-2 text-gray-600 hover:bg-gray-100"
            >
              取消
            </button>
            <button
              onClick={() => {
                setMessage("✅ 材质矩阵已更新，保存配置后生效");
                setShowMaterialModal(false);
              }}
              className="rounded bg-gray-800 px-6 py-2 text-white hover:bg-gray-700"
            >
              完成调整
            </button>
          </div>
        </div>
      </div>
    );
  };

  const PackModal = () => {
    if (!showPackModal) return null;

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
        <div className="flex max-h-[85vh] w-[90%] max-w-5xl flex-col space-y-4 rounded-xl bg-white p-6 shadow-2xl">
          <div className="flex justify-between border-b pb-4">
            <div>
              <h3 className="text-lg font-bold text-gray-800">支/件矩阵</h3>
              <p className="mt-1 text-xs text-gray-500">
                每个规格 + 厚度可绑定一个支/件值，例如 196支/件、25支/件。
              </p>
            </div>
          </div>

          <div className="flex-1 overflow-auto rounded border bg-gray-50">
            <table className="min-w-full text-sm">
              <thead className="sticky top-0 z-10 bg-gray-100">
                <tr>
                  <th className="border-b border-r bg-gray-100 px-4 py-2 text-left">规格 \ 厚度</th>
                  {thicknessList.map((th) => (
                    <th key={th} className="border-b border-r bg-gray-100 px-2 py-2 text-center">
                      {th}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="bg-white">
                {specList.map((spec) => (
                  <tr key={spec} className="hover:bg-blue-50">
                    <td className="sticky left-0 border-b border-r bg-gray-50 px-4 py-2 font-medium">
                      {spec}
                    </td>
                    {thicknessList.map((th) => {
                      const key = keyOf(spec, th);
                      const hasPrice = !!matrix[key];
                      return (
                        <td key={th} className="border-b border-r p-0">
                          <input
                            className={`h-10 w-full px-2 text-center outline-none ${
                              hasPrice
                                ? "bg-transparent focus:bg-white"
                                : "cursor-not-allowed bg-gray-100 text-gray-300"
                            }`}
                            placeholder={hasPrice ? "196支/件" : "-"}
                            disabled={!hasPrice}
                            value={packMatrix[key] || ""}
                            onChange={(e) =>
                              setPackMatrix((prev) => ({
                                ...prev,
                                [key]: normalizePack(e.target.value),
                              }))
                            }
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              onClick={() => setShowPackModal(false)}
              className="rounded px-4 py-2 text-gray-600 hover:bg-gray-100"
            >
              取消
            </button>
            <button
              onClick={() => {
                setMessage("✅ 支/件矩阵已更新，保存配置后生效");
                setShowPackModal(false);
              }}
              className="rounded bg-gray-800 px-6 py-2 text-white hover:bg-gray-700"
            >
              完成调整
            </button>
          </div>
        </div>
      </div>
    );
  };

  const inputClass =
    "h-8 w-full rounded-md border border-gray-300 px-2 py-1 text-xs shadow-sm focus:border-blue-500 outline-none transition-all";

  return (
    <>
      <MapPicker
        visible={showMap}
        onClose={() => setShowMap(false)}
        onSelect={(lat, lng) => {
          setLatitude(String(lat));
          setLongitude(String(lng));
          markFieldManual("latitude");
          markFieldManual("longitude");
        }}
        onAddressChange={(addr) => !warehouseName && setWarehouseName(addr)}
      />
      {WeightModal()}
      {MaterialModal()}
      {PackModal()}
      <datalist id="pipe-material-options">
        {COMMON_PIPE_MATERIALS.map((material) => (
          <option key={material} value={material} />
        ))}
      </datalist>

      <div className="space-y-5 rounded-xl border bg-white p-5 shadow-sm">
        {/* 顶部标题栏 */}
        <div className="flex justify-between border-b pb-3">
          <div>
            <h3 className="text-sm font-bold text-gray-800 flex items-center gap-2">
              <span
                className={`h-4 w-1 rounded-full ${isEditMode ? "bg-orange-500" : "bg-blue-600"}`}
              ></span>
              {isEditMode
                ? `正在编辑：${factory}`
                : `${PRODUCT_CATALOG.find((p) => p.code === productType)?.label || productType} 价格矩阵`}
            </h3>
            {sourceName && sourceName !== factory && (
              <p className="mt-1 text-xs text-gray-500">来源名称：{sourceName}</p>
            )}
            <p className="mt-1 text-xs text-gray-500">
              参数来源：{parameterSourceLabel}
              {manualFields.length ? ` ｜ 手工修改 ${manualFields.length} 项` : ""}
            </p>
          </div>
          <button
            onClick={resetForm}
            className="flex items-center gap-1 text-xs text-gray-500 hover:text-red-600 transition"
          >
            <RefreshCw className="w-3.5 h-3.5" /> 重置 / 清空
          </button>
        </div>

        {/* 基础信息 */}
        <div className="grid grid-cols-1 md:grid-cols-4 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-2">
            <label className="text-xs text-gray-500 block mb-1">品类</label>
            <select
              className={inputClass}
              value={productType}
              onChange={(e) => handleProductTypeChange(e.target.value)}
            >
              {PIPE_PRODUCTS.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
          <div className="lg:col-span-2">
            <label className="text-xs text-gray-500 block mb-1">厂家</label>
            <input
              className={inputClass}
              value={factory}
              onChange={(e) => {
                setFactory(e.target.value);
                markFieldManual("factory");
              }}
              placeholder="如：源泰"
            />
          </div>
          <div className="lg:col-span-3">
            <label className="text-xs text-gray-500 block mb-1">仓库</label>
            <input
              className={inputClass}
              value={warehouseName}
              onChange={(e) => {
                setWarehouseName(e.target.value);
                markFieldManual("warehouseName");
              }}
              placeholder="大邱庄"
            />
          </div>
          <div className="lg:col-span-5">
            <label className="text-xs text-gray-500 block mb-1">坐标</label>
            <div className="flex gap-2">
              <input
                className={inputClass}
                placeholder="纬度"
                value={latitude}
                onChange={(e) => {
                  setLatitude(e.target.value);
                  markFieldManual("latitude");
                }}
              />
              <input
                className={inputClass}
                placeholder="经度"
                value={longitude}
                onChange={(e) => {
                  setLongitude(e.target.value);
                  markFieldManual("longitude");
                }}
              />
              <button
                onClick={() => setShowMap(true)}
                className="whitespace-nowrap px-2 text-xs bg-purple-50 text-purple-600 rounded hover:bg-purple-100"
              >
                <MapPin className="inline w-3 h-3" /> 选点
              </button>
            </div>
          </div>
        </div>

        {/* 利润设置 */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 bg-gray-50 p-3 rounded border">
          <div>
            <label className="text-xs text-gray-500">税点</label>
            <input
              className={inputClass}
              value={discountRate}
              onChange={(e) => {
                setDiscountRate(e.target.value);
                markFieldManual("discountRate");
              }}
            />
          </div>
          <div>
            <label className="text-xs text-gray-500">含税利</label>
            <input
              type="number"
              className={inputClass}
              value={profitWithTax}
              onChange={(e) => {
                setProfitWithTax(e.target.value);
                markFieldManual("profitWithTax");
              }}
            />
          </div>
          <div>
            <label className="text-xs text-gray-500">不含税利</label>
            <input
              type="number"
              className={inputClass}
              value={profitWithoutTax}
              onChange={(e) => {
                setProfitWithoutTax(e.target.value);
                markFieldManual("profitWithoutTax");
              }}
            />
          </div>
          <div className="flex items-center h-full pt-4">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <div
                className={`w-4 h-4 border rounded flex items-center justify-center transition-colors ${includeTax ? "bg-blue-600 border-blue-600" : "bg-white border-gray-300"}`}
              >
                {includeTax && (
                  <svg
                    className="w-3 h-3 text-white"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={3}
                      d="M5 13l4 4L19 7"
                    />
                  </svg>
                )}
              </div>
              <input
                type="checkbox"
                className="hidden"
                checked={includeTax}
                onChange={(e) => {
                  setIncludeTax(e.target.checked);
                  markFieldManual("includeTax");
                }}
              />
              <span className="text-xs font-medium text-gray-700">进价已含税</span>
            </label>
          </div>
        </div>

        {/* 规格操作 */}
        <div className="flex flex-wrap gap-2 p-2 border border-dashed rounded">
          <span className="text-xs text-gray-600 self-center">厚度：</span>
          {thicknessList.map((th) => (
            <span
              key={th}
              className="px-2 py-1 bg-blue-50 text-blue-700 text-xs rounded border border-blue-100 flex items-center gap-1"
            >
              {th}
              <X
                className="w-3 h-3 cursor-pointer hover:text-red-500"
                onClick={() => setThicknessList((prev) => prev.filter((x) => x !== th))}
              />
            </span>
          ))}
          <div className="flex gap-1">
            <input
              className="w-12 h-7 text-xs text-center border rounded"
              placeholder="2.5"
              value={newThickness}
              onChange={(e) => setNewThickness(e.target.value)}
            />
            <button
              onClick={() => {
                if (newThickness && !thicknessList.includes(newThickness)) {
                  setThicknessList(
                    [...thicknessList, newThickness].sort((a, b) => Number(a) - Number(b))
                  );
                  setNewThickness("");
                }
              }}
              className="px-2 bg-gray-100 text-xs rounded hover:bg-gray-200"
            >
              +
            </button>
          </div>
        </div>

        <div className="flex justify-between items-center pt-2">
          <div className="flex gap-2 items-center">
            <span className="text-xs text-gray-600">加规格：</span>
            <input
              className="w-20 h-8 border rounded px-2 text-xs"
              placeholder="50*50"
              value={newSpec}
              onChange={(e) => setNewSpec(e.target.value)}
            />
            <button
              onClick={() => {
                if (newSpec && !specList.includes(newSpec)) {
                  setSpecList(
                    [...specList, newSpec].sort((a, b) => (parseSide(a) || 0) - (parseSide(b) || 0))
                  );
                  setNewSpec("");
                }
              }}
              className="px-3 py-1.5 bg-blue-50 text-blue-600 text-xs rounded hover:bg-blue-100"
            >
              确认
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowMaterialModal(true)}
              className="flex items-center gap-1 rounded border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs text-indigo-700 hover:bg-indigo-100"
            >
              材质矩阵
            </button>
            <button
              onClick={() => setShowPackModal(true)}
              className="flex items-center gap-1 rounded border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs text-sky-700 hover:bg-sky-100"
            >
              支/件矩阵
            </button>
            <button
              onClick={() => setShowWeightModal(true)}
              className="flex items-center gap-1 px-3 py-1.5 bg-yellow-50 text-yellow-700 text-xs rounded border border-yellow-200 hover:bg-yellow-100"
            >
              <Calculator className="w-3.5 h-3.5" /> 调整支重 / 下差
            </button>
          </div>
        </div>

        {/* 矩阵 */}
        <div className="overflow-x-auto border rounded shadow-sm">
          <table className="min-w-full text-xs">
            <thead className="bg-gray-100 text-gray-700">
              <tr>
                <th className="px-3 py-2 text-left border-r sticky left-0 bg-gray-100 z-10">
                  规格
                </th>
                {thicknessList.map((th) => (
                  <th key={th} className="px-2 py-2 text-center border-r min-w-[70px]">
                    {th}
                  </th>
                ))}
                <th className="w-10"></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {specList.map((spec) => (
                <tr key={spec} className="group hover:bg-blue-50">
                  <td className="px-3 py-1.5 border-r font-medium bg-gray-50 sticky left-0">
                    {spec}
                  </td>
                  {thicknessList.map((th) => (
                    <td key={th} className="p-0 border-r text-center">
                      <input
                        className="w-full h-8 text-center bg-transparent focus:bg-white outline-none"
                        placeholder="-"
                        value={matrix[keyOf(spec, th)] || ""}
                        onChange={(e) =>
                          setMatrix((prev) => ({ ...prev, [keyOf(spec, th)]: e.target.value }))
                        }
                      />
                    </td>
                  ))}
                  <td className="text-center">
                    <X
                      className="w-4 h-4 text-gray-300 hover:text-red-500 cursor-pointer mx-auto opacity-0 group-hover:opacity-100"
                      onClick={() => setSpecList((prev) => prev.filter((x) => x !== spec))}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* 底部 */}
        <div className="flex flex-col md:flex-row justify-between items-center pt-4 border-t gap-4">
          <div className="flex gap-2 text-xs items-center w-full md:w-auto">
            <span className="font-bold text-orange-600">⚡ 今日快调：</span>
            <input
              className="w-16 h-7 border rounded text-center"
              placeholder="+/-"
              value={delta}
              onChange={(e) => setDelta(e.target.value)}
            />
            <span className="text-gray-500">元/吨</span>
            <button
              onClick={applyDelta}
              className="px-3 py-1 bg-orange-100 text-orange-700 rounded hover:bg-orange-200"
            >
              应用
            </button>
            {message && (
              <span className="ml-2 text-emerald-600 font-medium truncate">{message}</span>
            )}
          </div>
          <div className="flex gap-3 w-full md:w-auto justify-end">
            <button
              onClick={resetForm}
              className="px-5 py-2.5 rounded-lg border border-gray-300 text-gray-600 text-sm font-medium hover:bg-gray-50 transition"
            >
              {isEditMode ? "取消编辑" : "清空"}
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className={`flex items-center gap-2 px-6 py-2.5 rounded text-white text-sm font-medium shadow transition ${saving ? "bg-gray-400 cursor-not-allowed" : isEditMode ? "bg-orange-500 hover:bg-orange-600 hover:shadow-lg" : "bg-emerald-600 hover:bg-emerald-700 hover:shadow-lg"}`}
            >
              <Save className="w-4 h-4" />{" "}
              {saving
                ? "保存中..."
                : draftBatchId
                  ? "审核并入库"
                  : isEditMode
                    ? "更新配置"
                    : "保存配置 (含支重)"}
            </button>
          </div>
        </div>

        <PipeMatrixList ref={listRef} onLoad={handleLoadConfig} />
      </div>
    </>
  );
}
