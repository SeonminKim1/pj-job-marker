// 잡플래닛 공고 상세 화면의 사이드바 목록은 링크(<a>)가 아니라 버튼이라 공고 번호가 화면에 없다.
// 페이지(React) 데이터에서 공고 번호를 찾아 카드에 data-jb-pid 로 적어 두면 content.js 가 읽는다.
// 페이지와 같은 공간(world: MAIN)에서 실행되어야 React 데이터를 볼 수 있다.
(() => {
  function postingIdOf(el) {
    const key = Object.keys(el).find((k) => k.startsWith("__reactFiber"));
    let f = key && el[key];
    for (let i = 0; i < 12 && f; i++, f = f.return) {
      const p = f.memoizedProps;
      if (p && typeof p === "object" && p.jobPostingId != null && /^\d+$/.test(String(p.jobPostingId))) return String(p.jobPostingId);
    }
    return null;
  }
  function tag() {
    // 링크로 된 카드는 content.js 가 원래 방식으로 처리하므로, 링크 밖의 제목(h3) 있는 버튼만 본다
    for (const btn of document.querySelectorAll("button:not([data-jb-pid-done])")) {
      if (btn.closest("a") || !btn.querySelector("h3")) continue;
      btn.setAttribute("data-jb-pid-done", "");
      const id = postingIdOf(btn);
      if (id && btn.parentElement) btn.parentElement.setAttribute("data-jb-pid", id);
    }
  }
  let t = null;
  new MutationObserver(() => { if (!t) t = setTimeout(() => { t = null; tag(); }, 200); })
    .observe(document.documentElement, { childList: true, subtree: true });
  tag();
})();
