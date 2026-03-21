#!/usr/bin/env python3
# scripts/baidu-leads/search_pois.py

from __future__ import annotations

import argparse
import hashlib
from os import getenv
import sys
import time
import urllib.parse
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Iterable

import pandas as pd
import requests
from dotenv import load_dotenv


API_HOST = "http://api.map.baidu.com"
API_PATH = "/place/v2/search"
API_DETAIL_PATH = "/place/v2/detail"
SOURCE_NAME = "百度地图POI搜索"
DEFAULT_QUERY = "钢结构"
DEFAULT_REGION = "衡水市"
DEFAULT_PAGE_SIZE = 20
DEFAULT_MAX_PAGES = 20
REQUEST_TIMEOUT = 15
REQUEST_INTERVAL_SECONDS = 0.2
OUTPUT_COLUMNS = [
    "name",
    "address",
    "lat",
    "lng",
    "uid",
    "telephone",
    "province",
    "city",
    "area",
    "query",
    "region",
    "fetched_at",
    "source",
]


@dataclass(frozen=True)
class SearchConfig:
    query: str
    region: str
    page_size: int
    max_pages: int
    output: str = "json"


def project_root() -> Path:
    return Path(__file__).resolve().parents[2]


def get_baidu_leads_output_dir() -> Path:
    custom_dir = (getenv("BAIDU_LEADS_OUTPUT_DIR") or "").strip()
    if custom_dir:
        return Path(custom_dir).expanduser().resolve()
    return (Path.home() / "Desktop" / "百度采集客户").resolve()


def ensure_baidu_leads_output_dir() -> Path:
    output_dir = get_baidu_leads_output_dir()
    output_dir.mkdir(parents=True, exist_ok=True)
    return output_dir


def db_file_path() -> Path:
    return get_baidu_leads_output_dir() / "steel_company_db.xlsx"


def new_file_path(now: datetime) -> Path:
    return get_baidu_leads_output_dir() / f"new_companies_{now.strftime('%Y-%m-%d')}.xlsx"


def load_env() -> tuple[str, str]:
    load_dotenv(project_root() / ".env")
    ak = (getenv("BAIDU_MAP_AK") or "").strip()
    sk = (getenv("BAIDU_MAP_SK") or "").strip()
    if not ak or not sk:
        raise RuntimeError("缺少 BAIDU_MAP_AK 或 BAIDU_MAP_SK，请先在项目根 .env 中配置。")
    return ak, sk


def build_signed_url(config: SearchConfig, page_num: int, ak: str, sk: str) -> str:
    query_str = (
        f"{API_PATH}?query={urllib.parse.quote(config.query)}"
        f"&region={urllib.parse.quote(config.region)}"
        f"&output={config.output}"
        f"&ak={ak}"
        f"&page_size={config.page_size}"
        f"&page_num={page_num}"
    )
    raw_str = query_str + sk
    sn = hashlib.md5(urllib.parse.quote_plus(raw_str).encode("utf-8")).hexdigest()
    return f"{API_HOST}{query_str}&sn={sn}"


def build_signed_detail_url(uid: str, ak: str, sk: str) -> str:
    query_str = (
        f"{API_DETAIL_PATH}?uid={urllib.parse.quote(uid)}"
        f"&output=json"
        f"&scope=2"
        f"&ak={ak}"
    )
    raw_str = query_str + sk
    sn = hashlib.md5(urllib.parse.quote_plus(raw_str).encode("utf-8")).hexdigest()
    return f"{API_HOST}{query_str}&sn={sn}"


def fetch_page(config: SearchConfig, page_num: int, ak: str, sk: str) -> list[dict]:
    url = build_signed_url(config, page_num, ak, sk)
    response = requests.get(url, timeout=REQUEST_TIMEOUT)
    response.raise_for_status()
    payload = response.json()

    status = payload.get("status")
    results = payload.get("results") or []
    if status != 0:
        message = payload.get("message") or "未知错误"
        raise RuntimeError(f"百度地图接口返回异常，status={status}，message={message}")
    if not isinstance(results, list):
        raise RuntimeError("百度地图接口 results 格式异常。")
    return results


