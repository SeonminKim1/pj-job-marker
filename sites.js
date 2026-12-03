// 사이트별 설정. 새 사이트를 추가할 때는 여기에 항목을 넣고
// manifest.json 의 content_scripts.matches 에 도메인을 추가하면 됩니다.
//
// host:          location.hostname 에 대한 정규식
// cards:         공고 카드(표시할 영역) CSS 선택자
// 기업명(nameAttr / cardName / cardNameImgAlt)은 🔍 리뷰 검색과 목록 표시에 쓰임
// nameAttr:      카드에 기업명이 속성으로 들어있는 경우 그 속성 이름 (가장 정확)
// cardName:      카드 안에서 기업명이 적힌 요소 선택자 (호버 버튼용)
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
  }
];
