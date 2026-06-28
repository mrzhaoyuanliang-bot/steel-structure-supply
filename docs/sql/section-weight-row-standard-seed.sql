-- 标准型钢重量种子数据
-- 用途：让前台 /weights/weight-steel-section 的型号下拉优先从 section_weight_row 读取。
-- 说明：kgPerM 为理论米重；角钢/槽钢/工字钢按 6m 支重折算，H 型钢按 12m 支重折算。

INSERT INTO section_weight_row (kind, spec, alias, kgPerM, note, createdAt, updatedAt)
SELECT seed.kind, seed.spec, seed.alias, seed.kgPerM, seed.note, NOW(), NOW()
FROM (
  SELECT 'angle' AS kind, '2.5#4.5-5' AS spec, '2.5#' AS alias, 0.792 AS kgPerM, '标准角钢，6m 支重约 4.75kg' AS note
  UNION ALL SELECT 'angle', '2.5#5-5.5', '2.5#', 0.875, '标准角钢，6m 支重约 5.25kg'
  UNION ALL SELECT 'angle', '2.5#5.5-6', '2.5#', 0.958, '标准角钢，6m 支重约 5.75kg'
  UNION ALL SELECT 'angle', '2.5#6-6.5', '2.5#', 1.042, '标准角钢，6m 支重约 6.25kg'
  UNION ALL SELECT 'angle', '3#4-4.5', '3#', 0.708, '标准角钢，6m 支重约 4.25kg'
  UNION ALL SELECT 'angle', '3#5-5.5', '3#', 0.875, '标准角钢，6m 支重约 5.25kg'
  UNION ALL SELECT 'angle', '3#6-6.5', '3#', 1.042, '标准角钢，6m 支重约 6.25kg'
  UNION ALL SELECT 'angle', '3#6.5-7', '3#', 1.125, '标准角钢，6m 支重约 6.75kg'
  UNION ALL SELECT 'angle', '3#7-7.5', '3#', 1.208, '标准角钢，6m 支重约 7.25kg'
  UNION ALL SELECT 'angle', '3#7.5-8', '3#', 1.292, '标准角钢，6m 支重约 7.75kg'
  UNION ALL SELECT 'angle', '3#8-8.5', '3#', 1.375, '标准角钢，6m 支重约 8.25kg'
  UNION ALL SELECT 'angle', '3#9-9.5', '3#', 1.542, '标准角钢，6m 支重约 9.25kg'
  UNION ALL SELECT 'angle', '3#10-10.5', '3#', 1.708, '标准角钢，6m 支重约 10.25kg'
  UNION ALL SELECT 'angle', '4#8-8.5', '4#', 1.375, '标准角钢，6m 支重约 8.25kg'
  UNION ALL SELECT 'angle', '4#9-9.5', '4#', 1.542, '标准角钢，6m 支重约 9.25kg'
  UNION ALL SELECT 'angle', '4#10-10.5', '4#', 1.708, '标准角钢，6m 支重约 10.25kg'
  UNION ALL SELECT 'angle', '4#11-11.5', '4#', 1.875, '标准角钢，6m 支重约 11.25kg'
  UNION ALL SELECT 'angle', '4#12-12.5', '4#', 2.042, '标准角钢，6m 支重约 12.25kg'
  UNION ALL SELECT 'angle', '4#13-13.5', '4#', 2.208, '标准角钢，6m 支重约 13.25kg'
  UNION ALL SELECT 'angle', '4#14-14.5', '4#', 2.375, '标准角钢，6m 支重约 14.25kg'
  UNION ALL SELECT 'angle', '5#16-16.5', '5#', 2.708, '标准角钢，6m 支重约 16.25kg'
  UNION ALL SELECT 'angle', '5#17-17.5', '5#', 2.875, '标准角钢，6m 支重约 17.25kg'
  UNION ALL SELECT 'angle', '5#18-18.5', '5#', 3.042, '标准角钢，6m 支重约 18.25kg'
  UNION ALL SELECT 'angle', '5#19-19.5', '5#', 3.208, '标准角钢，6m 支重约 19.25kg'
  UNION ALL SELECT 'angle', '5#20-20.5', '5#', 3.375, '标准角钢，6m 支重约 20.25kg'
  UNION ALL SELECT 'angle', '6.3#18-18.5', '6.3#', 3.042, '标准角钢，6m 支重约 18.25kg'
  UNION ALL SELECT 'angle', '6.3#19-19.5', '6.3#', 3.208, '标准角钢，6m 支重约 19.25kg'
  UNION ALL SELECT 'angle', '6.3#20-20.5', '6.3#', 3.375, '标准角钢，6m 支重约 20.25kg'
  UNION ALL SELECT 'angle', '6.3#21-21.5', '6.3#', 3.542, '标准角钢，6m 支重约 21.25kg'
  UNION ALL SELECT 'angle', '6.3#22-22.5', '6.3#', 3.708, '标准角钢，6m 支重约 22.25kg'
  UNION ALL SELECT 'angle', '6.3#23-23.5', '6.3#', 3.875, '标准角钢，6m 支重约 23.25kg'
  UNION ALL SELECT 'angle', '6.3#24-24.5', '6.3#', 4.042, '标准角钢，6m 支重约 24.25kg'
  UNION ALL SELECT 'angle', '6.3#25-25.5', '6.3#', 4.208, '标准角钢，6m 支重约 25.25kg'
  UNION ALL SELECT 'angle', '6.3#26-26.5', '6.3#', 4.375, '标准角钢，6m 支重约 26.25kg'
  UNION ALL SELECT 'angle', '6.3#27-27.5', '6.3#', 4.542, '标准角钢，6m 支重约 27.25kg'
  UNION ALL SELECT 'angle', '6.3#28-28.5', '6.3#', 4.708, '标准角钢，6m 支重约 28.25kg'
  UNION ALL SELECT 'angle', '6.3#29-29.5', '6.3#', 4.875, '标准角钢，6m 支重约 29.25kg'
  UNION ALL SELECT 'angle', '6.3#30-30.5', '6.3#', 5.042, '标准角钢，6m 支重约 30.25kg'
  UNION ALL SELECT 'angle', '6.3#31-31.5', '6.3#', 5.208, '标准角钢，6m 支重约 31.25kg'
  UNION ALL SELECT 'angle', '6.3#32-32.5', '6.3#', 5.375, '标准角钢，6m 支重约 32.25kg'

  UNION ALL SELECT 'channel', '5#5.4-5.8', '5#', 0.933, '标准槽钢，6m 支重约 5.60kg'
  UNION ALL SELECT 'channel', '6.3#6.6-7', '6.3#', 1.133, '标准槽钢，6m 支重约 6.80kg'
  UNION ALL SELECT 'channel', '8#8-8.5', '8#', 1.375, '标准槽钢，6m 支重约 8.25kg'
  UNION ALL SELECT 'channel', '10#10-10.5', '10#', 1.708, '标准槽钢，6m 支重约 10.25kg'

  UNION ALL SELECT 'i', '10#50-51', '10#', 8.417, '标准工字钢，6m 支重约 50.50kg'
  UNION ALL SELECT 'i', '12#60-61', '12#', 10.083, '标准工字钢，6m 支重约 60.50kg'
  UNION ALL SELECT 'i', '14#72-73', '14#', 12.083, '标准工字钢，6m 支重约 72.50kg'

  UNION ALL SELECT 'h', '100*100*6*8', NULL, 17.200, '标准 H 型钢，12m 支重约 206.40kg'
  UNION ALL SELECT 'h', '150*100*6*9', NULL, 21.400, '标准 H 型钢，12m 支重约 256.80kg'
  UNION ALL SELECT 'h', '200*100*5.5*8', NULL, 21.700, '标准 H 型钢，12m 支重约 260.40kg'
  UNION ALL SELECT 'h', '200*200*8*12', NULL, 49.900, '标准 H 型钢，12m 支重约 598.80kg'
  UNION ALL SELECT 'h', '250*125*6*9', NULL, 29.700, '标准 H 型钢，12m 支重约 356.40kg'
  UNION ALL SELECT 'h', '300*150*6.5*9', NULL, 37.300, '标准 H 型钢，12m 支重约 447.60kg'
) AS seed
WHERE NOT EXISTS (
  SELECT 1
  FROM section_weight_row existing
  WHERE existing.kind = seed.kind
    AND existing.spec = seed.spec
);