def fetch_telephone(uid: str, ak: str, sk: str) -> str:
    if not uid:
        return ""

    url = build_signed_detail_url(uid, ak, sk)
    response = requests.get(url, timeout=REQUEST_TIMEOUT)
    response.raise_for_status()
    payload = response.json()

    status = payload.get("status")
    if status != 0:
        message = payload.get("message") or "未知错误"
        raise RuntimeError(f"百度地图详情接口返回异常，status={status}，message={message}")

    result = payload.get("result") or {}
    return str(result.get("telephone") or "").strip()


def normalize_cell(value: object) -> str:
    return str(value or "").strip().casefold()


def build_dedupe_key(name: object, address: object) -> str:
    return f"{normalize_cell(name)}__{normalize_cell(address)}"


def standardize_columns(df: pd.DataFrame) -> pd.DataFrame:
    normalized = df.copy()
    for column in OUTPUT_COLUMNS:
        if column not in normalized.columns:
            normalized[column] = ""
    return normalized.loc[:, OUTPUT_COLUMNS]


def load_existing_db(path: Path) -> pd.DataFrame:
    if not path.exists():
        return pd.DataFrame(columns=OUTPUT_COLUMNS)
    existing = pd.read_excel(path)
    return standardize_columns(existing)


def transform_results(
    items: Iterable[dict], config: SearchConfig, fetched_at: str, ak: str, sk: str
) -> list[dict]:
    rows: list[dict] = []
    telephone_cache: dict[str, str] = {}
    for item in items:
        location = item.get("location") or {}
        uid = str(item.get("uid") or "").strip()
        if uid not in telephone_cache:
            try:
                telephone_cache[uid] = fetch_telephone(uid, ak, sk) if uid else ""
            except requests.RequestException as exc:
                print(f"[WARN] 电话补充请求失败，uid={uid}，原因：{exc}")
                telephone_cache[uid] = ""
            except RuntimeError as exc:
                print(f"[WARN] 电话补充失败，uid={uid}，原因：{exc}")
                telephone_cache[uid] = ""
            time.sleep(REQUEST_INTERVAL_SECONDS)

        rows.append(
            {
                "name": item.get("name", ""),
                "address": item.get("address", ""),
                "lat": location.get("lat"),
                "lng": location.get("lng"),
                "uid": uid,
                "telephone": telephone_cache.get(uid, ""),
                "province": item.get("province", ""),
                "city": item.get("city", ""),
                "area": item.get("area", ""),
                "query": config.query,
                "region": config.region,
                "fetched_at": fetched_at,
                "source": SOURCE_NAME,
            }
        )
    return rows


def collect_pois(config: SearchConfig, ak: str, sk: str) -> pd.DataFrame:
    all_rows: list[dict] = []
    fetched_at = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    for page_num in range(config.max_pages):
        try:
            items = fetch_page(config, page_num, ak, sk)
        except requests.RequestException as exc:
            print(f"[ERROR] 第 {page_num + 1} 页请求失败：{exc}")
            break
        except RuntimeError as exc:
            print(f"[WARN] 第 {page_num + 1} 页停止抓取：{exc}")
            break

        if not items:
            print(f"[INFO] 第 {page_num + 1} 页无结果，停止抓取。")
            break

        all_rows.extend(transform_results(items, config, fetched_at, ak, sk))
        print(f"[INFO] 已抓取第 {page_num + 1} 页，累计 {len(all_rows)} 条。")
        time.sleep(REQUEST_INTERVAL_SECONDS)

    if not all_rows:
        return pd.DataFrame(columns=OUTPUT_COLUMNS)

    current_df = pd.DataFrame(all_rows)
    current_df = standardize_columns(current_df)
    return current_df.drop_duplicates(subset=["name", "address"], keep="first").reset_index(
        drop=True
    )


def split_new_rows(existing_df: pd.DataFrame, current_df: pd.DataFrame) -> pd.DataFrame:
    existing_keys = {
        build_dedupe_key(row["name"], row["address"])
        for _, row in existing_df.loc[:, ["name", "address"]].fillna("").iterrows()
    }
    mask = current_df.apply(
        lambda row: build_dedupe_key(row["name"], row["address"]) not in existing_keys,
        axis=1,
    )
    return current_df.loc[mask].reset_index(drop=True)


