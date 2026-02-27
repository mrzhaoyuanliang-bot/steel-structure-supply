"use client";

import Image from "next/image";
import { motion } from "framer-motion";
import Link from "next/link";

// ✅ 模拟数据（后期可直接替换为数据库）
const PRODUCTS = [
  {
    id: "fangguan",
    name: "方管",
    material: "Q235B / Q355B",
    standard: "GB/T 6728-2017",
    origin: "天津大邱庄",
    desc: "广泛用于建筑结构、幕墙工程、机械制造及车辆部件。",
    features: ["焊接牢固", "表面平整", "规格齐全", "支持定尺加工"],
    specs: [
      { size: "20×20×1.0", price: "3850 元/吨" },
      { size: "40×40×2.0", price: "3900 元/吨" },
      { size: "60×60×2.5", price: "3980 元/吨" },
    ],
    mainImage: "/images/products/fangguan/main.webp",
    gallery: [
      "/images/products/fangguan/gallery1.webp",
      "/images/products/fangguan/gallery2.webp",
      "/images/products/fangguan/gallery3.webp",
      "/images/products/fangguan/gallery4.webp",
    ],
  },
  {
    id: "jiaogang",
    name: "角钢",
    material: "Q235B / Q355B",
    standard: "GB/T 706-2016",
    origin: "唐山 / 天津",
    desc: "常用于电力塔架、结构支撑与机械连接件。",
    features: ["表面光洁", "精度高", "可按图加工", "库存充足"],
    specs: [
      { size: "40×40×3", price: "3750 元/吨" },
      { size: "50×50×4", price: "3820 元/吨" },
    ],
    mainImage: "/images/products/jiaogang/main.webp",
    gallery: [
      "/images/products/jiaogang/gallery1.webp",
      "/images/products/jiaogang/gallery2.webp",
      "/images/products/jiaogang/gallery3.webp",
      "/images/products/jiaogang/gallery4.webp",
    ],
  },
  {
    id: "rezhadaigang",
    name: "热轧带钢",
    material: "Q235B / Q195",
    standard: "GB/T 3524-2015",
    origin: "唐山 / 天津",
    desc: "钢结构基础材料，广泛用于冷弯型钢、焊管、打包带生产。",
    features: ["表面光滑", "厚度精确", "可分条加工"],
    specs: [
      { size: "2.5×295mm", price: "3760 元/吨" },
      { size: "3.0×355mm", price: "3790 元/吨" },
    ],
    mainImage: "/images/products/rezhadaigang/main.webp",
    gallery: ["/images/products/rezhadaigang/main.webp"],
  },
];

export default function ProductPage({ params }: { params: { id: string } }) {
  const product = PRODUCTS.find((p) => p.id === params.id);

  if (!product) {
    return (
      <main className="text-center py-32">
        <h1 className="text-2xl font-semibold text-gray-600">未找到该产品</h1>
        <Link href="/products">
          <button className="mt-6 px-6 py-2 bg-yellow-400 text-black rounded hover:bg-yellow-500 transition">
            返回产品中心
          </button>
        </Link>
      </main>
    );
  }

  return (
    <main className="bg-gray-50 pb-16">
      {/* ===== 顶部横幅 ===== */}
      <section className="relative w-full h-[280px] md:h-[360px]">
        <Image src={product.mainImage} alt={product.name} fill priority className="object-cover" />
        <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1 }}
            className="text-3xl md:text-4xl font-bold text-white"
          >
            {product.name}
          </motion.h1>
        </div>
      </section>

      {/* ===== 基本信息 ===== */}
      <section className="max-w-6xl mx-auto px-6 mt-10">
        <h2 className="text-2xl font-semibold mb-4 border-l-4 border-yellow-400 pl-3">产品参数</h2>

        <div className="grid md:grid-cols-2 gap-4 bg-white p-6 rounded-xl shadow-sm">
          <p>
            <strong>材质：</strong>
            {product.material}
          </p>
          <p>
            <strong>执行标准：</strong>
            {product.standard}
          </p>
          <p>
            <strong>产地：</strong>
            {product.origin}
          </p>
          <p>
            <strong>简介：</strong>
            {product.desc}
          </p>
        </div>
      </section>

      {/* ===== 规格价格表 ===== */}
      <section className="max-w-6xl mx-auto px-6 mt-10">
        <h2 className="text-2xl font-semibold mb-4 border-l-4 border-yellow-400 pl-3">
          常用规格及价格
        </h2>

        <div className="overflow-x-auto bg-white rounded-xl shadow-sm">
          <table className="min-w-full border border-gray-200">
            <thead className="bg-gray-100">
              <tr>
                <th className="py-3 px-4 text-left border-b">规格</th>
                <th className="py-3 px-4 text-left border-b">含税价格</th>
              </tr>
            </thead>
            <tbody>
              {product.specs.map((spec, index) => (
                <tr key={index} className="border-b hover:bg-gray-50 transition-colors">
                  <td className="py-3 px-4">{spec.size}</td>
                  <td className="py-3 px-4 text-yellow-600 font-semibold">{spec.price}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* ===== 产品特点 ===== */}
      <section className="max-w-6xl mx-auto px-6 mt-10">
        <h2 className="text-2xl font-semibold mb-4 border-l-4 border-yellow-400 pl-3">产品特点</h2>
        <ul className="list-disc list-inside bg-white p-6 rounded-xl shadow-sm leading-relaxed">
          {product.features.map((f, i) => (
            <li key={i}>{f}</li>
          ))}
        </ul>
      </section>

      {/* ===== 图片展示区 ===== */}
      {product.gallery.length > 0 && (
        <section className="max-w-6xl mx-auto px-6 mt-10">
          <h2 className="text-2xl font-semibold mb-4 border-l-4 border-yellow-400 pl-3">
            产品实拍
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {product.gallery.map((img, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: i * 0.1 }}
                viewport={{ once: true }}
                className="overflow-hidden rounded-xl shadow hover:shadow-md transition"
              >
                <Image
                  src={img}
                  alt={`${product.name} 图片 ${i + 1}`}
                  width={400}
                  height={300}
                  className="w-full h-40 md:h-48 object-cover hover:scale-105 transition-transform duration-300"
                  loading="lazy"
                />
              </motion.div>
            ))}
          </div>
        </section>
      )}

      {/* ===== 联系方式 ===== */}
      <section className="text-center mt-12">
        <h3 className="text-lg mb-4 text-gray-700">了解更多规格及当天报价，请联系我们</h3>
        <div className="flex justify-center space-x-4">
          <Link href="https://wa.me/8618612345678" target="_blank">
            <button className="bg-green-500 text-white px-6 py-2 rounded-lg shadow hover:bg-green-600 transition">
              WhatsApp 联系
            </button>
          </Link>
          <Link href="tel:18612345678">
            <button className="bg-blue-500 text-white px-6 py-2 rounded-lg shadow hover:bg-blue-600 transition">
              电话咨询
            </button>
          </Link>
        </div>
      </section>
    </main>
  );
}