-- 扩展型钢重量种子：补齐槽钢、工字钢、H 型钢常用规格。
-- 槽钢/工字钢规格里的数字区间按 6m 支重口径换算 kgPerM；H 型钢按标准 kg/m 维护。
INSERT INTO section_weight_row (kind, spec, alias, kgPerM, note, createdAt, updatedAt)
SELECT seed.kind, seed.spec, seed.alias, seed.kgPerM, seed.note, NOW(), NOW()
FROM (
  SELECT
    'channel' AS kind,
    CONCAT(cfg.model, '#', nums.n, '-', nums.n + 1) AS spec,
    CONCAT(cfg.model, '#') AS alias,
    ROUND((nums.n + (nums.n + 1)) / 2 / 6, 3) AS kgPerM,
    CONCAT('标准槽钢，6m 支重约 ', ROUND((nums.n + (nums.n + 1)) / 2, 2), 'kg') AS note
  FROM (
    SELECT 0 AS n UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4
    UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9
    UNION ALL SELECT 10 UNION ALL SELECT 11 UNION ALL SELECT 12 UNION ALL SELECT 13 UNION ALL SELECT 14
    UNION ALL SELECT 15 UNION ALL SELECT 16 UNION ALL SELECT 17 UNION ALL SELECT 18 UNION ALL SELECT 19
    UNION ALL SELECT 20 UNION ALL SELECT 21 UNION ALL SELECT 22 UNION ALL SELECT 23 UNION ALL SELECT 24
    UNION ALL SELECT 25 UNION ALL SELECT 26 UNION ALL SELECT 27 UNION ALL SELECT 28 UNION ALL SELECT 29
    UNION ALL SELECT 30 UNION ALL SELECT 31 UNION ALL SELECT 32 UNION ALL SELECT 33 UNION ALL SELECT 34
    UNION ALL SELECT 35 UNION ALL SELECT 36 UNION ALL SELECT 37 UNION ALL SELECT 38 UNION ALL SELECT 39
    UNION ALL SELECT 40 UNION ALL SELECT 41 UNION ALL SELECT 42 UNION ALL SELECT 43 UNION ALL SELECT 44
    UNION ALL SELECT 45 UNION ALL SELECT 46 UNION ALL SELECT 47 UNION ALL SELECT 48 UNION ALL SELECT 49
    UNION ALL SELECT 50 UNION ALL SELECT 51 UNION ALL SELECT 52 UNION ALL SELECT 53 UNION ALL SELECT 54
    UNION ALL SELECT 55 UNION ALL SELECT 56 UNION ALL SELECT 57 UNION ALL SELECT 58 UNION ALL SELECT 59
    UNION ALL SELECT 60 UNION ALL SELECT 61 UNION ALL SELECT 62 UNION ALL SELECT 63 UNION ALL SELECT 64
    UNION ALL SELECT 65 UNION ALL SELECT 66 UNION ALL SELECT 67 UNION ALL SELECT 68 UNION ALL SELECT 69
    UNION ALL SELECT 70 UNION ALL SELECT 71 UNION ALL SELECT 72 UNION ALL SELECT 73 UNION ALL SELECT 74
    UNION ALL SELECT 75 UNION ALL SELECT 76 UNION ALL SELECT 77 UNION ALL SELECT 78 UNION ALL SELECT 79
    UNION ALL SELECT 80 UNION ALL SELECT 81 UNION ALL SELECT 82 UNION ALL SELECT 83 UNION ALL SELECT 84
    UNION ALL SELECT 85 UNION ALL SELECT 86 UNION ALL SELECT 87 UNION ALL SELECT 88 UNION ALL SELECT 89
    UNION ALL SELECT 90 UNION ALL SELECT 91 UNION ALL SELECT 92 UNION ALL SELECT 93 UNION ALL SELECT 94
    UNION ALL SELECT 95 UNION ALL SELECT 96 UNION ALL SELECT 97 UNION ALL SELECT 98 UNION ALL SELECT 99
    UNION ALL SELECT 100 UNION ALL SELECT 101 UNION ALL SELECT 102 UNION ALL SELECT 103 UNION ALL SELECT 104
    UNION ALL SELECT 105 UNION ALL SELECT 106 UNION ALL SELECT 107 UNION ALL SELECT 108 UNION ALL SELECT 109
    UNION ALL SELECT 110 UNION ALL SELECT 111 UNION ALL SELECT 112 UNION ALL SELECT 113 UNION ALL SELECT 114
    UNION ALL SELECT 115 UNION ALL SELECT 116 UNION ALL SELECT 117 UNION ALL SELECT 118 UNION ALL SELECT 119
    UNION ALL SELECT 120 UNION ALL SELECT 121 UNION ALL SELECT 122 UNION ALL SELECT 123 UNION ALL SELECT 124
  ) AS nums
  JOIN (
    SELECT '5' AS model, 19 AS startN, 32 AS endN
    UNION ALL SELECT '6.3', 18, 38
    UNION ALL SELECT '8', 20, 48
    UNION ALL SELECT '10', 19, 59
    UNION ALL SELECT '12', 31, 70
    UNION ALL SELECT '14', 44, 85
    UNION ALL SELECT '16', 62, 95
  ) AS cfg ON nums.n >= cfg.startN AND nums.n < cfg.endN

  UNION ALL SELECT 'channel', '12.6#66-67', '12.6#', 11.083, '标准槽钢，6m 支重约 66.50kg'
  UNION ALL SELECT 'channel', '12.6#67-68', '12.6#', 11.250, '标准槽钢，6m 支重约 67.50kg'
  UNION ALL SELECT 'channel', '12.6#70-71', '12.6#', 11.750, '标准槽钢，6m 支重约 70.50kg'
  UNION ALL SELECT 'channel', '18#80-82', '18#', 13.500, '标准槽钢，6m 支重约 81.00kg'
  UNION ALL SELECT 'channel', '18#82-84', '18#', 13.833, '标准槽钢，6m 支重约 83.00kg'
  UNION ALL SELECT 'channel', '18#84-86', '18#', 14.167, '标准槽钢，6m 支重约 85.00kg'
  UNION ALL SELECT 'channel', '18#86-88', '18#', 14.500, '标准槽钢，6m 支重约 87.00kg'
  UNION ALL SELECT 'channel', '18#88-90', '18#', 14.833, '标准槽钢，6m 支重约 89.00kg'
  UNION ALL SELECT 'channel', '18#90-92', '18#', 15.167, '标准槽钢，6m 支重约 91.00kg'
  UNION ALL SELECT 'channel', '18#92-94', '18#', 15.500, '标准槽钢，6m 支重约 93.00kg'
  UNION ALL SELECT 'channel', '18#94-96', '18#', 15.833, '标准槽钢，6m 支重约 95.00kg'
  UNION ALL SELECT 'channel', '18#96-97', '18#', 16.083, '标准槽钢，6m 支重约 96.50kg'
  UNION ALL SELECT 'channel', '18#98-100', '18#', 16.500, '标准槽钢，6m 支重约 99.00kg'
  UNION ALL SELECT 'channel', '18#100-102', '18#', 16.833, '标准槽钢，6m 支重约 101.00kg'
  UNION ALL SELECT 'channel', '18#102-104', '18#', 17.167, '标准槽钢，6m 支重约 103.00kg'
  UNION ALL SELECT 'channel', '18#104-106', '18#', 17.500, '标准槽钢，6m 支重约 105.00kg'
  UNION ALL SELECT 'channel', '18#106-109', '18#', 17.917, '标准槽钢，6m 支重约 107.50kg'
  UNION ALL SELECT 'channel', '18#109-112', '18#', 18.417, '标准槽钢，6m 支重约 110.50kg'
  UNION ALL SELECT 'channel', '18#110-112', '18#', 18.500, '标准槽钢，6m 支重约 111.00kg'
  UNION ALL SELECT 'channel', '18#111-113', '18#', 18.667, '标准槽钢，6m 支重约 112.00kg'
  UNION ALL SELECT 'channel', '20#82-84', '20#', 13.833, '标准槽钢，6m 支重约 83.00kg'
  UNION ALL SELECT 'channel', '20#84-85', '20#', 14.083, '标准槽钢，6m 支重约 84.50kg'
  UNION ALL SELECT 'channel', '20#86-88', '20#', 14.500, '标准槽钢，6m 支重约 87.00kg'
  UNION ALL SELECT 'channel', '20#90-92', '20#', 15.167, '标准槽钢，6m 支重约 91.00kg'
  UNION ALL SELECT 'channel', '20#92-95', '20#', 15.583, '标准槽钢，6m 支重约 93.50kg'
  UNION ALL SELECT 'channel', '20#94-96', '20#', 15.833, '标准槽钢，6m 支重约 95.00kg'
  UNION ALL SELECT 'channel', '20#95-97', '20#', 16.000, '标准槽钢，6m 支重约 96.00kg'
  UNION ALL SELECT 'channel', '20#97-100', '20#', 16.417, '标准槽钢，6m 支重约 98.50kg'
  UNION ALL SELECT 'channel', '20#98-100', '20#', 16.500, '标准槽钢，6m 支重约 99.00kg'
  UNION ALL SELECT 'channel', '20#100-102', '20#', 16.833, '标准槽钢，6m 支重约 101.00kg'
  UNION ALL SELECT 'channel', '20#102-104', '20#', 17.167, '标准槽钢，6m 支重约 103.00kg'
  UNION ALL SELECT 'channel', '20#103-105', '20#', 17.333, '标准槽钢，6m 支重约 104.00kg'
  UNION ALL SELECT 'channel', '20#105-107', '20#', 17.667, '标准槽钢，6m 支重约 106.00kg'
  UNION ALL SELECT 'channel', '20#106-108', '20#', 17.833, '标准槽钢，6m 支重约 107.00kg'
  UNION ALL SELECT 'channel', '20#107-109', '20#', 18.000, '标准槽钢，6m 支重约 108.00kg'
  UNION ALL SELECT 'channel', '20#108-110', '20#', 18.167, '标准槽钢，6m 支重约 109.00kg'
  UNION ALL SELECT 'channel', '20#109-111', '20#', 18.333, '标准槽钢，6m 支重约 110.00kg'
  UNION ALL SELECT 'channel', '20#110-112', '20#', 18.500, '标准槽钢，6m 支重约 111.00kg'
  UNION ALL SELECT 'channel', '20#111-113', '20#', 18.667, '标准槽钢，6m 支重约 112.00kg'
  UNION ALL SELECT 'channel', '20#112-114', '20#', 18.833, '标准槽钢，6m 支重约 113.00kg'
  UNION ALL SELECT 'channel', '20#113-115', '20#', 19.000, '标准槽钢，6m 支重约 114.00kg'
  UNION ALL SELECT 'channel', '20#114-116', '20#', 19.167, '标准槽钢，6m 支重约 115.00kg'
  UNION ALL SELECT 'channel', '20#116-118', '20#', 19.500, '标准槽钢，6m 支重约 117.00kg'
  UNION ALL SELECT 'channel', '20#117-119', '20#', 19.667, '标准槽钢，6m 支重约 118.00kg'
  UNION ALL SELECT 'channel', '20#119-122', '20#', 20.083, '标准槽钢，6m 支重约 120.50kg'
  UNION ALL SELECT 'channel', '20#122-125', '20#', 20.583, '标准槽钢，6m 支重约 123.50kg'
  UNION ALL SELECT 'channel', '20#123-125', '20#', 20.667, '标准槽钢，6m 支重约 124.00kg'

  UNION ALL SELECT 'i', '10#50-52', '10#', 8.500, '标准工字钢，6m 支重约 51.00kg'
  UNION ALL SELECT 'i', '10#54-56', '10#', 9.167, '标准工字钢，6m 支重约 55.00kg'
  UNION ALL SELECT 'i', '10#60-62', '10#', 10.167, '标准工字钢，6m 支重约 61.00kg'
  UNION ALL SELECT 'i', '12#62-64', '12#', 10.500, '标准工字钢，6m 支重约 63.00kg'
  UNION ALL SELECT 'i', '12#66-68', '12#', 11.167, '标准工字钢，6m 支重约 67.00kg'
  UNION ALL SELECT 'i', '12#75-77', '12#', 12.667, '标准工字钢，6m 支重约 76.00kg'
  UNION ALL SELECT 'i', '14#80-83', '14#', 13.583, '标准工字钢，6m 支重约 81.50kg'
  UNION ALL SELECT 'i', '14#81-83', '14#', 13.667, '标准工字钢，6m 支重约 82.00kg'
  UNION ALL SELECT 'i', '14#91-93', '14#', 15.333, '标准工字钢，6m 支重约 92.00kg'
  UNION ALL SELECT 'i', '16#98-100', '16#', 16.500, '标准工字钢，6m 支重约 99.00kg'
  UNION ALL SELECT 'i', '16#110-113', '16#', 18.583, '标准工字钢，6m 支重约 111.50kg'
  UNION ALL SELECT 'i', '16#111-113', '16#', 18.667, '标准工字钢，6m 支重约 112.00kg'
  UNION ALL SELECT 'i', '16#112-114', '16#', 18.833, '标准工字钢，6m 支重约 113.00kg'
  UNION ALL SELECT 'i', '18#116-119', '18#', 19.583, '标准工字钢，6m 支重约 117.50kg'
  UNION ALL SELECT 'i', '18#118-120', '18#', 19.833, '标准工字钢，6m 支重约 119.00kg'
  UNION ALL SELECT 'i', '18#130-133', '18#', 21.917, '标准工字钢，6m 支重约 131.50kg'
  UNION ALL SELECT 'i', '20#135-138', '20#', 22.750, '标准工字钢，6m 支重约 136.50kg'
  UNION ALL SELECT 'i', '20#151-153', '20#', 25.333, '标准工字钢，6m 支重约 152.00kg'

  UNION ALL SELECT 'h', '100*50*5*7', NULL, 9.540, '标准 H 型钢，12m 支重约 114.48kg'
  UNION ALL SELECT 'h', '125*60*6*8', NULL, 13.300, '标准 H 型钢，12m 支重约 159.60kg'
  UNION ALL SELECT 'h', '125*125*6.5*9', NULL, 23.800, '标准 H 型钢，12m 支重约 285.60kg'
  UNION ALL SELECT 'h', '148*100*6*9', NULL, 21.400, '标准 H 型钢，12m 支重约 256.80kg'
  UNION ALL SELECT 'h', '150*75*5*7', NULL, 14.300, '标准 H 型钢，12m 支重约 171.60kg'
  UNION ALL SELECT 'h', '150*150*7*10', NULL, 31.800, '标准 H 型钢，12m 支重约 381.60kg'
  UNION ALL SELECT 'h', '175*90*5*8', NULL, 18.200, '标准 H 型钢，12m 支重约 218.40kg'
  UNION ALL SELECT 'h', '175*175*7.5*11', NULL, 40.400, '标准 H 型钢，12m 支重约 484.80kg'
  UNION ALL SELECT 'h', '194*150*6*9', NULL, 31.200, '标准 H 型钢，12m 支重约 374.40kg'
  UNION ALL SELECT 'h', '198*99*4.5*7', NULL, 18.500, '标准 H 型钢，12m 支重约 222.00kg'
  UNION ALL SELECT 'h', '244*175*7*11', NULL, 44.100, '标准 H 型钢，12m 支重约 529.20kg'
  UNION ALL SELECT 'h', '248*124*5*8', NULL, 25.800, '标准 H 型钢，12m 支重约 309.60kg'
  UNION ALL SELECT 'h', '250*250*9*14', NULL, 72.400, '标准 H 型钢，12m 支重约 868.80kg'
  UNION ALL SELECT 'h', '294*200*8*12', NULL, 57.300, '标准 H 型钢，12m 支重约 687.60kg'
  UNION ALL SELECT 'h', '298*149*5.5*8', NULL, 32.600, '标准 H 型钢，12m 支重约 391.20kg'
  UNION ALL SELECT 'h', '300*300*10*15', NULL, 94.500, '标准 H 型钢，12m 支重约 1134.00kg'
  UNION ALL SELECT 'h', '340*250*9*14', NULL, 79.700, '标准 H 型钢，12m 支重约 956.40kg'
  UNION ALL SELECT 'h', '346*174*6*9', NULL, 41.800, '标准 H 型钢，12m 支重约 501.60kg'
  UNION ALL SELECT 'h', '350*175*7*11', NULL, 50.000, '标准 H 型钢，12m 支重约 600.00kg'
  UNION ALL SELECT 'h', '350*350*12*19', NULL, 137.000, '标准 H 型钢，12m 支重约 1644.00kg'
  UNION ALL SELECT 'h', '390*300*10*16', NULL, 107.000, '标准 H 型钢，12m 支重约 1284.00kg'
  UNION ALL SELECT 'h', '396*199*7*11', NULL, 56.700, '标准 H 型钢，12m 支重约 680.40kg'
  UNION ALL SELECT 'h', '400*150*8*13', NULL, 55.800, '标准 H 型钢，12m 支重约 669.60kg'
  UNION ALL SELECT 'h', '400*200*8*13', NULL, 66.000, '标准 H 型钢，12m 支重约 792.00kg'
  UNION ALL SELECT 'h', '400*400*13*21', NULL, 172.000, '标准 H 型钢，12m 支重约 2064.00kg'
  UNION ALL SELECT 'h', '400*408*21*21', NULL, 197.000, '标准 H 型钢，12m 支重约 2364.00kg'
  UNION ALL SELECT 'h', '440*300*11*18', NULL, 124.000, '标准 H 型钢，12m 支重约 1488.00kg'
  UNION ALL SELECT 'h', '446*199*8*12', NULL, 66.700, '标准 H 型钢，12m 支重约 800.40kg'
  UNION ALL SELECT 'h', '450*200*9*14', NULL, 76.500, '标准 H 型钢，12m 支重约 918.00kg'
  UNION ALL SELECT 'h', '488*300*11*18', NULL, 129.000, '标准 H 型钢，12m 支重约 1548.00kg'
  UNION ALL SELECT 'h', '496*199*9*14', NULL, 79.500, '标准 H 型钢，12m 支重约 954.00kg'
  UNION ALL SELECT 'h', '500*200*10*16', NULL, 89.600, '标准 H 型钢，12m 支重约 1075.20kg'
  UNION ALL SELECT 'h', '550*200*10*16', NULL, 93.000, '标准 H 型钢，12m 支重约 1116.00kg'
  UNION ALL SELECT 'h', '550*300*11*18', NULL, 134.000, '标准 H 型钢，12m 支重约 1608.00kg'
  UNION ALL SELECT 'h', '582*300*12*17', NULL, 137.000, '标准 H 型钢，12m 支重约 1644.00kg'
  UNION ALL SELECT 'h', '588*300*12*20', NULL, 151.000, '标准 H 型钢，12m 支重约 1812.00kg'
  UNION ALL SELECT 'h', '596*199*10*15', NULL, 95.100, '标准 H 型钢，12m 支重约 1141.20kg'
  UNION ALL SELECT 'h', '600*200*11*17', NULL, 106.000, '标准 H 型钢，12m 支重约 1272.00kg'
  UNION ALL SELECT 'h', '630*200*15*20', NULL, 122.000, '标准 H 型钢，12m 支重约 1464.00kg'
  UNION ALL SELECT 'h', '650*300*13*20', NULL, 171.000, '标准 H 型钢，12m 支重约 2052.00kg'
  UNION ALL SELECT 'h', '700*300*13*24', NULL, 185.000, '标准 H 型钢，12m 支重约 2220.00kg'
  UNION ALL SELECT 'h', '750*300*13*24', NULL, 191.000, '标准 H 型钢，12m 支重约 2292.00kg'
  UNION ALL SELECT 'h', '800*300*14*26', NULL, 210.000, '标准 H 型钢，12m 支重约 2520.00kg'
  UNION ALL SELECT 'h', '900*300*16*28', NULL, 243.000, '标准 H 型钢，12m 支重约 2916.00kg'
) AS seed
WHERE NOT EXISTS (
  SELECT 1
  FROM section_weight_row existing
  WHERE existing.kind = seed.kind
    AND existing.spec = seed.spec
);
