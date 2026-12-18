let hymnsDB = [];
let bibleDB = null;

const BOOK_ALIASES = {
  "創": "創世記", "出": "出埃及記", "利": "利未記", "民": "民數記", "申": "申命記",
  "書": "約書亞記", "士": "士師記", "得": "路得記", "撒上": "撒母耳記上", "撒下": "撒母耳記下",
  "王上": "列王紀上", "王下": "列王紀下", "代上": "歷代志上", "代下": "歷代志下",
  "拉": "以斯拉記", "尼": "尼希米記", "斯": "以斯帖記", "伯": "約伯記", "詩": "詩篇",
  "箴": "箴言", "傳": "傳道書", "歌": "雅歌", "賽": "以賽亞書", "耶": "耶利米書",
  "哀": "耶利米哀歌", "結": "以西結書", "但": "但以理書", "何": "何西阿書", "珥": "約珥書",
  "摩": "阿摩司書", "俄": "俄巴底亞書", "拿": "約拿書", "彌": "彌迦書", "鴻": "那鴻書",
  "哈": "哈巴谷書", "番": "西番雅書", "該": "哈該書", "亞": "撒迦利亞書", "瑪": "瑪拉基書",
  "太": "馬太福音", "可": "馬可福音", "路": "路加福音", "約": "約翰福音", "徒": "使徒行傳",
  "羅": "羅馬書", "林前": "哥林多前書", "林後": "哥林多後書", "加": "加拉太書",
  "弗": "以弗所書", "腓": "腓立比書", "西": "歌羅西書", "帖前": "帖撒羅尼迦前書",
  "帖後": "帖撒羅尼迦後書", "提前": "提摩太前書", "提後": "提摩太後書", "多": "提多書",
  "門": "腓利門書", "來": "希伯來書", "雅": "雅各書", "彼前": "彼得前書", "彼後": "彼得後書",
  "約一": "約翰一書", "約二": "約翰二書", "約三": "約翰三書", "猶": "猶大書", "啟": "啟示錄"
};

const statusBar = document.getElementById("statusBar");
const resultArea = document.getElementById("resultArea");
const apiKeyInput = document.getElementById("apiKeyInput");
const saveKeyBtn = document.getElementById("saveKeyBtn");
const hymnNumInput = document.getElementById("hymnNumInput");
const searchNumBtn = document.getElementById("searchNumBtn");
const scriptureInput = document.getElementById("scriptureInput");
const searchScriptureBtn = document.getElementById("searchScriptureBtn");

function initApiKey() {
  if (!apiKeyInput || !saveKeyBtn) return;
  const saved = localStorage.getItem("pct_gemini_api_key") || "";
  if (saved) apiKeyInput.value = saved;
  saveKeyBtn.addEventListener("click", () => {
    const val = apiKeyInput.value.trim();
    localStorage.setItem("pct_gemini_api_key", val);
    statusBar.textContent = val
      ? "Gemini API Key 已儲存至本機瀏覽器。"
      : "已清除本機儲存的 Gemini API Key。";
  });
}

async function loadDatabases() {
  try {
    const hRes = await fetch("./data/hymns.json");
    if (!hRes.ok) throw new Error("找不到 ./data/hymns.json");
    hymnsDB = await hRes.json();

    try {
      const bRes = await fetch("./data/bible.json");
      if (bRes.ok) bibleDB = await bRes.json();
    } catch (_) {
      bibleDB = null;
    }

    statusBar.textContent = `已載入 ${hymnsDB.length} 首新聖詩資料${bibleDB ? "，並已掛載本機聖經資料庫。" : "（未掛載 bible.json，將由 Gemini 依經節脈絡進行神學配對）。"}`;
  } catch (err) {
    statusBar.textContent = `資料庫載入失敗：${err.message}。若在本機直接開檔遇到 CORS，請使用本機伺服器或部署至 GitHub Pages。`;
  }
}

