# pj-job-marker

> **만든 이유**: 여러 채용 사이트에서 공고를 많이 보다 보면, 이미 본 공고인지 헷갈려서 같은 공고를 또 열어 보게 됩니다. 그 시간을 줄이려고 만들었습니다.

채용공고에 **♥ 관심 · 🤔 고민 · ✕ 패스**를 클릭 한 번으로 표시하는 크롬 확장 프로그램입니다.
한 번 표시한 공고는 다시 볼 때 자동으로 표시되어 있어서, 이미 걸러낸 공고를 또 읽지 않아도 됩니다.

지원 사이트: **원티드**, **잡플래닛**, **사람인**, **리멤버**, **그룹바이**

## 미리보기

관심(초록) · 고민(노랑) · 패스(X), 마우스를 올린 카드에는 버튼이 뜹니다.

<table>
  <tr>
    <td width="50%" align="center" valign="top"><b>카드 위 버튼 (확대)</b><br><img src="docs/images/buttons.png" width="100%" alt="버튼 확대"></td>
    <td width="50%" align="center" valign="top"><b>공고 목록 - 원티드</b><br><img src="docs/images/wanted-list.png" width="100%" alt="원티드"></td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top"><b>공고 목록 - 잡플래닛</b><br><img src="docs/images/jobplanet-list.png" width="100%" alt="잡플래닛"></td>
    <td width="50%" align="center" valign="top"><b>공고 목록 - 리멤버</b><br><img src="docs/images/remember-list.png" width="100%" alt="리멤버"></td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top"><b>공고 목록 - 그룹바이</b><br><img src="docs/images/groupby-list.png" width="100%" alt="그룹바이"></td>
    <td width="50%" align="center" valign="top"><b>공고 목록 - 사람인</b><br><img src="docs/images/saramin-search.png" width="100%" alt="사람인"></td>
  </tr>
</table>

<table>
  <tr>
    <td width="50%" align="center" valign="top"><b>공고 상세 페이지</b><br><img src="docs/images/wanted-detail.png" width="100%" alt="상세 배너"><br>표시한 공고를 열면 위쪽에 배너가 뜹니다.</td>
    <td width="50%" align="center" valign="top"><b>공고 메모장 (팝업)</b><br><img src="docs/images/popup.png" width="260" alt="공고 메모장"><br>누르면 상세 페이지로 이동 (예시 데이터)</td>
  </tr>
</table>

## 설치

1. 저장소를 내려받습니다: `git clone https://github.com/SeonminKim1/pj-job-marker.git`
2. 크롬에서 `chrome://extensions`를 열고 **개발자 모드**를 켭니다.
3. **압축해제된 확장 프로그램 로드**를 누르고 내려받은 폴더를 선택합니다.

업데이트할 때는 `git pull` 후 확장의 🔄 새로고침을 누르고, 열려 있는 채용 사이트 탭도 새로고침하세요.

## 사용법

- **표시하기**: 공고 카드에 마우스를 올리면 `[♥ 관심] [🤔 고민] [✕ 패스] [🔍 리뷰]` 버튼이 뜹니다.
- **🔍 리뷰**: 그 기업을 **잡플래닛**에서 검색한 새 탭이 열립니다.
- **공고 메모장**: 확장 아이콘을 누르면 표시한 공고 목록이 나옵니다. 공고를 누르면 상세 페이지가 새 탭으로 열립니다.
- **패스한 공고**: 메모장에서 X 표시와 숨기기 중에 고를 수 있습니다.
- **백업 / 복원**: 메모장의 백업 / 복원에서 다른 PC로 옮길 수 있습니다.

데이터는 브라우저 안(`chrome.storage.local`)에만 저장되고, 외부로 보내지 않습니다.

## 새 사이트 추가

1. `sites.js`에 공고 카드 선택자와 공고 정보(ID·제목·링크)를 뽑는 함수를 추가합니다.
2. `manifest.json`의 `matches`에 그 사이트 도메인을 추가합니다.

기존 설정을 참고하면 됩니다. 카드 모양이 제각각이거나 클래스 이름이 자동 생성되는 사이트는 사람인·리멤버·그룹바이처럼 `singlePostingCard: true`와 `linkId`를 쓰면 됩니다.
