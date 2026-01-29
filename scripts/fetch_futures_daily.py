# scripts/fetch_futures_daily.py
import json
import sys

def main():
    try:
        symbol = (sys.argv[1] if len(sys.argv) > 1 else "").strip()
        limit = int(sys.argv[2]) if len(sys.argv) > 2 else 180

        if not symbol:
            raise ValueError("symbol is required")

        import akshare as ak

        df = ak.futures_zh_daily_sina(symbol=symbol)  #  [oai_citation:1‡AKShare](https://akshare.akfamily.xyz/_sources/data/futures/futures.md.txt)
        if df is None or df.empty:
            print(json.dumps({"symbol": symbol, "data": []}, ensure_ascii=False))
            return

        # 只取最近 N 条
        df = df.tail(limit)

        data = []
        for _, r in df.iterrows():
            data.append({
                "date": str(r["date"]),
                "open": float(r["open"]) if r["open"] == r["open"] else None,
                "high": float(r["high"]) if r["high"] == r["high"] else None,
                "low": float(r["low"]) if r["low"] == r["low"] else None,
                "close": float(r["close"]) if r["close"] == r["close"] else None,
                "volume": int(r["volume"]) if r["volume"] == r["volume"] else None,
            })

        print(json.dumps({"symbol": symbol, "data": data}, ensure_ascii=False))
    except Exception as e:
        print(json.dumps({"error": str(e)}, ensure_ascii=False))

if __name__ == "__main__":
    main()