function lookupVerseText(rawInput) {
  const cleaned = rawInput.trim();
  const match = cleaned.match(/^([^\d\s]+)\s*(\d+):(\d+)(?:\s*[-–~]\s*(\d+))?$/);
  if (!match || !bibleDB) {
    return { ref: cleaned, text: "" };
  }
  const [, rawBook, chap, vStart, vEnd] = match;
  const book = BOOK_ALIASES[rawBook] || rawBook;
  const chapterObj = bibleDB[book]?.[chap];
  if (!chapterObj) {
    return { ref: `${book} ${chap}:${vStart}${vEnd ? "-" + vEnd : ""}`, text: "" };
  }
  const start = parseInt(vStart, 10);
  const end = vEnd ? parseInt(vEnd, 10) : start;
  const lines = [];
  for (let v = start; v <= end; v++) {
    if (chapterObj[String(v)]) lines.push(`${v}. ${chapterObj[String(v)]}`);
  }
  return {
    ref: `${book} ${chap}:${start}${end > start ? "-" + end : ""}`,
    text: lines.join("\n")
  };
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderHymnCard(hymn, reasonText = "", matchPercent = null) {
  return `
    <article class="bg-white p-5 rounded-xl shadow-sm border border-stone-200 space-y-4">
      <div class="flex flex-wrap items-baseline justify-between gap-2 border-b border-stone-100 pb-3">
        <div>
          <span class="inline-block bg-amber-100 text-amber-900 font-bold px-2.5 py-0.5 rounded mr-2">
            第 ${escapeHtml(hymn.pno || hymn.id)} 首
          </span>
          <span class="text-lg font-bold text-stone-900">${escapeHtml(hymn.title)}</span>
          ${hymn.original_title ? `<span class="text-sm text-stone-500 ml-2">${escapeHtml(hymn.original_title)}</span>` : ""}
        </div>
        <div class="text-xs text-stone-500">
          ${escapeHtml(hymn.catalog || "")}${hymn.subcatalog ? " / " + escapeHtml(hymn.subcatalog) : ""}
        </div>
        ${matchPercent !== null ? `<span class="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">合適度 ${matchPercent}%</span>` : ""}
      </div>

      ${reasonText ? `
        <div class="bg-emerald-50 border border-emerald-200 text-emerald-950 p-3 rounded-lg text-sm">
          <span class="font-bold">經文配對說明：</span>${escapeHtml(reasonText)}
        </div>
      ` : ""}

      <div class="text-xs text-stone-600 flex flex-wrap gap-x-4 gap-y-1">
        ${hymn.tune ? `<span>調名：${escapeHtml(hymn.tune)}</span>` : ""}
        ${hymn.metric ? `<span>韻律：${escapeHtml(hymn.metric)}</span>` : ""}
        ${hymn.scripture_ref ? `<span>網站參考經文：${escapeHtml(hymn.scripture_ref)}</span>` : ""}
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
        <div class="bg-stone-50 p-3.5 rounded-lg">
          <div class="font-bold text-amber-900 mb-1.5">台語歌詞</div>
          <pre class="whitespace-pre-wrap font-sans leading-relaxed text-stone-800">${escapeHtml(hymn.taiwanese || "（無台語歌詞資料）")}</pre>
        </div>
        <div class="bg-stone-50 p-3.5 rounded-lg">
          <div class="font-bold text-amber-900 mb-1.5">華語歌詞</div>
          <pre class="whitespace-pre-wrap font-sans leading-relaxed text-stone-800">${escapeHtml(hymn.mandarin || "（無華語歌詞資料）")}</pre>
        </div>
      </div>

      ${hymn.intro ? `
        <div class="text-sm text-stone-700 bg-amber-50/60 p-3.5 rounded-lg border border-amber-100">
          <div class="font-bold text-stone-800 mb-1">聖詩簡介</div>
          <p class="whitespace-pre-line leading-relaxed">${escapeHtml(hymn.intro)}</p>
        </div>
      ` : ""}
    </article>
  `;
}

function handleNumberSearch() {
  const num = parseInt(hymnNumInput.value, 10);
  if (!num || num < 1) {
    resultArea.innerHTML = `<div class="bg-white p-4 rounded-xl border border-rose-200 text-rose-700">請輸入有效的聖詩首數（例如 1 到 650）。</div>`;
    return;
  }
  const found = hymnsDB.find(h => Number(h.id) === num || parseInt(h.pno, 10) === num);
  if (!found) {
    resultArea.innerHTML = `<div class="bg-white p-4 rounded-xl border border-amber-200 text-amber-800">找不到第 ${num} 首的資料。</div>`;
    return;
  }
  resultArea.innerHTML = renderHymnCard(found);
}

function pickCandidates(queryText) {
  const clean = queryText.replace(/[，。；：「」『』、？！\s\d\.]/g, "");
  const bigrams = new Set();
  for (let i = 0; i < clean.length - 1; i++) {
    bigrams.add(clean.slice(i, i + 2));
  }
  const bookGuess = queryText.split(/\s+/)[0] || "";
  const fullBook = BOOK_ALIASES[bookGuess] || bookGuess;

  return hymnsDB
    .map(h => {
      let score = 0;
      const refAndMeta = `${h.scripture_ref || ""} ${h.catalog || ""} ${h.subcatalog || ""}`;
      if (fullBook && refAndMeta.includes(fullBook.slice(0, 2))) score += 20;
      const corpus = `${h.title} ${h.mandarin || ""} ${h.taiwanese || ""} ${h.intro || ""} ${refAndMeta}`;
      for (const bg of bigrams) {
        if (corpus.includes(bg)) score += 1;
      }
      return { h, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 30)
    .map(x => x.h);
}

async function handleScriptureSearch() {
  const rawQuery = scriptureInput.value.trim();
  if (!rawQuery) {
    resultArea.innerHTML = `<div class="bg-white p-4 rounded-xl border border-rose-200 text-rose-700">請先輸入聖經經節（例如：路加福音 24:13-35）。</div>`;
    return;
  }

  const verseInfo = lookupVerseText(rawQuery);
  const candidates = pickCandidates(`${verseInfo.ref} ${verseInfo.text}`);

  resultArea.innerHTML = `
    <div class="bg-white p-5 rounded-xl border border-stone-200 space-y-2">
      <div class="font-bold text-stone-900">查詢經節：${escapeHtml(verseInfo.ref)}</div>
      ${verseInfo.text ? `<pre class="whitespace-pre-wrap font-sans text-sm text-stone-700 bg-stone-50 p-3 rounded-lg">${escapeHtml(verseInfo.text)}</pre>` : ""}
      <div class="text-sm text-emerald-800 pt-1">正在透過 Gemini 進行經文脈絡與新聖詩語意配對...</div>
    </div>
  `;

  const compactList = candidates.map(h =>
    `ID:${h.id} | 首數:${h.pno || h.id} | 歌名:${h.title} | 分類:${h.catalog || ""}/${h.subcatalog || ""} | 參考經文:${h.scripture_ref || ""} | 華語:${(h.mandarin || "").replace(/\n+/g, " / ").slice(0, 180)} | 簡介:${(h.intro || "").replace(/\n+/g, " ").slice(0, 140)}`
  ).join("\n");

  const prompt = `你是熟悉台灣基督長老教會《新聖詩 (2009)》與禮拜神學的助手。
請針對目標經節，從下方候選新聖詩清單中選出最適合的 4 首聖詩。
若目標經節未附經文全文，請依據該經節的聖經內容與神學脈絡進行配對。

目標經節：${verseInfo.ref}
經文內容：${verseInfo.text || "（請依該經節內容與脈絡比對）"}

候選聖詩清單：
${compactList}

請回傳 JSON 陣列，每筆包含 "id"（數字）與 "reason"（繁體中文說明這首聖詩與經文的契合點，約 50-80 字）。`;

  try {
    const resp = await fetch(
      "https://pct-hymn-proxy.redandwind.workers.dev",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: "application/json"
          }
        })
      }
    );
    const json = await resp.json();
    if (!resp.ok) {
      throw new Error(json.error?.message || `HTTP ${resp.status}`);
    }
    const textOut = json.candidates?.[0]?.content?.parts?.[0]?.text || "[]";
    const picks = JSON.parse(textOut);

    const verseBanner = `
      <div class="bg-white p-5 rounded-xl border border-stone-200 space-y-2">
        <div class="font-bold text-stone-900">經節：${escapeHtml(verseInfo.ref)}</div>
        ${verseInfo.text ? `<pre class="whitespace-pre-wrap font-sans text-sm text-stone-700 bg-stone-50 p-3 rounded-lg">${escapeHtml(verseInfo.text)}</pre>` : ""}
      </div>
    `;

    const candidateScoresMap = new Map(
      candidates.map((h, idx) => [Number(h.id), Math.max(1, candidates.length - idx)])
    );
    const cardsHtml = picks
      .map((p, idx) => {
        const matchHymn = hymnsDB.find(h => Number(h.id) === Number(p.id));
        if (!matchHymn) return "";
        const pct = computeAdjustedMatchPercent(matchHymn, idx, candidateScoresMap, false);
        return renderHymnCard(matchHymn, p.reason || "", pct);
      })
      .filter(Boolean)
      .join("");

    resultArea.innerHTML = verseBanner + (cardsHtml || `<div class="bg-white p-4 rounded-xl border border-stone-200">未取得可對應的聖詩結果。</div>`);
  } catch (err) {
    const msg = err?.message || "";
    const is503 = err?.status === 503 || /503|high demand|overloaded|unavailable/i.test(msg);
    if (is503 && Array.isArray(candidates) && candidates.length > 0) {
      const candidateScoresMap = new Map(
        candidates.map((h, idx) => [Number(h.id), Math.max(1, candidates.length - idx)])
      );
      const fallbackCards = candidates
        .slice(0, 8)
        .map((h, idx) =>
          renderHymnCard(
            h,
            "Gemini 目前高負載（503），此為本機參考經文與字詞初篩結果。",
            computeAdjustedMatchPercent(h, idx, candidateScoresMap, true)
          )
        )
        .join("");
      const fallbackBanner = `
        <div class="bg-amber-50 p-4 rounded-xl border border-amber-300 text-amber-900 mb-4 text-sm">
          AI 配對暫時壅塞（503），已自動改用本機候選清單（顯示前 8 首）。
        </div>
      `;
      resultArea.innerHTML = (typeof verseBanner === "string" ? verseBanner : "") + fallbackBanner + fallbackCards;
      return;
    }
    resultArea.innerHTML = `<div class="bg-white p-4 rounded-xl border border-rose-200 text-rose-700">Gemini 配對失敗：${escapeHtml(msg)}</div>`;
  }
}


