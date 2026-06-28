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

export const H_BEAM_WEIGHT_CATALOG: Record<string, WeightMeterCatalogEntry> = {
  "100*50*5*7": { kgPerMeter: 9.54, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "100*100*6*8": { kgPerMeter: 17.2, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "125*60*6*8": { kgPerMeter: 13.3, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "125*125*6.5*9": { kgPerMeter: 23.8, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "148*100*6*9": { kgPerMeter: 21.4, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "150*75*5*7": { kgPerMeter: 14.3, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "150*100*6*9": { kgPerMeter: 21.4, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "150*150*7*10": { kgPerMeter: 31.8, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "175*90*5*8": { kgPerMeter: 18.2, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "175*175*7.5*11": { kgPerMeter: 40.4, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "194*150*6*9": { kgPerMeter: 31.2, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "198*99*4.5*7": { kgPerMeter: 18.5, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "200*100*5.5*8": { kgPerMeter: 21.7, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "200*200*8*12": { kgPerMeter: 50.5, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "244*175*7*11": { kgPerMeter: 44.1, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "248*124*5*8": { kgPerMeter: 25.8, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "250*125*6*9": { kgPerMeter: 29.7, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "250*250*9*14": { kgPerMeter: 72.4, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "294*200*8*12": { kgPerMeter: 57.3, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "298*149*5.5*8": { kgPerMeter: 32.6, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "300*150*6.5*9": { kgPerMeter: 37.3, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "300*300*10*15": { kgPerMeter: 94.5, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "340*250*9*14": { kgPerMeter: 79.7, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "346*174*6*9": { kgPerMeter: 41.8, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "350*175*7*11": { kgPerMeter: 50, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "350*350*12*19": { kgPerMeter: 137, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "390*300*10*16": { kgPerMeter: 107, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "396*199*7*11": { kgPerMeter: 56.7, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "400*150*8*13": { kgPerMeter: 55.8, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "400*200*8*13": { kgPerMeter: 66, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "400*400*13*21": { kgPerMeter: 172, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "400*408*21*21": { kgPerMeter: 197, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "440*300*11*18": { kgPerMeter: 124, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "446*199*8*12": { kgPerMeter: 66.7, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "450*200*9*14": { kgPerMeter: 76.5, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "488*300*11*18": { kgPerMeter: 129, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "496*199*9*14": { kgPerMeter: 79.5, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "500*200*10*16": { kgPerMeter: 89.6, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "550*200*10*16": { kgPerMeter: 93, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "550*300*11*18": { kgPerMeter: 134, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "582*300*12*17": { kgPerMeter: 137, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "588*300*12*20": { kgPerMeter: 151, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "596*199*10*15": { kgPerMeter: 95.1, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "600*200*11*17": { kgPerMeter: 106, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "630*200*15*20": { kgPerMeter: 122, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "650*300*13*20": { kgPerMeter: 171, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "700*300*13*24": { kgPerMeter: 185, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "750*300*13*24": { kgPerMeter: 191, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "800*300*14*26": { kgPerMeter: 210, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
  "900*300*16*28": { kgPerMeter: 243, defaultLengthMeter: DEFAULT_LENGTH_METER.hBeam },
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
