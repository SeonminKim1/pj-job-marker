const $ = (s) => document.querySelector(s);
const store = chrome.storage.local;

const DEFAULTS = { postings: [], companies: [], enabled: true, mode: "mark" };
const TYPES = {
  like: { icon: "♥", label: "관심" },
  hold: { icon: "🤔", label: "고민" },
  block: { icon: "✕", label: "패스" },
  reject: { icon: "💔", label: "탈락" }
};
const SITE_NAMES = { wanted: "원티드", jobkorea: "잡코리아", jobplanet: "잡플래닛", saramin: "사람인", remember: "리멤버", groupby: "그룹바이" };
const typeOf = (x) => (TYPES[x.type] ? x.type : "block");

function reviewQuery(name) {
  return name.replace(/\([^)]*\)|㈜|주식회사|유한회사/g, " ").replace(/\s+/g, " ").trim() || name;
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function iconButton(text, title, onClick, cls = "") {
  const b = el("button", cls, text);
  b.title = title;
  b.addEventListener("click", onClick);
  return b;
}

function postingItem(p) {
  const li = el("li");
  // 제목·회사 영역 전체를 누르면 공고 상세 페이지가 새 탭으로 열림
  const text = el("a", "text open");
  text.href = p.url || "#";
  text.title = p.url ? `공고 상세 열기\n${p.url}` : "링크가 저장되지 않은 공고";
  text.addEventListener("click", (e) => {
    e.preventDefault();
    if (p.url) chrome.tabs.create({ url: p.url });
  });
  text.appendChild(el("div", "title", `${p.title || "(제목 없음)"} ↗`));
  const sub = [p.company, SITE_NAMES[p.id.split(":")[0]]].filter(Boolean).join(" · ");
  text.appendChild(el("div", "memo", sub));

  const review = iconButton("🔍", "잡플래닛 리뷰 검색", () =>
    chrome.tabs.create({ url: `https://www.jobplanet.co.kr/search?query=${encodeURIComponent(reviewQuery(p.company || ""))}` }));
  if (!p.company) review.disabled = true;
  const swaps = Object.keys(TYPES)
    .filter((t) => t !== typeOf(p))
    .map((t) => iconButton(TYPES[t].icon, `${TYPES[t].label}(으)로 바꾸기`, () => update(p.id, { type: t }), "swap"));
  const del = iconButton("🗑", "표시 지우기", () => remove(p.id));
  li.append(text, review, ...swaps, del);
  return li;
}

function companyItem(c) {
  const li = el("li");
  const text = el("div", "text");
  text.appendChild(el("div", "title-plain", c.name));
  text.appendChild(el("div", "memo", "이 기업 공고는 모두 패스"));
  const review = iconButton("🔍", "잡플래닛 리뷰 검색", () =>
    chrome.tabs.create({ url: `https://www.jobplanet.co.kr/search?query=${encodeURIComponent(reviewQuery(c.name))}` }));
  const del = iconButton("🗑", "기업 패스 풀기", () => removeCompany(c.name));
  li.append(text, review, del);
  return li;
}

function render({ postings, companies, enabled, mode }) {
  $("#enabled").checked = enabled;
  document.querySelectorAll('input[name="mode"]').forEach((r) => (r.checked = r.value === mode));
  const box = $("#lists");
  box.textContent = "";
  for (const t of Object.keys(TYPES)) {
    const group = postings.filter((p) => typeOf(p) === t).sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
    if (!group.length) continue;
    const h = el("h2", `${t}-h`, `${TYPES[t].icon} ${TYPES[t].label} `);
    h.appendChild(el("span", "", String(group.length)));
    const ul = el("ul");
    group.forEach((p) => ul.appendChild(postingItem(p)));
    box.append(h, ul);
  }
  if (companies.length) {
    const h = el("h2", "block-h", "✕ 패스한 기업 ");
    h.appendChild(el("span", "", String(companies.length)));
    const ul = el("ul");
    [...companies].sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0)).forEach((c) => ul.appendChild(companyItem(c)));
    box.append(h, ul);
  }
  $("#empty").style.display = postings.length || companies.length ? "none" : "block";
}

function load() {
  store.get(DEFAULTS, render);
}

function update(id, patch) {
  store.get({ postings: [] }, ({ postings }) => {
    postings.forEach((p) => { if (p.id === id) Object.assign(p, patch); });
    store.set({ postings }, load);
  });
}

function remove(id) {
  store.get({ postings: [] }, ({ postings }) => {
    store.set({ postings: postings.filter((p) => p.id !== id) }, load);
  });
}

function removeCompany(name) {
  store.get({ companies: [] }, ({ companies }) => {
    store.set({ companies: companies.filter((c) => c.name !== name) }, load);
  });
}

$("#enabled").addEventListener("change", (e) => store.set({ enabled: e.target.checked }));
document.querySelectorAll('input[name="mode"]').forEach((r) =>
  r.addEventListener("change", () => store.set({ mode: r.value }))
);

// ---------- 백업 / 복원 ----------
$("#import").addEventListener("click", () => {
  let parsed;
  try {
    parsed = JSON.parse($("#bulk").value.trim());
  } catch {
    $("#import").textContent = "형식 오류";
    setTimeout(() => ($("#import").textContent = "복원"), 1200);
    return;
  }
  const incoming = (parsed.postings || []).filter((p) => p && p.id);
  const incomingCompanies = (parsed.companies || []).filter((c) => c && c.name);
  store.get({ postings: [], companies: [] }, ({ postings, companies }) => {
    for (const c of incomingCompanies) if (!companies.some((x) => x.name === c.name)) companies.push(c);
    const byId = new Map(postings.map((p) => [p.id, p]));
    for (const it of incoming) {
      const entry = { ...it, type: TYPES[it.type] ? it.type : "block" };
      if (byId.has(it.id)) Object.assign(byId.get(it.id), entry);
      else { postings.push(entry); byId.set(it.id, entry); }
    }
    store.set({ postings, companies }, load);
  });
  $("#bulk").value = "";
});

$("#export").addEventListener("click", () => {
  store.get({ postings: [], companies: [] }, ({ postings, companies }) => {
    const json = JSON.stringify({ postings, companies }, null, 2);
    $("#bulk").value = json;
    navigator.clipboard.writeText(json).catch(() => {});
    $("#export").textContent = "복사됨!";
    setTimeout(() => ($("#export").textContent = "내보내기(복사)"), 1200);
  });
});

chrome.storage.onChanged.addListener((_, area) => { if (area === "local") load(); });
load();