const BIBLE_CHAPTER_COUNTS = [
  ["創世記", 50], ["出埃及記", 40], ["利未記", 27], ["民數記", 36], ["申命記", 34],
  ["約書亞記", 24], ["士師記", 21], ["路得記", 4], ["撒母耳記上", 31], ["撒母耳記下", 24],
  ["列王紀上", 22], ["列王紀下", 25], ["歷代志上", 29], ["歷代志下", 36], ["以斯拉記", 10],
  ["尼希米記", 13], ["以斯帖記", 10], ["約伯記", 42], ["詩篇", 150], ["箴言", 31],
  ["傳道書", 12], ["雅歌", 8], ["以賽亞書", 66], ["耶利米書", 52], ["耶利米哀歌", 5],
  ["以西結書", 48], ["但以理書", 12], ["何西阿書", 14], ["珥珥書", 3], ["阿摩司書", 9],
  ["俄巴底亞書", 1], ["約拿書", 4], ["彌迦書", 7], ["那鴻書", 3], ["哈巴谷書", 3],
  ["西番雅書", 3], ["哈該書", 2], ["撒迦利亞書", 14], ["瑪拉基書", 4],
  ["馬太福音", 28], ["馬可福音", 16], ["路加福音", 24], ["約翰福音", 21], ["使徒行傳", 28],
  ["羅馬書", 16], ["哥林多前書", 16], ["哥林多後書", 13], ["加拉太書", 6], ["以弗所書", 6],
  ["腓立比書", 4], ["歌羅西書", 4], ["帖撒羅尼迦前書", 5], ["帖撒羅尼迦後書", 3],
  ["提摩太前書", 6], ["提摩太後書", 4], ["提多書", 3], ["腓利門書", 1], ["希伯來書", 13],
  ["雅各書", 5], ["彼得前書", 5], ["彼得後書", 3], ["約翰一書", 5], ["約翰二書", 1],
  ["約翰三書", 1], ["猶大書", 1], ["啟示錄", 22]
];

