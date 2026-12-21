// 자동 백업
// 표시한 공고·기업 패스가 바뀌면 1분 뒤 다운로드 폴더에 JSON 으로 저장한다.
//   ~/Downloads/job-blocker-backup/backup-latest.json   (항상 최신, 덮어씀)
//   ~/Downloads/job-blocker-backup/backup-YYYY-MM-DD.json (날짜별, 그날 마지막 상태)
// 확장은 다운로드 폴더 밖에는 파일을 쓸 수 없다.
// 확장을 지우거나 폴더 경로가 바뀌면 chrome.storage 가 비므로, 이 파일을 팝업의 "복원"에 붙여넣으면 된다.
const FOLDER = "job-blocker-backup";
const ALARM = "jb-backup";

function today() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function download(filename, json) {
  return new Promise((resolve, reject) => {
    chrome.downloads.download(
      {
        url: "data:application/json;charset=utf-8," + encodeURIComponent(json),
        filename: `${FOLDER}/${filename}`,
        conflictAction: "overwrite",
        saveAs: false
      },
      (id) => {
        if (chrome.runtime.lastError || id == null) return reject(chrome.runtime.lastError);
        const done = (delta) => {
          if (delta.id !== id || !delta.state || delta.state.current === "in_progress") return;
          chrome.downloads.onChanged.removeListener(done);
          // 파일은 남기고 크롬 다운로드 목록에서만 지움 (목록이 백업으로 도배되지 않게)
          chrome.downloads.erase({ id });
          delta.state.current === "complete" ? resolve() : reject(new Error("download interrupted"));
        };
        chrome.downloads.onChanged.addListener(done);
      }
    );
  });
}

async function backup({ force = false } = {}) {
  const { postings = [], companies = [], backupHash = "" } = await chrome.storage.local.get(["postings", "companies", "backupHash"]);
  if (!postings.length && !companies.length) return { skipped: "empty" }; // 빈 데이터로 기존 백업을 덮어쓰지 않음
  const json = JSON.stringify({ postings, companies, savedAt: new Date().toISOString() }, null, 2);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify({ postings, companies })));
  const hash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  if (!force && hash === backupHash) return { skipped: "unchanged" };

  // 다운로드 말풍선이 뜨지 않게 잠깐 끔
  await chrome.downloads.setUiOptions({ enabled: false }).catch(() => {});
  try {
    await download("backup-latest.json", json);
    await download(`backup-${today()}.json`, json);
  } finally {
    await chrome.downloads.setUiOptions({ enabled: true }).catch(() => {});
  }
  const backupAt = Date.now();
  await chrome.storage.local.set({ backupHash: hash, backupAt, backupError: "" });
  return { backupAt };
}

async function runBackup(opts) {
  try {
    return await backup(opts);
  } catch (e) {
    const backupError = String(e?.message || e || "알 수 없는 오류");
    await chrome.storage.local.set({ backupError });
    return { error: backupError };
  }
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !(changes.postings || changes.companies)) return;
  // 연달아 표시해도 마지막 변경 1분 뒤 한 번만 저장
  chrome.alarms.create(ALARM, { delayInMinutes: 1 });
});

chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === ALARM) runBackup();
});

// 설치·업데이트·브라우저 시작 때도 바뀐 게 있으면 저장
chrome.runtime.onInstalled.addListener(() => runBackup());
chrome.runtime.onStartup.addListener(() => runBackup());

// 팝업의 "지금 백업" 버튼
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type !== "backup-now") return;
  runBackup({ force: true }).then(sendResponse);
  return true;
});
