// 원티드 포지션맵(/position-map)의 공고 카드는 링크(<a>)가 아니라 클릭 상자라서
// 기업 상세 패널의 공고 목록에는 공고 번호가 화면에 없다.
// 페이지(React) 데이터에서 공고 번호·공고명·기업명을 찾아 카드 상자에
// data-jb-wpid / data-jb-wtitle / data-jb-wcompany 로 적어 두면 content.js 가 읽는다.
// 페이지와 같은 공간(world: MAIN)에서 실행되어야 React 데이터를 볼 수 있다.
(() => {
  if (!location.pathname.startsWith("/position-map")) return;

  const fiberOf = (el) => {
    const key = Object.keys(el).find((k) => k.startsWith("__reactFiber"));
    return key ? el[key] : null;
  };
  const isId = (v) => v != null && /^\d+$/.test(String(v));

  // 공고 카드 컴포넌트의 props 에서 { id, title, company } 를 뽑음
  //   기업 상세 패널: { positionId, title, companyName, setSelectedPositionId }
  //   검색 목록 카드: { position: { id, name, company: { name } }, observeRef }
  function postingOf(p) {
    if (!p || typeof p !== "object") return null;
    if (isId(p.positionId) && "setSelectedPositionId" in p) {
      return { id: String(p.positionId), title: p.title || "", company: p.companyName || "" };
    }
    if (p.position && isId(p.position.id) && "observeRef" in p) {
      return { id: String(p.position.id), title: p.position.name || "", company: p.position.company?.name || "" };
    }
    return null;
  }

  // el 이 공고 카드 컴포넌트의 "가장 바깥 DOM 상자"이면 그 공고 정보를 돌려줌
  // (el 의 fiber 에서 위로 올라가다 다른 DOM 요소를 만나기 전에 카드 컴포넌트가 나오면 맨 바깥 상자)
  function rootPosting(el) {
    let f = fiberOf(el);
    f = f && f.return;
    for (let i = 0; i < 20 && f; i++, f = f.return) {
      if (typeof f.type === "string") return null; // 다른 DOM 요소 → el 은 바깥 상자가 아님
      const info = postingOf(f.memoizedProps);
      if (info) return info;
    }
    return null;
  }

  function findCard(start) {
    for (let el = start, d = 0; el && el !== document.body && d < 8; el = el.parentElement, d++) {
      const info = rootPosting(el);
      if (info) return { el, info };
    }
    return null;
  }

  function setAttr(el, name, value) {
    if (el.getAttribute(name) !== value) el.setAttribute(name, value);
  }

  function tag() {
    // 기업 상세 패널: 카드마다 북마크 버튼 / 목록 카드: 썸네일에 data-impression-position-id
    // 가상 스크롤이 상자를 재사용하므로 매번 다시 확인한다
    const starts = document.querySelectorAll('button[aria-label^="북마크"], [data-impression-position-id]');
    for (const s of starts) {
      const found = findCard(s.parentElement || s);
      if (!found) continue;
      setAttr(found.el, "data-jb-wpid", found.info.id);
      setAttr(found.el, "data-jb-wtitle", found.info.title);
      setAttr(found.el, "data-jb-wcompany", found.info.company);
    }
  }

  let t = null;
  new MutationObserver(() => { if (!t) t = setTimeout(() => { t = null; tag(); }, 200); })
    .observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-impression-position-id"] });
  tag();
})();
