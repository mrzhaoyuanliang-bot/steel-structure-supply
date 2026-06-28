export type SteelSectionFixedRow = {
  spec: string;
  weightPerPiece: number;
};

function rangeWeight(start: number, end: number) {
  return Number(((start + end) / 2).toFixed(3));
}

function buildHashRangeRows(
  model: string,
  ranges: Array<[number, number]>
): SteelSectionFixedRow[] {
  return ranges.map(([start, end]) => ({
    spec: `${model}#${start}-${end}`,
    weightPerPiece: rangeWeight(start, end),
  }));
}

function buildContinuousRows(
  model: string,
  start: number,
  end: number,
  step = 1
): SteelSectionFixedRow[] {
  const rows: SteelSectionFixedRow[] = [];
  for (let value = start; value < end; value += step) {
    const next = Number((value + step).toFixed(3));
    rows.push({
      spec: `${model}#${value}-${next}`,
      weightPerPiece: rangeWeight(value, next),
    });
  }
  return rows;
}

// 固化说明：
// 1. 这份表用于型钢理论重量表页的长期展示，不依赖前台价格接口；
// 2. 数据口径基于当前前台已展示过的型钢规格与现有支重维护值整理；
// 3. 角钢/槽钢沿用当前展示支重，工字钢/H 型钢按现有维护口径固化为固定支重。

export const angleSteelRows: SteelSectionFixedRow[] = [
  { spec: "2.5#4.5-5", weightPerPiece: 4.75 },
  { spec: "2.5#5-5.5", weightPerPiece: 5.25 },
  { spec: "2.5#5.5-6", weightPerPiece: 5.75 },
  { spec: "2.5#6-6.5", weightPerPiece: 6.25 },
  { spec: "3#4-4.5", weightPerPiece: 4.25 },
  { spec: "3#5-5.5", weightPerPiece: 5.25 },
  { spec: "3#6-6.5", weightPerPiece: 6.25 },
  { spec: "3#6.5-7", weightPerPiece: 6.75 },
  { spec: "3#7-7.5", weightPerPiece: 7.25 },
  { spec: "3#7.5-8", weightPerPiece: 7.75 },
  { spec: "3#8-8.5", weightPerPiece: 8.25 },
  { spec: "3#9-9.5", weightPerPiece: 9.25 },
  { spec: "3#10-10.5", weightPerPiece: 10.25 },
  { spec: "4#8-8.5", weightPerPiece: 8.25 },
  { spec: "4#9-9.5", weightPerPiece: 9.25 },
  { spec: "4#10-10.5", weightPerPiece: 10.25 },
  { spec: "4#11-11.5", weightPerPiece: 11.25 },
  { spec: "4#12-12.5", weightPerPiece: 12.25 },
  { spec: "4#13-13.5", weightPerPiece: 13.25 },
  { spec: "4#14-14.5", weightPerPiece: 14.25 },
  { spec: "5#16-16.5", weightPerPiece: 16.25 },
  { spec: "5#17-17.5", weightPerPiece: 17.25 },
  { spec: "5#18-18.5", weightPerPiece: 18.25 },
  { spec: "5#19-19.5", weightPerPiece: 19.25 },
  { spec: "5#20-20.5", weightPerPiece: 20.25 },
  { spec: "6.3#18-18.5", weightPerPiece: 18.25 },
  { spec: "6.3#19-19.5", weightPerPiece: 19.25 },
  { spec: "6.3#20-20.5", weightPerPiece: 20.25 },
  { spec: "6.3#21-21.5", weightPerPiece: 21.25 },
  { spec: "6.3#22-22.5", weightPerPiece: 22.25 },
  { spec: "6.3#23-23.5", weightPerPiece: 23.25 },
  { spec: "6.3#24-24.5", weightPerPiece: 24.25 },
  { spec: "6.3#25-25.5", weightPerPiece: 25.25 },
  { spec: "6.3#26-26.5", weightPerPiece: 26.25 },
  { spec: "6.3#27-27.5", weightPerPiece: 27.25 },
  { spec: "6.3#28-28.5", weightPerPiece: 28.25 },
  { spec: "6.3#29-29.5", weightPerPiece: 29.25 },
  { spec: "6.3#30-30.5", weightPerPiece: 30.25 },
  { spec: "6.3#31-31.5", weightPerPiece: 31.25 },
  { spec: "6.3#32-32.5", weightPerPiece: 32.25 },
];

export const channelSteelRows: SteelSectionFixedRow[] = [
  { spec: "5#5.4-5.8", weightPerPiece: 5.6 },
  ...buildContinuousRows("5", 19, 32),
  { spec: "6.3#6.6-7", weightPerPiece: 6.8 },
  ...buildContinuousRows("6.3", 18, 38),
  { spec: "8#8-8.5", weightPerPiece: 8.25 },
  ...buildContinuousRows("8", 20, 48),
  { spec: "10#10-10.5", weightPerPiece: 10.25 },
  ...buildContinuousRows("10", 19, 59),
  ...buildContinuousRows("12", 31, 70),
  ...buildHashRangeRows("12.6", [
    [66, 67],
    [67, 68],
    [70, 71],
  ]),
  ...buildContinuousRows("14", 44, 85),
  ...buildContinuousRows("16", 62, 95),
  ...buildHashRangeRows("18", [
    [80, 82],
    [82, 84],
    [84, 86],
    [86, 88],
    [88, 90],
    [90, 92],
    [92, 94],
    [94, 96],
    [96, 97],
    [98, 100],
    [100, 102],
    [102, 104],
    [104, 106],
    [106, 109],
    [109, 112],
    [110, 112],
    [111, 113],
  ]),
  ...buildHashRangeRows("20", [
    [82, 84],
    [84, 85],
    [86, 88],
    [90, 92],
    [92, 95],
    [94, 96],
    [95, 97],
    [97, 100],
    [98, 100],
    [100, 102],
    [102, 104],
    [103, 105],
    [105, 107],
    [106, 108],
    [107, 109],
    [108, 110],
    [109, 111],
    [110, 112],
    [111, 113],
    [112, 114],
    [113, 115],
    [114, 116],
    [116, 118],
    [117, 119],
    [119, 122],
    [122, 125],
    [123, 125],
  ]),
];

