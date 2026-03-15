// src/data/products.ts

export interface ProductSpec {
  size: string;
  price: string;
}

export interface Product {
  id: string;
  name: string;
  material: string;
  standard: string;
  origin: string;
  desc: string;
  features: string[];
  specs: ProductSpec[];
  mainImage: string;
  gallery: string[];
}

export const PRODUCTS: Product[] = [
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
  {
    id: "duxinfangguan",
    name: "镀锌方管",
    material: "Q235B / Q355B",
    standard: "GB/T 6728-2017",
    origin: "天津大邱庄",
    desc: "表面镀锌层均匀，防腐蚀能力强，广泛用于光伏支架与钢结构。",
    features: ["高强度防锈", "外观美观", "支持定尺", "库存稳定"],
    specs: [
      { size: "40×40×2.0", price: "3950 元/吨" },
      { size: "50×50×2.5", price: "4020 元/吨" },
    ],
    mainImage: "/images/products/duxinfangguan/main.webp",
    gallery: [
      "/images/products/duxinfangguan/gallery1.webp",
      "/images/products/duxinfangguan/gallery2.webp",
      "/images/products/duxinfangguan/gallery3.webp",
      "/images/products/duxinfangguan/gallery4.webp",
    ],
  },
  {
    id: "caogang",
    name: "槽钢",
    material: "Q235B / Q355B",
    standard: "GB/T 706-2016",
    origin: "唐山 / 天津",
    desc: "结构支撑与机械加工常用型材，广泛用于钢结构工程。",
    features: ["高承重性", "易焊接", "规格齐全"],
    specs: [
      { size: "100×50×5", price: "3820 元/吨" },
      { size: "120×55×6", price: "3890 元/吨" },
    ],
    mainImage: "/images/products/caogang/main.webp",
    gallery: ["/images/products/caogang/main.webp"],
  },
  {
    id: "duxincaogang",
    name: "镀锌槽钢",
    material: "Q235B / Q355B",
    standard: "GB/T 706-2016",
    origin: "天津",
    desc: "表面镀锌防腐处理，适用于户外光伏支架、厂房框架等。",
    features: ["耐腐蚀强", "焊接性好", "外形规整"],
    specs: [
      { size: "100×50×5", price: "4050 元/吨" },
      { size: "120×55×6", price: "4120 元/吨" },
    ],
    mainImage: "/images/products/duxincaogang/main.webp",
    gallery: ["/images/products/duxincaogang/main.webp"],
  },
  {
    id: "duxinguan",
    name: "镀锌管",
    material: "Q235B / Q195",
    standard: "GB/T 3091-2015",
    origin: "天津大邱庄",
    desc: "表面镀锌层均匀、附着力强，具有优异的防腐性能，广泛应用于暖通、建筑支架、光伏工程。",
    features: ["防腐耐用", "壁厚均匀", "焊缝牢固", "可按需定尺"],
    specs: [
      { size: "20×2.0mm", price: "3980 元/吨" },
      { size: "40×2.5mm", price: "4050 元/吨" },
      { size: "60×3.0mm", price: "4120 元/吨" },
    ],
    mainImage: "/images/products/duxinguan/main.webp",
    gallery: [
      "/images/products/duxinguan/gallery1.webp",
      "/images/products/duxinguan/gallery2.webp",
      "/images/products/duxinguan/gallery3.webp",
      "/images/products/duxinguan/gallery4.webp",
    ],
  },
  {
    id: "duxinjiaogang",
    name: "镀锌角钢",
    material: "Q235B / Q355B",
    standard: "GB/T 706-2016",
    origin: "唐山 / 天津",
    desc: "角钢经热浸镀锌处理，防腐蚀性能优异，常用于钢结构支撑、光伏支架及设备安装框架。",
    features: ["防锈耐蚀", "规格齐全", "焊接性能好"],
    specs: [
      { size: "40×40×3", price: "4020 元/吨" },
      { size: "50×50×4", price: "4090 元/吨" },
    ],
    mainImage: "/images/products/duxinjiaogang/main.webp",
    gallery: ["/images/products/duxinjiaogang/main.webp"],
  },
  {
    id: "duxingongzigang",
    name: "镀锌工字钢",
    material: "Q235B / Q355B",
    standard: "GB/T 706-2016",
    origin: "唐山 / 天津",
    desc: "工字钢经热浸镀锌处理后耐腐蚀性更强，适用于户外钢结构、光伏支架和设备基础。",
    features: ["防锈耐蚀", "承载稳定", "规格齐全", "支持工程配货"],
    specs: [
      { size: "10#*61-62", price: "4180 元/吨" },
      { size: "12#*71-72", price: "4250 元/吨" },
    ],
    mainImage: "/images/products/duxingongzigang/main.webp",
    gallery: ["/images/products/duxingongzigang/main.webp"],
  },
  {
    id: "duxindaigang",
    name: "镀锌带钢",
    material: "Q195 / Q235B",
    standard: "GB/T 2518-2019",
    origin: "天津 / 唐山",
    desc: "镀锌带钢是以热轧带钢或冷轧带钢为基板，经热浸镀锌或电镀锌工艺处理后制成，具有优良的防腐性能和加工性能。",
    features: ["防腐性能好", "表面光滑", "厚度均匀", "可分条加工"],
    specs: [
      { size: "2.0×295mm", price: "3950 元/吨" },
      { size: "2.5×355mm", price: "3980 元/吨" },
      { size: "3.0×400mm", price: "4050 元/吨" },
    ],
    mainImage: "/images/products/duxindaigang/main.webp",
    gallery: [
      "/images/products/duxindaigang/gallery1.webp",
      "/images/products/duxindaigang/gallery2.webp",
      "/images/products/duxindaigang/gallery3.webp",
      "/images/products/duxindaigang/gallery4.webp",
    ],
  },
];
