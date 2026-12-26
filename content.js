(() => {
  // 공고 단위로 관심 / 고민 / 패스 를 표시한다.
  // 내부 키: like(관심) / hold(고민) / block(패스) / reject(탈락: 지원했다가 떨어진 공고)
  const ATTR = { block: "data-jb-blocked", like: "data-jb-liked", hold: "data-jb-hold", reject: "data-jb-rejected" };
  const MARKED = "[data-jb-blocked], [data-jb-liked], [data-jb-hold], [data-jb-rejected]";
  const EXTRA_ATTRS = ["data-jb-label", "data-jb-static", "data-jb-flow", "data-jb-sig"];
  const TYPES = {
    like:  { label: "관심", icon: "💚", cls: "jb-l", banner: "💚 관심 표시한 공고예요" },
    hold:  { label: "고민", icon: "🤔", cls: "jb-h", banner: "🤔 고민 중인 공고예요" },
    block: { label: "패스", icon: "🙅", cls: "jb-b", banner: "🙅 패스한 공고예요" },
    reject: { label: "탈락", icon: "💔", cls: "jb-x", banner: "💔 탈락한 공고예요" }
  };
  const BAR_TYPES = ["like", "hold", "block"]; // 버튼바에 나오는 상태. 탈락(reject)은 공고 메모장에서만 바꿈
  const typeOf = (t) => (t === "like" || t === "hold" || t === "reject" ? t : "block");
  const site = (window.JB_SITES || []).find((s) => s.host.test(location.hostname)) || null;
  if (!site) return;
  const store = chrome.storage.local;
  const DEFAULTS = { postings: [], companies: [], enabled: true, mode: "mark" };

  let postings = new Map(); // 공고 id -> { id, title, company, url, memo, type }
  let companies = new Map(); // 기업 키 -> { name, addedAt }  (이 기업 공고는 모두 패스)
  let enabled = true;
  let lastUrl = location.href;
  let bannerSeen = new Set();

  // "(주)코드잇", "코드잇 주식회사", "코드잇" 을 같은 기업으로 보기 위한 키
  function companyKey(name) {
    return (name || "").replace(/\([^)]*\)|㈜|주식회사|유한회사/g, "").replace(/\s+/g, "").toLowerCase();
  }
  const companyOf = (card) => companies.get(companyKey(cardCompanyName(card)));
  const COMPANY_MARK = (c) => ({ type: "block", memo: "", label: "기업 패스", company: c.name });

  // ---------- 카드 찾기 ----------
  function isCardSized(el) {
    const r = el.getBoundingClientRect();
    return r.height >= 40 && r.width >= 100 && r.height <= Math.max(700, innerHeight * 0.8);
  }

  const CARD_BOUNDARY = new Set(["UL", "OL", "SECTION", "MAIN", "ASIDE", "NAV", "FORM"]);

  // 공고(linkId) 하나만 담고 있는 가장 바깥 상자 = 카드
  function singlePostingCard(el) {
    let node = el.nodeType === 1 ? el : el.parentElement;
    let best = null;
    for (let depth = 0; node && node !== document.body && depth < 15; depth++) {
      const ids = new Set();
      if (node.matches(site.postingLinks)) ids.add(site.linkId(node));
      for (const a of node.querySelectorAll(site.postingLinks)) {
        ids.add(site.linkId(a));
        if (ids.size > 2) break;
      }
      ids.delete(null);
      if (ids.size > 1) break; // 공고가 2개 이상 → 목록 영역이므로 더 올라가지 않음
      // 목록·구역 상자(제목이 붙은 section 등)는 카드가 아님 — 공고가 1개뿐인 목록에서 구역 전체가 잡히는 것 방지
      if (CARD_BOUNDARY.has(node.tagName)) break;
      if (ids.size === 1 && isCardSized(node)) best = node;
      if (node.tagName === "LI" && best) break; // 목록 항목 = 카드 한 장
      node = node.parentElement;
    }
    return best;
  }

  // 사이트 선택자에 맞는 가장 바깥쪽 카드
  function siteCard(el) {
    if (!el?.closest) return null;
    if (site.singlePostingCard) {
      // cards 가 있으면 그 카드를 먼저 쓰고, 없을 때만 공고 하나짜리 상자를 찾음
      const c = site.cards && el.closest(site.cards);
      return c && isCardSized(c) ? c : singlePostingCard(el);
    }
    let c = el.closest(site.cards);
    while (c) {
      const outer = c.parentElement && c.parentElement.closest(site.cards);
      if (outer && isCardSized(outer)) c = outer;
      else break;
    }
    return c && isCardSized(c) ? c : null;
  }

  // ---------- 표시 ----------
  function labelOf(p) {
    if (p.label) return p.label;
    const t = TYPES[typeOf(p.type)].label;
    return p.memo ? `${t} — ${p.memo}` : t;
  }

  function clearMark(el) {
    for (const a of Object.values(ATTR)) el.removeAttribute(a);
    for (const a of EXTRA_ATTRS) el.removeAttribute(a);
  }

  function mark(card, p) {
    const type = typeOf(p.type);
    const label = labelOf(p);
    const sig = `${type}|${label}`;
    if (card.getAttribute("data-jb-sig") === sig) return;
    clearMark(card);
    card.setAttribute(ATTR[type], "");
    card.setAttribute("data-jb-label", label);
    card.setAttribute("data-jb-sig", sig);
    const cs = getComputedStyle(card);
    if (cs.position === "static") card.setAttribute("data-jb-static", "");
    // 안쪽이 float 으로 배치된 카드는 상자 높이가 실제보다 작음 → 내용을 감싸도록
    if (cs.display === "block") card.setAttribute("data-jb-flow", "");
  }

  function unmarkAll() {
    document.querySelectorAll(MARKED).forEach(clearMark);
    document.getElementById("jb-banners")?.remove();
    bannerSeen = new Set();
  }

  // ---------- 상단 배너 (공고 상세 페이지) ----------
  function showBanner(p) {
    if (window.top !== window || bannerSeen.has(p.id)) return;
    bannerSeen.add(p.id);
    let wrap = document.getElementById("jb-banners");
    if (!wrap) {
      wrap = document.createElement("div");
      wrap.id = "jb-banners";
      wrap.className = "jb-ui";
      document.documentElement.appendChild(wrap);
    }
    const type = typeOf(p.type);
    const bar = document.createElement("div");
    bar.className = `jb-banner jb-banner-${type}`;
    const span = document.createElement("span");
    span.textContent = p.memo ? `${TYPES[type].banner} — ${p.memo}` : TYPES[type].banner;
    const close = document.createElement("button");
    close.textContent = "✕";
    close.title = "닫기";
    close.addEventListener("click", () => bar.remove());
    bar.append(span, close);
    wrap.appendChild(bar);
  }

  // ---------- 스캔 ----------
  function scan() {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      document.getElementById("jb-banners")?.remove();
      bannerSeen = new Set();
    }
    updatePageReview();
    if (!enabled || !document.body || (!postings.size && !companies.size)) return;

    document.querySelectorAll(site.postingLinks).forEach((a) => {
      // 링크만으로 공고 id를 알 수 있으면, 표시 안 한 공고는 카드 찾기를 건너뜀 (성능)
      // 기업 패스가 있으면 기업명을 봐야 하므로 건너뛰지 않음
      if (!companies.size && site.linkId && !postings.has(site.linkId(a)) && !a.closest("[data-jb-sig]")) return;
      const card = siteCard(a);
      if (!card) return;
      const info = site.posting(card);
      const c = companies.size ? companyOf(card) : null;
      const p = c ? COMPANY_MARK(c) : info && postings.get(info.id); // 기업 패스가 개별 표시보다 우선
      if (p) mark(card, p);
      else if (card.hasAttribute("data-jb-sig")) clearMark(card); // 무한스크롤로 카드가 재사용된 경우
    });

    if (site.detailPostingId) {
      const id = site.detailPostingId();
      const p = id && postings.get(id);
      if (p) showBanner(p);
    }
  }

  let timer = null;
  function scheduleScan() {
    if (timer) return;
    timer = setTimeout(() => { timer = null; scan(); }, 300);
  }

  // ---------- 설정 로드 ----------
  function applySettings(data) {
    postings = new Map();
    for (const p of data.postings || []) {
      if (p && p.id) postings.set(p.id, { ...p, type: typeOf(p.type) });
    }
    companies = new Map();
    for (const c of data.companies || []) {
      if (c && c.name) companies.set(companyKey(c.name), c);
    }
    enabled = data.enabled !== false;
    document.documentElement.setAttribute("data-jb-mode", data.mode === "hide" ? "hide" : "mark");
    unmarkAll();
    scan();
  }

  store.get(DEFAULTS, applySettings);
  chrome.storage.onChanged.addListener((_, area) => {
    if (area === "local" && alive()) store.get(DEFAULTS, applySettings);
  });

  new MutationObserver((muts) => {
    for (const m of muts) {
      if (m.target.closest?.(".jb-ui")) continue;
      scheduleScan();
      return;
    }
  }).observe(document.documentElement, { childList: true, subtree: true });

  const intervalId = setInterval(() => {
    if (!alive()) return clearInterval(intervalId);
    if (!document.hidden) scheduleScan();
  }, 3000);

  // ---------- 확장 연결 확인 ----------
  // 확장을 새로고침/업데이트하면 이미 열려 있던 탭의 스크립트는 연결이 끊긴다.
  function alive() {
    try { return !!chrome.runtime?.id; } catch { return false; }
  }
  function needReload() {
    toast("확장이 업데이트됐어요. 이 페이지를 새로고침(⌘R)해 주세요.");
  }

  // ---------- 저장 (클릭 한 번) ----------
  function saveList(key, mutator, message) {
    if (!alive()) return needReload();
    store.get({ [key]: [] }, (data) => {
      const list = data[key];
      const before = JSON.parse(JSON.stringify(list));
      store.set({ [key]: mutator(list) }, () => {
        toast(message, () => {
          if (!alive()) return needReload();
          store.set({ [key]: before });
        });
      });
    });
  }
  const savePostings = (mutator, message) => saveList("postings", mutator, message);

  function blockCompany(name) {
    saveList("companies", (list) => {
      if (!list.some((c) => companyKey(c.name) === companyKey(name))) list.push({ name, addedAt: Date.now() });
      return list;
    }, `🙅 기업 패스 — ${name}`);
  }

  function unblockCompany(name) {
    saveList("companies", (list) => list.filter((c) => companyKey(c.name) !== companyKey(name)), `기업 패스를 풀었어요 — ${name}`);
  }

  function setPosting(info, company, type) {
    savePostings((list) => {
      const existing = list.find((p) => p.id === info.id);
      if (existing) Object.assign(existing, { type, title: info.title || existing.title, url: info.url || existing.url, company: company || existing.company });
      else list.push({ id: info.id, title: info.title, company: company || "", url: info.url, memo: "", type, addedAt: Date.now() });
      return list;
    }, `${TYPES[type].icon} ${TYPES[type].label} — ${info.title || company || "공고"}`);
  }

  function clearPosting(info) {
    savePostings((list) => list.filter((p) => p.id !== info.id), `표시를 지웠어요 — ${info.title || "공고"}`);
  }

  // ---------- 잡플래닛 리뷰 검색 ----------
  function searchName(name) {
    // "(주)", "주식회사", "인핸스(Enhans)" 의 괄호 부분 등을 빼야 검색이 잘 됨
    const cleaned = name.replace(/\([^)]*\)|㈜|주식회사|유한회사/g, " ").replace(/\s+/g, " ").trim();
    return cleaned || name.trim();
  }

  function openReview(name) {
    const url = `https://www.jobplanet.co.kr/search?query=${encodeURIComponent(searchName(name))}`;
    window.open(url, "_blank", "noopener");
  }

  // 기업 페이지(공고 카드가 없을 수도 있음)에서는 화면 왼쪽 아래에 리뷰 버튼을 고정으로 띄운다 (오른쪽 아래는 사이트 상담 버튼과 겹침)
  function updatePageReview() {
    if (window.top !== window) return;
    const company = enabled && document.body && site.pageCompany ? site.pageCompany() : "";
    let b = document.getElementById("jb-page-review");
    if (!company) return b?.remove();
    if (b?.dataset.company === company) return;
    if (!b) {
      b = document.createElement("button");
      b.id = "jb-page-review";
      b.className = "jb-ui";
      b.addEventListener("click", () => openReview(b.dataset.company));
      document.documentElement.appendChild(b);
    }
    b.dataset.company = company;
    b.textContent = `🔍 ${searchName(company)} 리뷰`;
    b.title = `잡플래닛에서 ${company} 리뷰 검색`;
  }

  // ---------- 토스트 ----------
  let toastTimer = null;
  function toast(message, undo) {
    if (window.top !== window) return;
    let t = document.getElementById("jb-toast");
    if (!t) {
      t = document.createElement("div");
      t.id = "jb-toast";
      t.className = "jb-ui";
      document.documentElement.appendChild(t);
    }
    t.textContent = "";
    const span = document.createElement("span");
    span.textContent = message;
    t.appendChild(span);
    if (undo) {
      const b = document.createElement("button");
      b.textContent = "되돌리기";
      b.addEventListener("click", () => { undo(); t.remove(); });
      t.appendChild(b);
    }
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.remove(), 4000);
  }

  // ---------- 카드 위 호버 버튼 ----------
  function cardCompanyName(card) {
    // 배열이면 앞의 속성부터 우선
    for (const attr of [].concat(site.nameAttr || [])) {
      const a = card.matches(`[${attr}]`) ? card : card.querySelector(`[${attr}]`);
      if (a && a.getAttribute(attr)) return a.getAttribute(attr).trim();
    }
    if (site.cardName) {
      // 배열이면 앞의 선택자부터 우선
      for (const sel of [].concat(site.cardName)) {
        const el = card.querySelector(sel);
        if (el && el.textContent.trim()) return el.textContent.replace(/\s+/g, " ").trim();
      }
    }
    if (site.cardNameImgAlt) {
      const img = [...card.querySelectorAll("img[alt]")].find((i) => i.alt.trim());
      if (img && img.alt.trim()) return img.alt.replace(/\s*로고$/, "").trim(); // "OO 로고" → "OO"
    }
    if (site.pageCompany) return site.pageCompany() || "";
    return "";
  }

  let tools = null;
  let toolsCard = null;

  function makeButton(label, cls, title, onClick) {
    const b = document.createElement("button");
    // "💚 관심" → 아이콘 / 글자를 나눠 둠 (크기를 따로 조절)
    const i = label.indexOf(" ");
    const ic = document.createElement("span");
    ic.className = "jb-ic";
    ic.textContent = label.slice(0, i);
    const lb = document.createElement("span");
    lb.textContent = label.slice(i + 1);
    b.append(ic, lb);
    b.className = cls;
    b.title = title ? `${title}` : label;
    b.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      onClick();
      hideTools();
    });
    return b;
  }

  function hideTools() {
    if (tools) tools.style.display = "none";
    toolsCard = null;
  }

  function placeTools() {
    if (!tools || !toolsCard) return;
    const r = toolsCard.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) return hideTools();
    tools.style.top = `${Math.max(4, r.top + 6)}px`;
    // 오른쪽 끝 카드에서 버튼바가 화면 밖으로 잘리지 않게
    tools.style.left = `${Math.max(4, Math.min(r.left + 6, innerWidth - tools.offsetWidth - 8))}px`;
  }

  // 카드 폭의 80% 를 넘으면 단계적으로 줄임 (아이콘·글자는 항상 보임): 1) 상태 / 기업 두 줄 2) 여백 축소
  function fitTools() {
    const max = toolsCard.getBoundingClientRect().width * 0.8;
    const steps = ["jb-fit1", "jb-fit2"];
    tools.classList.remove(...steps);
    for (const step of steps) {
      if (tools.offsetWidth <= max) return;
      tools.classList.add(step);
    }
  }

  function showTools(card) {
    const post = site.posting(card);
    if (!post) return hideTools();
    const company = cardCompanyName(card);
    if (!tools) {
      tools = document.createElement("div");
      tools.id = "jb-tools";
      tools.className = "jb-ui";
      document.documentElement.appendChild(tools);
    }
    toolsCard = card;
    tools.textContent = "";
    const blockedCompany = company && companies.get(companyKey(company));
    // 버튼 묶음: 상태(관심·고민·패스) | 기업(기업 패스·리뷰)
    const group = () => { const d = document.createElement("div"); d.className = "jb-group"; return d; };
    const statusGroup = group();
    const companyGroup = group();
    if (blockedCompany) {
      // 기업 패스 중인 카드: 기업 패스 해제만 보여줌
      companyGroup.appendChild(makeButton("🙅 기업 패스 해제", "jb-c jb-on", `${blockedCompany.name} 의 공고 표시를 모두 풀기`, () => unblockCompany(blockedCompany.name)));
    } else {
      // 지금 상태는 진하게, 진한 버튼을 다시 누르면 해제.
      // 탈락한 공고는 메모장에서만 바꾸므로 상태 버튼을 빼서 실수로 덮어쓰지 않게 함
      const current = postings.get(post.id)?.type;
      for (const type of current === "reject" ? [] : BAR_TYPES) {
        const on = type === current;
        statusGroup.appendChild(makeButton(
          `${TYPES[type].icon} ${TYPES[type].label}`,
          `${TYPES[type].cls}${on ? " jb-on" : ""}`,
          on ? `${TYPES[type].label} 표시 해제` : `이 공고를 ${TYPES[type].label}(으)로 표시`,
          () => (on ? clearPosting(post) : setPosting(post, company, type))
        ));
      }
      if (company) {
        companyGroup.appendChild(makeButton("🙅 기업 패스", "jb-c", `${company} 의 공고를 모두 패스`, () => blockCompany(company)));
      }
    }
    if (company) {
      companyGroup.appendChild(makeButton("🔍 리뷰", "jb-r", `잡플래닛에서 ${company} 리뷰 검색`, () => openReview(company)));
    }
    if (!statusGroup.children.length && !companyGroup.children.length) return hideTools();
    if (statusGroup.children.length && companyGroup.children.length) {
      const sep = document.createElement("span");
      sep.className = "jb-sep";
      tools.append(statusGroup, sep, companyGroup);
    } else {
      tools.append(statusGroup.children.length ? statusGroup : companyGroup);
    }
    tools.title = [company, post.title].filter(Boolean).join(" · ");
    tools.style.display = "flex";
    fitTools();
    placeTools();
  }

  document.addEventListener("mouseover", (e) => {
    if (!enabled) return;
    if (e.target.closest?.("#jb-tools")) return;
    const card = siteCard(e.target);
    if (card === toolsCard) return;
    if (card) showTools(card);
    else hideTools();
  }, true);
  addEventListener("scroll", placeTools, { passive: true, capture: true });
  addEventListener("resize", placeTools);
})();
