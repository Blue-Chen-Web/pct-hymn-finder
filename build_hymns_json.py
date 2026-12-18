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

  for page_num in range(2, max_pages + 1):
    target_arg = f"Page${page_num}"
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


def clean_br_text(el):
  """將 <br> 轉為換行並清理多餘空白列"""
  for br in el.find_all("br"):
    br.replace_with("\n")
  raw_lines = [line.strip() for line in el.get_text().splitlines()]
  return "\n".join(line for line in raw_lines if line)


def extract_all_lyrics(soup):
  """依文件順序掃描 LyricLang 與 Lyric 儲存格，完整收集台語與華語各段歌詞"""
  lyrics_by_lang = {"台語": [], "華語": []}
  current_lang = None

  tds = soup.find_all(
      "td", style=lambda v: v and ("LyricLang" in v or "Lyric" in v)
  )
  for td in tds:
    style_val = td.get("style", "")
    if "LyricLang" in style_val:
      label = td.get_text(strip=True)
      current_lang = label if label in lyrics_by_lang else None
    elif "Lyric" in style_val and current_lang:
      txt = clean_br_text(td)
      if txt:
        lyrics_by_lang[current_lang].append(txt)

  return {
      "taiwanese": "\n\n".join(lyrics_by_lang["台語"]),
      "mandarin": "\n\n".join(lyrics_by_lang["華語"]),
  }


def extract_intro_text(soup):
  """擷取『聖詩簡介：』後方的簡介內容"""
  for td in soup.find_all("td"):
    if td.get_text(strip=True) in ("聖詩簡介：", "聖詩簡介"):
      tr = td.find_parent("tr")
      if tr:
        parts = []
        nxt = tr.find_next_sibling("tr")
        while nxt:
          txt = clean_br_text(nxt)
          if not txt:
            nxt = nxt.find_next_sibling("tr")
            continue
          if any(
              txt.startswith(k)
              for k in ("檔案下載", "線上影音", "目前分享", "台語羅馬字")
          ):
            break
          parts.append(txt)
          nxt = nxt.find_next_sibling("tr")
        return "\n".join(parts)
  return ""


def parse_hymn_page(session, url, idx):
  res = session.get(url, timeout=15)
  res.encoding = "utf-8"
  soup = BeautifulSoup(res.text, "html.parser")

  pno_str = get_span_text(soup, "ctl00_ContentPlaceHolder1_lbPNO")
  num_match = re.search(r"(\d+)", pno_str)
  hymn_id = int(num_match.group(1)) if num_match else idx

  lyrics = extract_all_lyrics(soup)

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
      "taiwanese": lyrics["taiwanese"],
      "mandarin": lyrics["mandarin"],
      "intro": extract_intro_text(soup),
  }


def main():
  session = requests.Session()
  session.headers.update(HEADERS)

  links = collect_all_pid_links(session)
  if not links:
    print("未抓到任何 PID 連結。")
    return

  hymns = []
  total = len(links)
  for i, url in enumerate(links, start=1):
    try:
      data = parse_hymn_page(session, url, i)
      hymns.append(data)
      if i % 25 == 0 or i == total:
        print(f"[{i}/{total}] 已完成至 #{data['pno']} {data['title']}")
      time.sleep(0.3)
    except Exception as e:
      print(f"[{i}] 失敗 {url}: {e}")

  out_file = "data/hymns.json"
  with open(out_file, "w", encoding="utf-8") as f:
    json.dump(hymns, f, ensure_ascii=False, indent=2)
  print(f"\n完成！已輸出 {len(hymns)} 筆完整資料至 {out_file}")


if __name__ == "__main__":
  main()
