import requests
from bs4 import BeautifulSoup

url = "https://hymn.pct.org.tw/Hymn.aspx?PID=P2011040800001"
headers = {"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15"}

res = requests.get(url, headers=headers, timeout=15)
res.encoding = "utf-8"
soup = BeautifulSoup(res.text, "html.parser")

# 移除 script 與 style 後，列出所有非空白文字區塊與其父層標籤
for tag in soup(["script", "style"]):
    tag.decompose()

body = soup.find("body")
for idx, el in enumerate(body.find_all(["p", "div", "td", "span", "pre"])):
    # 只看沒有再包更小同類區塊的葉節點或短文字，避免重複刷屏
    txt = " ".join(el.get_text().split())
    if txt and len(txt) < 400 and not el.find(["p", "div", "table"]):
        el_id = el.get("id") or ""
        el_cls = " ".join(el.get("class", []))
        print(f"[{el.name} id='{el_id}' class='{el_cls}'] {txt}")
