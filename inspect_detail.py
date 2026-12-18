import requests
from bs4 import BeautifulSoup

HEADERS = {"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15"}
LIST_URL = "https://hymn.pct.org.tw/HymnList.aspx?strVID=6"
SAMPLE_URL = "https://hymn.pct.org.tw/Hymn.aspx?PID=P2011040800001"

# 1. 檢查列表頁是否有分頁或 postback 連結
r_list = requests.get(LIST_URL, headers=HEADERS, timeout=15)
r_list.encoding = "utf-8"
s_list = BeautifulSoup(r_list.text, "html.parser")
print("=== 列表頁分頁 / 翻頁相關連結或按鈕 ===")
for el in s_list.find_all(["a", "input", "button"]):
    txt = (el.get_text(" ", strip=True) or el.get("value") or "")
    href = el.get("href") or el.get("onclick") or ""
    if any(k in txt + href for k in ["頁", "Page", "Next", "下一", "strVID", "2", "3"]):
        print(f"tag={el.name} | text={txt[:20]} | href/onclick={str(href)[:70]}")

# 2. 檢查內頁是否有 iframe、script 或主要內容區塊
r_det = requests.get(SAMPLE_URL, headers=HEADERS, timeout=15)
r_det.encoding = "utf-8"
s_det = BeautifulSoup(r_det.text, "html.parser")

print("\n=== 內頁 iframe 清單 ===")
iframes = s_det.find_all("iframe")
print("iframe 數量:", len(iframes))
for f in iframes:
    print("  iframe src:", f.get("src"))

print("\n=== 內頁 HTML 原始碼前 120 行（觀察結構）===")
raw_lines = r_det.text.splitlines()
print("\n".join(raw_lines[:120]))
