import json
import re
import time
from urllib.parse import urljoin
import requests
from bs4 import BeautifulSoup

BASE_URL = "https://hymn.pct.org.tw/"
LIST_URL = f"{BASE_URL}HymnList.aspx?strVID=6"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15",
    "Content-Type": "application/x-www-form-urlencoded; charset=utf-8",
}


def extract_aspnet_fields(soup):
  fields = {}
  for inp in soup.find_all("input", type="hidden"):
    name = inp.get("name")
    if name:
      fields[name] = inp.get("value", "")
  return fields


def collect_all_pid_links(session, max_pages=25):
  links = []
  seen = set()

  res = session.get(LIST_URL, timeout=15)
  res.encoding = "utf-8"
  soup = BeautifulSoup(res.text, "html.parser")

  def harvest_links(s):
    for a in s.find_all("a", href=True):
      if "Hymn.aspx?PID=" in a["href"]:
        full = urljoin(BASE_URL, a["href"])
        if full not in seen:
          seen.add(full)
          links.append(full)

  harvest_links(soup)
  print(f"第 1 頁完成，目前累積連結數: {len(links)}")

  # 嘗試透過 __doPostBack 翻頁（Page$2, Page$3...）
  for page_num in range(2, max_pages + 1):
    target_arg = f"Page${page_num}"
    # 確認本頁 HTML 是否包含該頁的 Page$N postback 指令
    if target_arg not in res.text:
      print(f"未再發現 {target_arg}，翻頁結束。")
      break

    form_data = extract_aspnet_fields(soup)
    form_data["__EVENTTARGET"] = "ctl00$ContentPlaceHolder1$gvPsalm"
    form_data["__EVENTARGUMENT"] = target_arg

    res = session.post(LIST_URL, data=form_data, timeout=15)
    res.encoding = "utf-8"
    soup = BeautifulSoup(res.text, "html.parser")

    before_count = len(links)
    harvest_links(soup)
    added = len(links) - before_count
    print(f"第 {page_num} 頁完成，新增 {added} 首，累積連結數: {len(links)}")

    if added == 0:
      break
    time.sleep(0.4)

  return links


def get_span_text(soup, span_id):
  el = soup.find("span", id=span_id)
  return el.get_text(" ", strip=True) if el else ""


def extract_section_after_label(soup, label_text):
  """在表格中尋找文字為 label_text 的 td，擷取其後相鄰的歌詞或簡介文字"""
  collected = []
  for td in soup.find_all("td"):
    txt = td.get_text(" ", strip=True)
    if txt == label_text:
      tr = td.find_parent("tr")
      if tr:
        # 往下找緊鄰的 tr，直到遇到下一個段落標題為止
        nxt = tr.find_next_sibling("tr")
        while nxt:
          nxt_txt = " ".join(nxt.get_text(" ", strip=True).split())
          if not nxt_txt:
            nxt = nxt.find_next_sibling("tr")
            continue
          # 若遇到下一個區塊標題就停止
          if any(
              nxt_txt.startswith(stop_key)
              for stop_key in [
                  "台語",
                  "華語",
                  "聖詩簡介",
                  "檔案下載",
                  "線上影音",
                  "目前分享",
              ]
          ):
            break
          collected.append(nxt_txt)
          nxt = nxt.find_next_sibling("tr")
      break
  return "\n".join(collected)


def parse_hymn_page(session, url, idx):
  res = session.get(url, timeout=15)
  res.encoding = "utf-8"
  soup = BeautifulSoup(res.text, "html.parser")

  pno_str = get_span_text(soup, "ctl00_ContentPlaceHolder1_lbPNO")
  num_match = re.search(r"(\d+)", pno_str)
  hymn_id = int(num_match.group(1)) if num_match else idx

  return {
      "id": hymn_id,
      "pno": pno_str,
      "url": url,
      "title": get_span_text(soup, "ctl00_ContentPlaceHolder1_lbPTitle"),
      "original_title": get_span_text(soup, "ctl00_ContentPlaceHolder1_lbPinyin"),
      "tune": get_span_text(soup, "ctl00_ContentPlaceHolder1_lbTune"),
      "metric": get_span_text(soup, "ctl00_ContentPlaceHolder1_lbMetric"),
      "scripture_ref": get_span_text(
          soup, "ctl00_ContentPlaceHolder1_lbBibleScript"
      ),
      "catalog": get_span_text(soup, "ctl00_ContentPlaceHolder1_lbCatalog"),
      "subcatalog": get_span_text(soup, "ctl00_ContentPlaceHolder1_lbSubCata"),
      "taiwanese": extract_section_after_label(soup, "台語"),
      "mandarin": extract_section_after_label(soup, "華語"),
      "intro": extract_section_after_label(soup, "聖詩簡介："),
  }


def main():
  session = requests.Session()
  session.headers.update(HEADERS)

  links = collect_all_pid_links(session)
  if not links:
    print("未抓到任何 PID 連結。")
    return

  # 先抓前 10 首測試欄位是否完整；確認沒問題再把 [:10] 拿掉抓全部
  sample_links = links
  hymns = []
  for i, url in enumerate(sample_links, start=1):
    try:
      data = parse_hymn_page(session, url, i)
      hymns.append(data)
      print(f"[{i}/{len(sample_links)}] #{data['pno']} {data['title']}")
      time.sleep(0.35)
    except Exception as e:
      print(f"[{i}] 失敗 {url}: {e}")

  out_file = "data/hymns.json"
  with open(out_file, "w", encoding="utf-8") as f:
    json.dump(hymns, f, ensure_ascii=False, indent=2)
  print(f"\n測試完成！已輸出 {len(hymns)} 筆至 {out_file}")


if __name__ == "__main__":
  main()
