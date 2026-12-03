// 사이트별 설정. 새 사이트를 추가할 때는 여기에 항목을 넣고
// manifest.json 의 content_scripts.matches 에 도메인을 추가하면 됩니다.
//
// host:          location.hostname 에 대한 정규식
// cards:         공고 카드(표시할 영역) CSS 선택자
// cardOf(el):    (cards 대신) el 이 속한 공고 카드를 직접 찾는 함수. 카드 모양이 제각각인 사이트용
// 기업명(nameAttr / cardName / cardNameImgAlt)은 🔍 리뷰 검색과 목록 표시에 쓰임
// nameAttr:      카드에 기업명이 속성으로 들어있는 경우 그 속성 이름 (가장 정확)
// cardName:      카드 안에서 기업명이 적힌 요소 선택자 (배열이면 앞에서부터 우선)
// cardNameImgAlt: 기업명을 못 찾으면 카드 안 img 의 alt 를 기업명으로 사용
// postingLinks:  공고 링크 선택자 (공고 단위 표시용)
// posting(card): 카드에서 공고 정보 { id, title, url } 를 뽑는 함수
// detailPostingId(): 지금 페이지가 공고 상세라면 그 공고 id
window.JB_SITES = [
  {
    id: "wanted",
    host: /(^|\.)wanted\.co\.kr$/,
    // 실제 구조: li > div[data-cy="job-card"] > a[href="/wd/123"]
    //          기업명/공고명은 북마크 버튼의 data-company-name / data-position-name 속성에 있음
    cards: 'li:has(> [data-cy="job-card"]), [data-cy="job-card"], a[href*="/wd/"]',
    nameAttr: "data-company-name",
    cardName: '[class*="JobCard__body__description"] span, [class*="companyName"], [class*="CompanyName"]',
    postingLinks: 'a[href*="/wd/"]',
    posting(card) {
      const a = card.matches('a[href*="/wd/"]') ? card : card.querySelector('a[href*="/wd/"]');
      const m = a && (a.getAttribute("href") || "").match(/\/wd\/(\d+)/);
      if (!m) return null;
      const title =
        card.querySelector("[data-position-name]")?.getAttribute("data-position-name") ||
        card.querySelector('strong, [class*="position"]')?.textContent.trim() ||
        "";
      return { id: `wanted:${m[1]}`, title, url: `https://www.wanted.co.kr/wd/${m[1]}` };
    },
    detailPostingId() {
      const m = location.pathname.match(/\/wd\/(\d+)/);
      return m ? `wanted:${m[1]}` : null;
    }
  },
  {
    id: "jobplanet",
    host: /(^|\.)jobplanet\.co\.kr$/,
    // 공고 카드 = 잡코리아/잡플래닛 공고로 가는 링크 전체
    // 기업명은 카드 안 첫 번째 span.jds-h4 (로고 img alt 에도 있음), 공고명은 h3
    cards: 'a[href*="jobkorea.co.kr/Recruit/GI_Read"], a[href*="posting_ids"], a[href*="job_postings"]',
    cardName: "span.jds-h4",
    cardNameImgAlt: true,
    postingLinks: 'a[href*="jobkorea.co.kr/Recruit/GI_Read"], a[href*="posting_ids"], a[href*="job_postings"]',
    posting(card) {
      const a = card.matches("a[href]") ? card : card.querySelector(this.postingLinks);
      const href = a?.href || "";
      let id = null;
      let m = href.match(/GI_Read\/(\d+)/);
      if (m) id = `jobkorea:${m[1]}`;
      else if ((m = decodeURIComponent(href).match(/posting_ids\[\]=(\d+)/) || href.match(/job_postings\/(\d+)/))) id = `jobplanet:${m[1]}`;
      if (!id) return null;
      return { id, title: card.querySelector("h3")?.textContent.trim() || "", url: href };
    }
  },
  {
    id: "saramin",
    host: /(^|\.)saramin\.co\.kr$/,
    // 사람인은 페이지마다 카드 모양이 제각각(div.item_recruit, div.list_item, li.item ...)이라
    // "공고(rec_idx) 하나만 담고 있는 가장 바깥 상자"를 카드로 본다.
    postingLinks: 'a[href*="rec_idx="]',
    linkId(a) {
      const id = this.recIdx(a);
      return id ? `saramin:${id}` : null;
    },
    recIdx(a) {
      const m = (a.getAttribute("href") || "").match(/rec_idx=(\d+)/);
      return m ? m[1] : null;
    },
    cardOf(el, isCardSized) {
      let node = el.nodeType === 1 ? el : el.parentElement;
      let best = null;
      for (let depth = 0; node && node !== document.body && depth < 15; depth++) {
        const ids = new Set();
        if (node.matches(this.postingLinks)) ids.add(this.recIdx(node));
        for (const a of node.querySelectorAll(this.postingLinks)) {
          ids.add(this.recIdx(a));
          if (ids.size > 1) break;
        }
        ids.delete(null);
        if (ids.size > 1) break;              // 공고가 2개 이상 → 목록 영역, 더 올라가지 않음
        if (ids.size === 1 && isCardSized(node)) best = node;
        node = node.parentElement;
      }
      return best;
    },
    cardName: [".corp_name a", ".company_nm a", ".corp_name", ".company_nm", ".corp", ".company_name"],
    cardNameImgAlt: true,
    posting(card) {
      const links = card.matches(this.postingLinks) ? [card] : [...card.querySelectorAll(this.postingLinks)];
      const id = links.map((a) => this.recIdx(a)).find(Boolean);
      if (!id) return null;
      const title =
        links.find((a) => a.title)?.title ||
        card.querySelector(".job_tit, strong.tit, .tit")?.textContent.trim() ||
        links.map((a) => a.textContent.trim()).sort((x, y) => y.length - x.length)[0] ||
        "";
      return { id: `saramin:${id}`, title: title.replace(/\s+/g, " ").trim(), url: `https://www.saramin.co.kr/zf_user/jobs/relay/view?rec_idx=${id}` };
    },
    detailPostingId() {
      if (!/\/jobs\/(relay\/)?view/.test(location.pathname)) return null;
      const id = new URLSearchParams(location.search).get("rec_idx");
      return id ? `saramin:${id}` : null;
    }
  }
];