def merge_database(existing_df: pd.DataFrame, current_df: pd.DataFrame) -> pd.DataFrame:
    if existing_df.empty:
        combined_df = current_df.copy()
    elif current_df.empty:
        combined_df = existing_df.copy()
    else:
        combined_df = pd.concat([existing_df, current_df], ignore_index=True)
    combined_df = standardize_columns(combined_df)
    return combined_df.drop_duplicates(subset=["name", "address"], keep="first").reset_index(
        drop=True
    )


def save_results(existing_df: pd.DataFrame, current_df: pd.DataFrame, now: datetime) -> tuple[Path, Path]:
    output_root = ensure_baidu_leads_output_dir()

    combined_df = merge_database(existing_df, current_df)
    new_df = split_new_rows(existing_df, current_df)

    db_path = output_root / "steel_company_db.xlsx"
    new_path = output_root / f"new_companies_{now.strftime('%Y-%m-%d')}.xlsx"

    combined_df.to_excel(db_path, index=False)
    if not new_df.empty:
        new_df.to_excel(new_path, index=False)
    elif new_path.exists():
        new_path.unlink()

    print(f"[INFO] 累计库已更新：{db_path}")
    print(f"[INFO] 累计企业数：{len(combined_df)}")
    if new_df.empty:
        print("[INFO] 本次无新增企业。")
    else:
        print(f"[INFO] 本次新增 {len(new_df)} 条：{new_path}")

    return db_path, new_path


def parse_csv_values(raw: str) -> list[str]:
    return [item.strip() for item in raw.split(",") if item.strip()]


def parse_args() -> tuple[list[str], list[str], int, int]:
    parser = argparse.ArgumentParser(description="百度地图企业 POI 搜索并导出 Excel。")
    parser.add_argument("--query", default=DEFAULT_QUERY, help="搜索关键词，默认：钢结构")
    parser.add_argument("--region", default=DEFAULT_REGION, help="搜索城市/区域，默认：衡水市")
    parser.add_argument("--queries", default="", help="多个关键词，逗号分隔")
    parser.add_argument("--regions", default="", help="多个城市/区域，逗号分隔")
    parser.add_argument(
        "--page-size",
        type=int,
        default=DEFAULT_PAGE_SIZE,
        help="每页条数，默认 20",
    )
    parser.add_argument(
        "--max-pages",
        type=int,
        default=DEFAULT_MAX_PAGES,
        help="最大抓取页数，默认 20",
    )
    args = parser.parse_args()

    if args.page_size <= 0 or args.page_size > 20:
        raise SystemExit("page-size 必须在 1 到 20 之间。")
    if args.max_pages <= 0:
        raise SystemExit("max-pages 必须大于 0。")

    queries = parse_csv_values(args.queries) or [args.query.strip()]
    regions = parse_csv_values(args.regions) or [args.region.strip()]
    return queries, regions, args.page_size, args.max_pages


def main() -> int:
    try:
        queries, regions, page_size, max_pages = parse_args()
        ak, sk = load_env()
        existing_df = load_existing_db(db_file_path())
        current_frames: list[pd.DataFrame] = []

        for query in queries:
            for region in regions:
                print(f"[INFO] 正在采集：{query} - {region}")
                config = SearchConfig(
                    query=query,
                    region=region,
                    page_size=page_size,
                    max_pages=max_pages,
                )
                batch_df = collect_pois(config, ak, sk)
                if not batch_df.empty:
                    current_frames.append(batch_df)
                running_total = sum(len(frame) for frame in current_frames)
                print(f"[INFO] 当前累计：{running_total} 条")

        valid_frames = [
            frame for frame in current_frames if not frame.empty and not frame.dropna(how="all").empty
        ]

        if valid_frames:
            current_df = pd.concat(valid_frames, ignore_index=True)
            current_df = standardize_columns(current_df)
            current_df = current_df.drop_duplicates(
                subset=["name", "address"], keep="first"
            ).reset_index(drop=True)
        else:
            current_df = pd.DataFrame(columns=OUTPUT_COLUMNS)

        if current_df.empty:
            print("[INFO] 本次未采集到任何企业，未生成新增文件。")
            return 0

        save_results(existing_df, current_df, datetime.now())
        return 0
    except KeyboardInterrupt:
        print("\n[WARN] 用户中断执行。")
        return 130
    except Exception as exc:
        print(f"[ERROR] 执行失败：{exc}")
        return 1


if __name__ == "__main__":
    sys.exit(main())
