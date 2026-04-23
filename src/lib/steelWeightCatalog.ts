// src/lib/steelWeightCatalog.ts

export type WeightRangeCatalogEntry = {
  minKgPerPiece: number;
  maxKgPerPiece: number;
  defaultLengthMeter: number;
  aliases?: string[];
};

export type WeightMeterCatalogEntry = {
  kgPerMeter: number;
  defaultLengthMeter: number;
  aliases?: string[];
};

export type SectionWeightDisplayRow = {
  model: string;
  spec: string;
  weightPerPieceKg: number | null;
  defaultLengthMeter: number;
};

export const DEFAULT_LENGTH_METER = {
  roundPipe: 6,
  rectPipe: 6,
  flatBar: 6,
  angle: 6,
  channel: 6,
  iBeam: 6,
  hBeam: 12,
} as const;

// 说明：
// 1. 角钢/槽钢/工字钢优先按规格本身的区间值计算；
// 2. 下方 catalog 作为“型号 -> 默认区间/长度”的维护入口，后续可持续补充；
// 3. 如果 spec 已自带区间（如 5#*19-19.5），会优先使用 spec 内区间，避免 catalog 过期。
export const ANGLE_WEIGHT_CATALOG: Record<string, WeightRangeCatalogEntry> = {
  "2.5#": { minKgPerPiece: 4.5, maxKgPerPiece: 5, defaultLengthMeter: DEFAULT_LENGTH_METER.angle },
  "3#": { minKgPerPiece: 6, maxKgPerPiece: 6.5, defaultLengthMeter: DEFAULT_LENGTH_METER.angle },
  "4#": { minKgPerPiece: 8, maxKgPerPiece: 8.5, defaultLengthMeter: DEFAULT_LENGTH_METER.angle },
  "5#": { minKgPerPiece: 19, maxKgPerPiece: 19.5, defaultLengthMeter: DEFAULT_LENGTH_METER.angle },
  "6.3#": {
    minKgPerPiece: 18,
    maxKgPerPiece: 18.5,
    defaultLengthMeter: DEFAULT_LENGTH_METER.angle,
  },
};

export const CHANNEL_WEIGHT_CATALOG: Record<string, WeightRangeCatalogEntry> = {
  "5#": {
    minKgPerPiece: 5.4,
    maxKgPerPiece: 5.8,
    defaultLengthMeter: DEFAULT_LENGTH_METER.channel,
  },
  "6.3#": {
    minKgPerPiece: 6.6,
    maxKgPerPiece: 7.0,
    defaultLengthMeter: DEFAULT_LENGTH_METER.channel,
  },
  "8#": { minKgPerPiece: 8, maxKgPerPiece: 8.5, defaultLengthMeter: DEFAULT_LENGTH_METER.channel },
  "10#": {
    minKgPerPiece: 10,
    maxKgPerPiece: 10.5,
    defaultLengthMeter: DEFAULT_LENGTH_METER.channel,
  },
};

export const I_BEAM_WEIGHT_CATALOG: Record<string, WeightRangeCatalogEntry> = {
  "10#": { minKgPerPiece: 50, maxKgPerPiece: 51, defaultLengthMeter: DEFAULT_LENGTH_METER.iBeam },
  "12#": { minKgPerPiece: 60, maxKgPerPiece: 61, defaultLengthMeter: DEFAULT_LENGTH_METER.iBeam },
  "14#": { minKgPerPiece: 72, maxKgPerPiece: 73, defaultLengthMeter: DEFAULT_LENGTH_METER.iBeam },
};

// TODO: 后续补 H 型钢米重表时，只需在这里追加数据。
export const H_BEAM_WEIGHT_CATALOG: Record<string, WeightMeterCatalogEntry> = {
  "100*100*6*8": { kgPerMeter: 17.2, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "150*100*6*9": { kgPerMeter: 21.4, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "200*100*5.5*8": { kgPerMeter: 21.7, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "200*200*8*12": { kgPerMeter: 49.9, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "250*125*6*9": { kgPerMeter: 29.7, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "300*150*6.5*9": { kgPerMeter: 37.3, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
};

export const ROUND_PIPE_ALIAS_TO_DIAMETER: Record<string, number> = {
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

export const ANGLE_WEIGHT_TABLE_ROWS: SectionWeightDisplayRow[] = [
  {
    model: "2.5#",
    spec: "2.5#",
    weightPerPieceKg: 4.75,
    defaultLengthMeter: DEFAULT_LENGTH_METER.angle,
  },
  {
    model: "3#",
    spec: "3#",
    weightPerPieceKg: 6.25,
    defaultLengthMeter: DEFAULT_LENGTH_METER.angle,
  },
  {
    model: "4#",
    spec: "4#",
    weightPerPieceKg: 8.25,
    defaultLengthMeter: DEFAULT_LENGTH_METER.angle,
  },
  {
    model: "5#",
    spec: "5#",
    weightPerPieceKg: 19.25,
    defaultLengthMeter: DEFAULT_LENGTH_METER.angle,
  },
  {
    model: "6.3#",
    spec: "6.3#",
    weightPerPieceKg: 18.25,
    defaultLengthMeter: DEFAULT_LENGTH_METER.angle,
  },
];

export const CHANNEL_WEIGHT_TABLE_ROWS: SectionWeightDisplayRow[] = [
  {
    model: "5#",
    spec: "5#",
    weightPerPieceKg: 5.6,
    defaultLengthMeter: DEFAULT_LENGTH_METER.channel,
  },
  {
    model: "6.3#",
    spec: "6.3#",
    weightPerPieceKg: 6.8,
    defaultLengthMeter: DEFAULT_LENGTH_METER.channel,
  },
  {
    model: "8#",
    spec: "8#",
    weightPerPieceKg: 8.25,
    defaultLengthMeter: DEFAULT_LENGTH_METER.channel,
  },
  {
    model: "10#",
    spec: "10#",
    weightPerPieceKg: 10.25,
    defaultLengthMeter: DEFAULT_LENGTH_METER.channel,
  },
];

export const I_BEAM_WEIGHT_TABLE_ROWS: SectionWeightDisplayRow[] = [
  {
    model: "10#",
    spec: "10#",
    weightPerPieceKg: null,
    defaultLengthMeter: DEFAULT_LENGTH_METER.iBeam,
  },
  {
    model: "12#",
    spec: "12#",
    weightPerPieceKg: null,
    defaultLengthMeter: DEFAULT_LENGTH_METER.iBeam,
  },
  {
    model: "14#",
    spec: "14#",
    weightPerPieceKg: null,
    defaultLengthMeter: DEFAULT_LENGTH_METER.iBeam,
  },
];

export const H_BEAM_WEIGHT_TABLE_ROWS: SectionWeightDisplayRow[] = [
  {
    model: "100x100",
    spec: "100*100*6*8",
    weightPerPieceKg: null,
    defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam,
  },
  {
    model: "150x100",
    spec: "150*100*6*9",
    weightPerPieceKg: null,
    defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam,
  },
  {
    model: "200x100",
    spec: "200*100*5.5*8",
    weightPerPieceKg: null,
    defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam,
  },
  {
    model: "200x200",
    spec: "200*200*8*12",
    weightPerPieceKg: null,
    defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam,
  },
  {
    model: "250x125",
    spec: "250*125*6*9",
    weightPerPieceKg: null,
    defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam,
  },
  {
    model: "300x150",
    spec: "300*150*6.5*9",
    weightPerPieceKg: null,
    defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam,
  },
];
