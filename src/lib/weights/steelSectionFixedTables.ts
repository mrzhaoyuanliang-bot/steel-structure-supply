export type SteelSectionFixedRow = {
  spec: string;
  weightPerPiece: number;
};

// 固化说明：
// 1. 这份表用于型钢理论重量表页的长期展示，不依赖前台价格接口；
// 2. 数据口径基于当前前台已展示过的型钢规格与现有支重维护值整理；
// 3. 角钢/槽钢沿用当前展示支重，工字钢/H 型钢按现有维护口径固化为固定支重。

export const angleSteelRows: SteelSectionFixedRow[] = [
  { spec: "2.5#4.5-5", weightPerPiece: 4.75 },
  { spec: "3#6-6.5", weightPerPiece: 6.25 },
  { spec: "4#8-8.5", weightPerPiece: 8.25 },
  { spec: "5#19-19.5", weightPerPiece: 19.25 },
  { spec: "6.3#18-18.5", weightPerPiece: 18.25 },
];

export const channelSteelRows: SteelSectionFixedRow[] = [
  { spec: "5#5.4-5.8", weightPerPiece: 5.6 },
  { spec: "6.3#6.6-7", weightPerPiece: 6.8 },
  { spec: "8#8-8.5", weightPerPiece: 8.25 },
  { spec: "10#10-10.5", weightPerPiece: 10.25 },
];

export const iBeamRows: SteelSectionFixedRow[] = [
  { spec: "10#50-51", weightPerPiece: 50.5 },
  { spec: "12#60-61", weightPerPiece: 60.5 },
  { spec: "14#72-73", weightPerPiece: 72.5 },
];

export const hBeamRows: SteelSectionFixedRow[] = [
  { spec: "100*100*6*8", weightPerPiece: 206.4 },
  { spec: "150*100*6*9", weightPerPiece: 256.8 },
  { spec: "200*100*5.5*8", weightPerPiece: 260.4 },
  { spec: "200*200*8*12", weightPerPiece: 598.8 },
  { spec: "250*125*6*9", weightPerPiece: 356.4 },
  { spec: "300*150*6.5*9", weightPerPiece: 447.6 },
];
