from urllib.parse import urljoin
import requests
from bs4 import BeautifulSoup

BASE_URL = "https://hymn.pct.org.tw/"
LIST_URL = f"{BASE_URL}HymnList.aspx?strVID=6"
HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15"
    )
}

res = requests.get(LIST_URL, headers=HEADERS, timeout=15)
res.encoding = "utf-8"
soup = BeautifulSoup(res.text, "html.parser")

hymn_links = []
for a in soup.find_all("a", href=True):
    href = a["href"]
    if "Hymn.aspx" in href or "PID=" in href:
        full_url = urljoin(BASE_URL, href)
        if full_url not in hymn_links:
            hymn_links.append(full_url)

print(f"找到單首連結數: {len(hymn_links)}")
for u in hymn_links[:5]:
    print("  ->", u)

if hymn_links:
    sample_url = hymn_links[0]
    print("\n--- 測試第一首內頁:", sample_url, "---")
    d_res = requests.get(sample_url, headers=HEADERS, timeout=15)
    d_res.encoding = "utf-8"
    d_soup = BeautifulSoup(d_res.text, "html.parser")
    lines = [
        line.strip()
        for line in d_soup.get_text("\n").splitlines()
        if line.strip()
    ]
    print("\n".join(lines[:45]))
else:
    print("\n未直接抓到 Hymn.aspx 連結，改印列表頁前 35 行文字：")
    lines = [
        line.strip()
        for line in soup.get_text("\n").splitlines()
        if line.strip()
    ]
    print("\n".join(lines[:35]))