const bookSelect = document.getElementById("bookSelect");
const chapterSelect = document.getElementById("chapterSelect");
const verseStartSelect = document.getElementById("verseStartSelect");
const verseEndSelect = document.getElementById("verseEndSelect");

function getMaxVerseCount(bookName, chapterNum) {
  const chData = bibleDB?.[bookName]?.[String(chapterNum)];
  if (chData && typeof chData === "object") {
    const nums = Object.keys(chData).map(Number).filter(n => !Number.isNaN(n));
    if (nums.length) return Math.max(...nums);
  }
  return 60;
}

function populateVerseDropdowns(bookName, chapterNum, keepStart = 1) {
  if (!verseStartSelect || !verseEndSelect) return;
  const maxVerse = getMaxVerseCount(bookName, chapterNum);
  const startVal = Math.min(Math.max(1, Number(keepStart) || 1), maxVerse);

  verseStartSelect.innerHTML = Array.from({ length: maxVerse }, (_, i) => {
    const v = i + 1;
    return `<option value="${v}" ${v === startVal ? "selected" : ""}>起：第 ${v} 節</option>`;
  }).join("");

  syncEndVerseDropdown(startVal);
}

function syncEndVerseDropdown(preferredEnd = null) {
  if (!verseStartSelect || !verseEndSelect) return;
  const startVal = Number(verseStartSelect.value) || 1;
  const maxVerse = verseStartSelect.options.length || 60;
  const targetEnd = preferredEnd !== null
    ? Math.max(startVal, Math.min(Number(preferredEnd), maxVerse))
    : startVal;

  verseEndSelect.innerHTML = Array.from({ length: maxVerse - startVal + 1 }, (_, i) => {
    const v = startVal + i;
    return `<option value="${v}" ${v === targetEnd ? "selected" : ""}>迄：第 ${v} 節</option>`;
  }).join("");
  syncScriptureInputPreview();
}

