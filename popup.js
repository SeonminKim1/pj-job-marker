const $ = (s) => document.querySelector(s);
const store = chrome.storage.local;

const DEFAULTS = { postings: [], companies: [], enabled: true, mode: "mark" };
const TYPES = {
  like: { icon: "💚", label: "관심" },
  hold: { icon: "🤔", label: "고민" },
  block: { icon: "🙅", label: "패스" },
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

  const review = iconButton("🔍 리뷰", "잡플래닛 리뷰 검색", () =>
    chrome.tabs.create({ url: `https://www.jobplanet.co.kr/search?query=${encodeURIComponent(reviewQuery(p.company || ""))}` }), "review");
  if (!p.company) review.disabled = true;
  const swaps = Object.keys(TYPES)
    .filter((t) => t !== typeOf(p))
    .map((t) => iconButton(TYPES[t].icon, `${TYPES[t].label}(으)로 바꾸기`, () => update(p.id, { type: t }), `swap swap-${t}`));
  const del = iconButton("🗑", "표시 지우기", () => remove(p.id), "del");
  // 버튼은 2줄: 위 = 다른 표시로 바꾸기 3개, 아래 = 🔍 리뷰(2칸) · 🗑
  const actions = el("div", "actions");
  actions.append(...swaps, review, del);
  li.append(text, actions);
  return li;
}

function companyItem(c) {
  const li = el("li");
  const text = el("div", "text");
  text.appendChild(el("div", "title-plain", c.name));
  text.appendChild(el("div", "memo", "이 기업 공고는 모두 패스"));
  const review = iconButton("🔍 리뷰", "잡플래닛 리뷰 검색", () =>
    chrome.tabs.create({ url: `https://www.jobplanet.co.kr/search?query=${encodeURIComponent(reviewQuery(c.name))}` }), "review");
  const del = iconButton("🗑", "기업 패스 풀기", () => removeCompany(c.name), "del");
  const actions = el("div", "actions");
  actions.append(review, del);
  li.append(text, actions);
  return li;
}

// 목록 묶음(관심·고민·패스·탈락·패스한 기업)은 머리글을 눌러 접고 펼 수 있음. 접힘 상태는 기억함
const FOLD_KEY = "jb-folded";
const folded = new Set(JSON.parse(localStorage.getItem(FOLD_KEY) || "null") || ["block", "company"]);

function section(key, cls, label, count, items) {
  const sec = el("section", `group ${cls}`);
  sec.classList.toggle("folded", folded.has(key));
  const h = el("button", "group-head");
  h.title = "접기 / 펼치기";
  h.append(el("span", "label", label), el("span", "count", String(count)), el("span", "caret", "▾"));
  h.addEventListener("click", () => {
    folded.has(key) ? folded.delete(key) : folded.add(key);
    localStorage.setItem(FOLD_KEY, JSON.stringify([...folded]));
    sec.classList.toggle("folded", folded.has(key));
  });
  const ul = el("ul");
  items.forEach((li) => ul.appendChild(li));
  // 5개쯤 넘으면 묶음 안에서 스크롤. 아래에 더 있으면 끝을 흐리게 해서 "더 있음"을 보여 줌
  const fade = () => sec.classList.toggle("more", ul.scrollHeight - ul.scrollTop - ul.clientHeight > 4);
  ul.addEventListener("scroll", fade, { passive: true });
  requestAnimationFrame(fade);
  h.addEventListener("click", () => requestAnimationFrame(fade));
  sec.append(h, ul);
  return sec;
}

function render({ postings, companies, enabled, mode }) {
  $("#enabled").checked = enabled;
  document.querySelectorAll('input[name="mode"]').forEach((r) => (r.checked = r.value === mode));
  const box = $("#lists");
  box.textContent = "";
  for (const t of Object.keys(TYPES)) {
    const group = postings.filter((p) => typeOf(p) === t).sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
    if (!group.length) continue;
    box.appendChild(section(t, `${t}-g`, `${TYPES[t].icon} ${TYPES[t].label}`, group.length, group.map(postingItem)));
  }
  if (companies.length) {
    const sorted = [...companies].sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
    box.appendChild(section("company", "block-g", "🙅 패스한 기업", companies.length, sorted.map(companyItem)));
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

// ---------- 버전 / 자동 백업 상태 ----------
$("#version").textContent = `v${chrome.runtime.getManifest().version}`;

function showBackupStatus() {
  store.get({ backupAt: 0, backupError: "" }, ({ backupAt, backupError }) => {
    const s = $("#backup-status");
    s.className = backupError ? "err" : backupAt ? "" : "none";
    if (backupError) s.textContent = `⚠️ 자동 백업 실패: ${backupError}`;
    else if (backupAt) s.textContent = `✅ 자동 백업됨 · ${new Date(backupAt).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" })}`;
    else s.textContent = "아직 자동 백업 없음";
  });
}
showBackupStatus();
chrome.storage.onChanged.addListener((c, area) => {
  if (area === "local" && (c.backupAt || c.backupError)) showBackupStatus();
});

$("#backup-now").addEventListener("click", () => {
  const b = $("#backup-now");
  b.disabled = true;
  b.textContent = "저장 중…";
  chrome.runtime.sendMessage({ type: "backup-now" }, (res) => {
    b.disabled = false;
    b.textContent = res?.error ? "실패" : res?.skipped === "empty" ? "저장할 게 없어요" : "저장됨!";
    setTimeout(() => (b.textContent = "지금 백업"), 1500);
  });
});

$("#backup-toggle").addEventListener("click", () => {
  const panel = $("#backup-panel");
  panel.hidden = !panel.hidden;
  $("#backup-toggle").textContent = panel.hidden ? "백업 / 복원 ›" : "백업 / 복원 ⌄";
  if (!panel.hidden) panel.scrollIntoView({ block: "end" });
});