export const iBeamRows: SteelSectionFixedRow[] = [
  { spec: "10#50-51", weightPerPiece: 50.5 },
  { spec: "10#50-52", weightPerPiece: 51 },
  { spec: "10#54-56", weightPerPiece: 55 },
  { spec: "10#60-62", weightPerPiece: 61 },
  { spec: "12#60-61", weightPerPiece: 60.5 },
  { spec: "12#62-64", weightPerPiece: 63 },
  { spec: "12#66-68", weightPerPiece: 67 },
  { spec: "12#75-77", weightPerPiece: 76 },
  { spec: "14#72-73", weightPerPiece: 72.5 },
  { spec: "14#80-83", weightPerPiece: 81.5 },
  { spec: "14#81-83", weightPerPiece: 82 },
  { spec: "14#91-93", weightPerPiece: 92 },
  { spec: "16#98-100", weightPerPiece: 99 },
  { spec: "16#110-113", weightPerPiece: 111.5 },
  { spec: "16#111-113", weightPerPiece: 112 },
  { spec: "16#112-114", weightPerPiece: 113 },
  { spec: "18#116-119", weightPerPiece: 117.5 },
  { spec: "18#118-120", weightPerPiece: 119 },
  { spec: "18#130-133", weightPerPiece: 131.5 },
  { spec: "20#135-138", weightPerPiece: 136.5 },
  { spec: "20#151-153", weightPerPiece: 152 },
];

export const hBeamRows: SteelSectionFixedRow[] = [
  { spec: "100*50*5*7", weightPerPiece: 114.48 },
  { spec: "100*100*6*8", weightPerPiece: 206.4 },
  { spec: "125*60*6*8", weightPerPiece: 159.6 },
  { spec: "125*125*6.5*9", weightPerPiece: 285.6 },
  { spec: "148*100*6*9", weightPerPiece: 256.8 },
  { spec: "150*75*5*7", weightPerPiece: 171.6 },
  { spec: "150*100*6*9", weightPerPiece: 256.8 },
  { spec: "150*150*7*10", weightPerPiece: 381.6 },
  { spec: "175*90*5*8", weightPerPiece: 218.4 },
  { spec: "175*175*7.5*11", weightPerPiece: 484.8 },
  { spec: "194*150*6*9", weightPerPiece: 374.4 },
  { spec: "198*99*4.5*7", weightPerPiece: 222 },
  { spec: "200*100*5.5*8", weightPerPiece: 260.4 },
  { spec: "200*200*8*12", weightPerPiece: 606 },
  { spec: "244*175*7*11", weightPerPiece: 529.2 },
  { spec: "248*124*5*8", weightPerPiece: 309.6 },
  { spec: "250*125*6*9", weightPerPiece: 356.4 },
  { spec: "250*250*9*14", weightPerPiece: 868.8 },
  { spec: "294*200*8*12", weightPerPiece: 687.6 },
  { spec: "298*149*5.5*8", weightPerPiece: 391.2 },
  { spec: "300*150*6.5*9", weightPerPiece: 447.6 },
  { spec: "300*300*10*15", weightPerPiece: 1134 },
  { spec: "340*250*9*14", weightPerPiece: 956.4 },
  { spec: "346*174*6*9", weightPerPiece: 501.6 },
  { spec: "350*175*7*11", weightPerPiece: 600 },
  { spec: "350*350*12*19", weightPerPiece: 1644 },
  { spec: "390*300*10*16", weightPerPiece: 1284 },
  { spec: "396*199*7*11", weightPerPiece: 680.4 },
  { spec: "400*150*8*13", weightPerPiece: 669.6 },
  { spec: "400*200*8*13", weightPerPiece: 792 },
  { spec: "400*400*13*21", weightPerPiece: 2064 },
  { spec: "400*408*21*21", weightPerPiece: 2364 },
  { spec: "440*300*11*18", weightPerPiece: 1488 },
  { spec: "446*199*8*12", weightPerPiece: 800.4 },
  { spec: "450*200*9*14", weightPerPiece: 918 },
  { spec: "488*300*11*18", weightPerPiece: 1548 },
  { spec: "496*199*9*14", weightPerPiece: 954 },
  { spec: "500*200*10*16", weightPerPiece: 1075.2 },
  { spec: "550*200*10*16", weightPerPiece: 1116 },
  { spec: "550*300*11*18", weightPerPiece: 1608 },
  { spec: "582*300*12*17", weightPerPiece: 1644 },
  { spec: "588*300*12*20", weightPerPiece: 1812 },
  { spec: "596*199*10*15", weightPerPiece: 1141.2 },
  { spec: "600*200*11*17", weightPerPiece: 1272 },
  { spec: "630*200*15*20", weightPerPiece: 1464 },
  { spec: "650*300*13*20", weightPerPiece: 2052 },
  { spec: "700*300*13*24", weightPerPiece: 2220 },
  { spec: "750*300*13*24", weightPerPiece: 2292 },
  { spec: "800*300*14*26", weightPerPiece: 2520 },
  { spec: "900*300*16*28", weightPerPiece: 2916 },
];
