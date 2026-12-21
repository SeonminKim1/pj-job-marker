// 사이트별 설정. 새 사이트를 추가할 때는 여기에 항목을 넣고
// manifest.json 의 content_scripts.matches 에 도메인을 추가하면 됩니다.
//
// host:          location.hostname 에 대한 정규식
// cards:         공고 카드(표시할 영역) CSS 선택자
// singlePostingCard: true 면 cards 대신 "공고(linkId) 하나만 담은 가장 바깥 상자"를 카드로 봄.
//                카드 모양이 제각각이거나 클래스 이름이 자동 생성되는 사이트용 (linkId 필요)
// linkId(a):     공고 링크 → 공고 id
// 기업명(nameAttr / cardName / cardNameImgAlt)은 🔍 리뷰 검색과 목록 표시에 쓰임
// nameAttr:      카드에 기업명이 속성으로 들어있는 경우 그 속성 이름 (가장 정확, 배열이면 앞에서부터 우선)
// cardName:      카드 안에서 기업명이 적힌 요소 선택자 (배열이면 앞에서부터 우선)
// cardNameImgAlt: 기업명을 못 찾으면 카드 안 img 의 alt 를 기업명으로 사용
// postingLinks:  공고 링크 선택자 (공고 단위 표시용)
// posting(card): 카드에서 공고 정보 { id, title, url } 를 뽑는 함수
// detailPostingId(): 지금 페이지가 공고 상세라면 그 공고 id
// pageCompany(): 카드 안에 기업명이 없을 때 페이지에서 읽는 기업명 (기업 채용 페이지 등)
window.JB_SITES = [
  {
    id: "wanted",
    host: /(^|\.)wanted\.co\.kr$/,
    // 목록 구조: li > div[data-cy="job-card"] > a[href="/wd/123"]
    //          기업명/공고명은 북마크 버튼의 data-company-name / data-position-name 속성에 있음
    // 검색 결과 등 다른 모양의 카드는 "공고(/wd/) 하나만 담은 가장 바깥 상자"를 카드로 본다.
    // (예전엔 a[href*="/wd/"] 자체를 카드로 봐서 링크 영역만 작게 표시되는 문제가 있었음)
    // 포지션맵(/position-map): 공고 링크가 없는 클릭 상자.
    //   wanted-main.js 가 React 데이터에서 공고 번호를 찾아 카드 상자에 data-jb-wpid / -wtitle / -wcompany 로 적어 둠
    //   (목록 카드 썸네일의 data-impression-position-id 는 wanted-main.js 가 안 돌 때를 위한 예비)
    //   공고를 고르면 주소에 ?position=123 이 붙음 (상세 패널)
    cards: 'li:has(> [data-cy="job-card"]), [data-jb-wpid]',
    singlePostingCard: true,
    postingLinks: 'a[href*="/wd/"], [data-jb-wpid], [data-impression-position-id]',
    linkId(a) {
      const pid = a.getAttribute("data-jb-wpid") || a.getAttribute("data-impression-position-id");
      if (pid) return /^\d+$/.test(pid) ? `wanted:${pid}` : null;
      const m = (a.getAttribute("href") || "").match(/\/wd\/(\d+)/);
      return m ? `wanted:${m[1]}` : null;
    },
    nameAttr: ["data-company-name", "data-jb-wcompany", "data-impression-company-name"],
    cardName: '[class*="JobCard__body__description"] span, [class*="companyName"], [class*="CompanyName"]',
    posting(card) {
      const links = card.matches(this.postingLinks) ? [card] : [...card.querySelectorAll(this.postingLinks)];
      const link = links.find((a) => this.linkId(a));
      if (!link) return null;
      const id = this.linkId(link);
      const title =
        card.querySelector("[data-position-name]")?.getAttribute("data-position-name") ||
        (card.matches("[data-jb-wtitle]") ? card : card.querySelector("[data-jb-wtitle]"))?.getAttribute("data-jb-wtitle") ||
        card.querySelector("[data-impression-position-name]")?.getAttribute("data-impression-position-name") ||
        card.querySelector('strong, [class*="position"]')?.textContent.trim() ||
        "";
      return { id, title, url: `https://www.wanted.co.kr/wd/${id.split(":")[1]}` };
    },
    detailPostingId() {
      let m = location.pathname.match(/\/wd\/(\d+)/);
      if (m) return `wanted:${m[1]}`;
      // 포지션맵에서 공고를 고른 상태
      if (location.pathname.startsWith("/position-map")) {
        m = (new URLSearchParams(location.search).get("position") || "").match(/^\d+$/);
        if (m) return `wanted:${m[0]}`;
      }
      return null;
    }
  },
  {
    id: "jobplanet",
    host: /(^|\.)jobplanet\.co\.kr$/,
    // 공고 카드 = 잡코리아/잡플래닛 공고로 가는 링크 전체
    // 기업명은 카드 안 첫 번째 span.jds-h4 (로고 img alt 에도 있음), 공고명은 h3
    // [data-jb-pid]: 공고 상세 화면 사이드바 카드 (jobplanet-main.js 가 공고 번호를 적어 둠)
    cards: 'a[href*="jobkorea.co.kr/Recruit/GI_Read"], a[href*="posting_ids"], a[href*="job_postings"], [data-jb-pid]',
    cardName: "span.jds-h4",
    cardNameImgAlt: true,
    postingLinks: 'a[href*="jobkorea.co.kr/Recruit/GI_Read"], a[href*="posting_ids"], a[href*="job_postings"], [data-jb-pid]',
    posting(card) {
      const pid = card.getAttribute("data-jb-pid");
      if (pid) {
        return {
          id: `jobplanet:${pid}`,
          title: card.querySelector("h3")?.textContent.trim() || "",
          url: `https://www.jobplanet.co.kr/job/search?posting_ids%5B%5D=${pid}`
        };
      }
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
    id: "jobkorea",
    host: /(^|\.)jobkorea\.co\.kr$/,
    // 잡코리아는 페이지마다 카드 모양이 다르다.
    //   채용정보 목록: tr[data-gno] / 검색 결과: CardJob / 기업 채용 페이지: div.list-item[data-gno]
    // 위 카드가 없으면 "공고(GI_Read) 하나만 담은 가장 바깥 상자"를 카드로 본다.
    // 공고 id 는 잡플래닛 목록(잡코리아 공고 링크)과 같은 jobkorea:번호 라서 표시가 공유된다.
    cards: 'tr[data-gno], [data-sentry-component="CardJob"], div.list-item[data-gno]',
    postingLinks: 'a[href*="GI_Read/"]',
    singlePostingCard: true,
    linkId(a) {
      const id = this.gno(a);
      return id ? `jobkorea:${id}` : null;
    },
    gno(a) {
      const m = (a.getAttribute("href") || "").match(/GI_Read\/(\d+)/i);
      return m ? m[1] : null;
    },
    // 목록: td.tplCo / 검색 결과: 제목 아래 회색 글자 (로고 없는 광고 카드 포함)
    cardName: ["td.tplCo a", ".tplCo", "a > span.truncate.text-gray700", 'a[href*="Co_Read"]'],
    cardNameImgAlt: true, // 위에서 못 찾으면 로고 alt: "㈜티빙 로고" → "㈜티빙"
    pageCompany() {
      // 기업 페이지: 예전 /Co_Read/... 또는 지금 /company/16153857/ (기업정보·채용·연봉 등 탭)
      if (!/\/(Co_Read|company)\//i.test(location.pathname)) return "";
      // 탭마다 제목 모양이 달라서, 모든 탭에 있는 숨은 입력값을 먼저 쓴다
      const hidden = document.getElementById("corpHistName")?.value?.trim();
      if (hidden) return hidden;
      // 제목: "㈜아이티센클로잇 채용 - 2026년 진행 중인 공고 총 3건 | 잡코리아"
      //       "(주)엑셈 2026년 기업정보 - 직원수, 근무환경, 복리후생 등 | 잡코리아"
      const m = document.title.match(/^(.+?)\s*(?:\d{4}년\s*)?(?:채용|기업정보)\s*-/);
      return m ? m[1].trim() : "";
    },
    posting(card) {
      const links = (card.matches(this.postingLinks) ? [card] : [...card.querySelectorAll(this.postingLinks)]).filter((a) => this.gno(a));
      if (!links.length) return null;
      const id = this.gno(links[0]);
      const title =
        card.querySelector('.tplTit strong a, [data-sentry-component="Title"], dt.tit, strong a')?.textContent.trim() ||
        links.map((a) => a.textContent.trim()).sort((x, y) => y.length - x.length)[0] ||
        "";
      return { id: `jobkorea:${id}`, title: title.replace(/\s+/g, " ").trim(), url: `https://www.jobkorea.co.kr/Recruit/GI_Read/${id}` };
    },
    detailPostingId() {
      const m = location.pathname.match(/\/GI_Read\/(\d+)/i);
      return m ? `jobkorea:${m[1]}` : null;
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
    singlePostingCard: true,
    cardName: [".corp_name a", ".company_nm a", ".corp_name", ".company_nm", ".corp", ".company_name"],
    cardNameImgAlt: true,
    posting(card) {
      const links = card.matches(this.postingLinks) ? [card] : [...card.querySelectorAll(this.postingLinks)];
      const id = links.map((a) => this.recIdx(a)).find(Boolean);
      if (!id) return null;
      // "홈페이지 지원" 같은 지원 버튼 링크의 title 은 제외
      const title =
        card.querySelector(".job_tit a, .job_tit, strong.tit, .tit")?.textContent.trim() ||
        links.find((a) => a.title && !/지원$/.test(a.title.trim()))?.title ||
        links.map((a) => a.textContent.trim()).sort((x, y) => y.length - x.length)[0] ||
        "";
      return { id: `saramin:${id}`, title: title.replace(/\s+/g, " ").trim(), url: `https://www.saramin.co.kr/zf_user/jobs/relay/view?rec_idx=${id}` };
    },
    detailPostingId() {
      if (!/\/jobs\/(relay\/)?view/.test(location.pathname)) return null;
      const id = new URLSearchParams(location.search).get("rec_idx");
      return id ? `saramin:${id}` : null;
    }
  },
  {
    id: "remember",
    host: /(^|\.)rememberapp\.co\.kr$/,
    // 리멤버 커리어 카드 3종 (모두 a[href="/job/posting/123"] 안)
    //   격자형: header > div(제목) + div(회사) / 슬라이드형: p(회사) + h3(제목) / 목록형: p(회사) + h4(제목)
    // 클래스 이름이 자동 생성(sc-xxxx)이라 쓰지 않고, 공고 번호로 카드를 찾는다.
    postingLinks: 'a[href*="/job/posting/"]',
    singlePostingCard: true,
    linkId(a) {
      const m = (a.getAttribute("href") || "").match(/\/job\/posting\/(\d+)/);
      return m ? `remember:${m[1]}` : null;
    },
    cardName: ["header > div:nth-child(2)", "p"],
    cardNameImgAlt: false,
    posting(card) {
      const links = card.matches(this.postingLinks) ? [card] : [...card.querySelectorAll(this.postingLinks)];
      const id = links.map((a) => this.linkId(a)).find(Boolean);
      if (!id) return null;
      const title =
        ["header > div:first-child", "h3", "h4"].map((sel) => card.querySelector(sel)?.textContent.trim()).find(Boolean) ||
        links.map((a) => a.textContent.trim()).sort((x, y) => y.length - x.length)[0] ||
        "";
      return { id, title: title.replace(/\s+/g, " ").trim(), url: `https://career.rememberapp.co.kr/job/posting/${id.split(":")[1]}` };
    },
    detailPostingId() {
      const m = location.pathname.match(/\/job\/posting\/(\d+)/);
      return m ? `remember:${m[1]}` : null;
    }
  },
  {
    id: "groupby",
    host: /(^|\.)groupby\.kr$/,
    // 그룹바이: 카드 = 공고 링크(/positions/123) + 회사 정보(/startups/45) + 이미지 묶음
    // 클래스 이름이 자동 생성(sc-xxxx)이라 공고 번호로 카드를 찾는다.
    postingLinks: 'a[href*="/positions/"]',
    singlePostingCard: true,
    linkId(a) {
      const m = (a.getAttribute("href") || "").match(/\/positions\/(\d+)/);
      return m ? `groupby:${m[1]}` : null;
    },
    cardName: ['a[href*="/startups/"] span'],
    cardNameImgAlt: true, // "레브잇 로고" → "레브잇"
    posting(card) {
      const links = (card.matches(this.postingLinks) ? [card] : [...card.querySelectorAll(this.postingLinks)]).filter((a) => this.linkId(a));
      if (!links.length) return null;
      const id = this.linkId(links[0]);
      // 카드마다 제목 위치가 달라서(목록: 첫 줄, 홈: 4번째 줄) 글자가 가장 큰 줄을 제목으로 본다.
      // noscript 안의 이미지 코드는 제외
      let title = "";
      let best = -1;
      for (const el of links[0].querySelectorAll("span, div, p, h1, h2, h3, h4, strong")) {
        if (el.closest("noscript") || [...el.children].some((c) => c.tagName !== "BR" && c.tagName !== "NOSCRIPT")) continue;
        const text = el.textContent.trim();
        if (text.length < 2) continue;
        const cs = getComputedStyle(el);
        const score = parseFloat(cs.fontSize) * 1000 + parseInt(cs.fontWeight || "400", 10);
        if (score > best) { best = score; title = text; }
      }
      return { id, title: title.replace(/\s+/g, " ").trim(), url: `https://groupby.kr/positions/${id.split(":")[1]}` };
    },
    detailPostingId() {
      const m = location.pathname.match(/^\/positions\/(\d+)/);
      return m ? `groupby:${m[1]}` : null;
    }
  }
];
