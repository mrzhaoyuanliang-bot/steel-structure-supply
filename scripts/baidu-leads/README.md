# 百度地图企业线索采集脚本

这个目录提供一个独立 Python 脚本，用百度地图 `place/v2/search` 搜索企业 POI，并导出 Excel。

## 文件结构

```text
scripts/baidu-leads/
  search_pois.py
  README.md
~/Desktop/百度采集客户/
  steel_company_db.xlsx
  new_companies_YYYY-MM-DD.xlsx
```

## 依赖安装

建议使用 Python 3.10+。

```bash
python3 -m pip install requests pandas openpyxl python-dotenv
```

## `.env` 配置

在项目根目录 `.env` 中添加：

```env
BAIDU_MAP_AK=你的百度地图AK
BAIDU_MAP_SK=你的百度地图SK
```

脚本会自动读取项目根 `.env`。如果缺少任一变量，会直接报错退出。

## 运行方式

在项目根目录执行：

```bash
python3 scripts/baidu-leads/search_pois.py
```

也可以覆盖默认参数：

```bash
python3 scripts/baidu-leads/search_pois.py --query "钢结构" --region "衡水市" --page-size 20 --max-pages 20
```

也支持批量参数，两个参数都使用英文逗号分隔：

```bash
python3 scripts/baidu-leads/search_pois.py --queries "钢结构,方矩管,镀锌管" --regions "衡水市,沧州市,天津市"
```

如果未传 `--queries` / `--regions`，脚本会继续使用单个 `--query` / `--region` 的默认逻辑。

## 默认参数

脚本默认值与旧脚本保持一致：

- `query`: `钢结构`
- `region`: `衡水市`
- `page-size`: `20`
- `max-pages`: `20`

批量参数补充：

- `--queries`：多个关键词，使用英文逗号分隔
- `--regions`：多个城市/区域，使用英文逗号分隔

如果需要调整，优先通过命令行参数传入，不需要改代码。

## 输出说明

脚本运行后会默认写出两个结果到桌面目录 `~/Desktop/百度采集客户`：

1. 累计数据库：`~/Desktop/百度采集客户/steel_company_db.xlsx`
2. 本次新增文件：`~/Desktop/百度采集客户/new_companies_YYYY-MM-DD.xlsx`

脚本会自动创建该目录。

如果你想临时改到别的位置，可以在运行前设置环境变量：

```bash
export BAIDU_LEADS_OUTPUT_DIR="~/Desktop/百度采集客户"
python3 scripts/baidu-leads/search_pois.py
```

输出字段固定为：

- `name`
- `address`
- `lat`
- `lng`
- `uid`
- `province`
- `city`
- `area`
- `query`
- `region`
- `fetched_at`
- `source`

其中 `source` 固定为：`百度地图POI搜索`

## 去重规则

- 默认按 `name + address` 去重
- 累计库与本次新增文件使用同一套字段结构
- 不使用 `merge` 生成 `_x / _y` 脏列

## 日志说明

脚本会输出基础日志：

- 当前页抓取进度
- 接口异常或无结果提示
- 累计库更新结果
- 本次新增文件是否生成

不会打印 AK / SK。