function populateChapters(bookName, selectedChapter = 1) {
  if (!chapterSelect) return;
  const found = BIBLE_CHAPTER_COUNTS.find(([name]) => name === bookName);
  const chapterCount = found ? found[1] : 1;

  chapterSelect.innerHTML = Array.from({ length: chapterCount }, (_, i) => {
    const ch = i + 1;
    return `<option value="${ch}" ${ch === selectedChapter ? "selected" : ""}>第 ${ch} 章</option>`;
  }).join("");
  chapterSelect.value = String(selectedChapter);
  populateVerseDropdowns(bookName, selectedChapter, 1);
}

function syncScriptureInputPreview() {
  if (!bookSelect || !chapterSelect || !verseStartSelect || !verseEndSelect || !scriptureInput) return;
  const book = bookSelect.value;
  if (!book) {
    scriptureInput.value = "";
    return;
  }
  const ch = chapterSelect.value || "1";
  const startV = verseStartSelect.value || "1";
  const endV = verseEndSelect.value || startV;
  scriptureInput.value = startV === endV
    ? `${book} ${ch}:${startV}`
    : `${book} ${ch}:${startV}-${endV}`;
}

function initScriptureSelectors() {
  if (!bookSelect) return;
  const otHtml = BIBLE_CHAPTER_COUNTS.slice(0, 39)
    .map(([name]) => `<option value="${name}">${name}</option>`)
    .join("");
  const ntHtml = BIBLE_CHAPTER_COUNTS.slice(39)
    .map(([name]) => `<option value="${name}">${name}</option>`)
    .join("");

  bookSelect.innerHTML = `
    <option value="">選擇書卷</option>
    <optgroup label="舊約">${otHtml}</optgroup>
    <optgroup label="新約">${ntHtml}</optgroup>
  `;

  bookSelect.addEventListener("change", () => {
    const book = bookSelect.value;
    if (!book) {
      scriptureInput.value = "";
      return;
    }
    populateChapters(book, 1);
    syncScriptureInputPreview();
  });

  chapterSelect?.addEventListener("change", () => {
    populateVerseDropdowns(bookSelect.value, Number(chapterSelect.value) || 1, 1);
    syncScriptureInputPreview();
  });

  verseStartSelect?.addEventListener("change", () => {
    const prevEnd = Number(verseEndSelect?.value) || Number(verseStartSelect.value);
    syncEndVerseDropdown(prevEnd);
  });

  verseEndSelect?.addEventListener("change", syncScriptureInputPreview);
}

function computeAdjustedMatchPercent(hymn, rankIndex, candidateScoresMap, isFallback = false) {
  const rawScore = candidateScoresMap.get(Number(hymn.id)) || 0;
  const maxScore = Math.max(1, ...candidateScoresMap.values());
  const localRatio = Math.min(1, rawScore / maxScore);

  if (isFallback) {
    return Math.round(45 + localRatio * 37);
  }

  const rankBase = [96, 91, 86, 81][rankIndex] ?? Math.max(60, 78 - rankIndex * 4);
  const scoreAdjustment = Math.round((localRatio - 0.5) * 14);
  return Math.max(50, Math.min(99, rankBase + scoreAdjustment));
}

initApiKey();
loadDatabases().then(() => initScriptureSelectors());

searchNumBtn.addEventListener("click", handleNumberSearch);
hymnNumInput.addEventListener("keydown", e => {
  if (e.key === "Enter") handleNumberSearch();
});

searchScriptureBtn.addEventListener("click", handleScriptureSearch);
scriptureInput.addEventListener("keydown", e => {
  if (e.key === "Enter") handleScriptureSearch();
});
