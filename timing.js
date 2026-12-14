'use strict';
/* 시간 찍기. 노래를 들으며 소절이 시작될 때마다 버튼을 눌러 소절 시간을 기록한다.
 누른 순간이 그 소절의 시작이자 앞 소절의 끝이다. 마지막 소절이 끝나면 한 번 더 누른다.
 결과는 시간 줄만 바꾼 곡 파일 전체로 복사해서, GitHub의 곡 파일에 붙여넣는다. */
const LATE = 0.3;                // 소리를 듣고 누르기까지 늦는 시간. 시작은 이만큼 앞으로, 끝은 뒤로 넉넉하게 잡는다.
const TAPS_KEY = 'hitofushi-taps'; // 찍던 기록. 앱을 나갔다 와도 이어서 한다.
let tapping = null;              // { file, from: 시작한 소절, taps: [누른 시간], rate: 재생 속도 }

function tapState(song) {
  if (tapping?.file !== song.file) {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(TAPS_KEY)); } catch {}
    tapping = saved?.file === song.file ? saved : { file: song.file, from: 0, taps: [], rate: 1 };
  }
  return tapping;
}
const saveTaps = () => localStorage.setItem(TAPS_KEY, JSON.stringify(tapping));

// 소절 순서 → { start, end }. 마지막으로 누른 소절은 끝이 없으면 end가 null이다.
function tappedTimes(song, t) {
  const times = new Map();
  t.taps.forEach((at, n) => {
    const i = t.from + n;
    if (n > 0) times.get(i - 1).end = at + LATE;
    if (i < song.lines.length) times.set(i, { start: Math.max(0, at - LATE), end: null });
  });
  for (const [i, x] of times) if (x.end === null && song.lines[i].end > x.start) x.end = song.lines[i].end; // 원래 끝 시간이 더 늦으면 그대로 쓴다
  return times;
}
const clock = s => {
  s = Math.round(s * 10) / 10;
  const m = Math.floor(s / 60);
  return `${m}:${(s - m * 60).toFixed(1).padStart(4, '0')}`;
};
// 시간 줄만 바꾼 곡 파일 전체
function timedText(song, times) {
  const rows = song.text.replace(/^﻿/, '').split(/\r?\n/);
  for (const [i, x] of times) if (x.end !== null) rows[song.lines[i].no - 1] = `[${clock(x.start)} - ${clock(x.end)}]`;
  return rows.join('\n');
}

function timesView(song) {
  const t = tapState(song);
  $('#top').innerHTML = `<a class="back" href="#/${encodeURIComponent(song.file)}">‹ 소절 목록</a>`;
  return `<h1>시간 찍기</h1>
    <p class="sub">소절이 시작될 때마다 아래 버튼을 누르세요. 마지막 소절이 끝나면 한 번 더 누르세요.</p>
    <div class="playbar"><div class="row"><button id="play"></button><button id="rate">${t.rate === 1 ? '보통 속도' : '0.75배속'}</button></div>
      <p id="message" class="warn" role="status"></p><div id="nextTap"></div></div>
    <label>시작할 소절<select id="from">${song.lines.map((l, i) => `<option value="${i}" ${i === t.from ? 'selected' : ''}>${i + 1}. ${esc(l.ja)}</option>`).join('')}</select></label>
    <ol id="tapList" class="taps"></ol>
    <button id="copy" class="main wide">곡 파일 전체 복사</button><p id="copyNote" class="sub" role="status"></p>
    <p class="sub">GitHub에서 곡 파일을 열고 연필 버튼을 누른 뒤, 내용을 모두 지우고 붙여넣어 저장하세요.
      이 폰에 받아 둔 곡 파일을 바탕으로 만들어서, 그 뒤 GitHub에서 고친 내용이 있으면 덮어써요.</p>
    <button id="clearTaps" class="wide">기록 지우기</button>
    <div class="moves"><button id="undo">한 소절 되돌리기</button><button id="tap" class="main"></button></div>`;
}
// 누를 때마다 바뀌는 부분
function updateTimes(song) {
  const t = tapState(song), times = tappedTimes(song, t), at = t.from + t.taps.length, n = song.lines.length;
  $('#nextTap').innerHTML = at < n ? `<div class="sub">다음: ${at + 1}번 소절 시작</div><div class="ja" lang="ja">${lyricHtml(song.lines[at])}</div>`
    : at === n ? '<div class="sub">마지막 소절이 끝나면 누르세요</div>' : '<div class="sub">다 찍었어요. 아래에서 확인하고 복사하세요.</div>';
  $('#tapList').innerHTML = song.lines.map((l, i) => {
    const x = times.get(i), now = x ? (x.end === null ? `${clock(x.start)} - ?` : `${clock(x.start)} - ${clock(x.end)}`) : '';
    const old = l.start === null ? '시간 없음' : `${clock(l.start)} - ${clock(l.end)}`;
    const n = i - t.from; // 이 소절이 시작할 때 누른 기록의 순서
    const nudge = (k, name) => `<span class="nudge">${name} <button data-nudge="${k},-1" aria-label="${i + 1}번 소절 ${name} 0.1초 앞으로">−0.1</button><button data-nudge="${k},1" aria-label="${i + 1}번 소절 ${name} 0.1초 뒤로">+0.1</button></span>`;
    return `<li class="${i === at ? 'next' : x ? 'done' : ''}"><span class="ja" lang="ja">${esc(l.ja)}</span>
      <div class="row"><span class="when">${x ? `<b>${now}</b> <s>${old}</s>` : old}</span>
        ${hearTimes(song, t, times, i) ? `<button class="hear" data-hear="${i}" aria-label="${i + 1}번 소절 들어보기">${ICON.play}</button>` : ''}</div>
      ${x ? `<div class="row">${nudge(n, '시작')}${i === song.lines.length - 1 && n + 1 < t.taps.length ? nudge(n + 1, '끝') : ''}</div>` : ''}</li>`;
  }).join('');
  const last = [...times].find(([, x]) => x.end === null);
  $('#copyNote').textContent = last ? `${last[0] + 1}번 소절은 끝을 누르지 않아서 원래 시간 그대로 둬요.` : '';
  $('#undo').disabled = !t.taps.length;
  updateTap();
}
// 들어볼 구간. 새로 찍은 시간(보정 포함)이 먼저, 없으면 원래 시간. 둘 다 없으면 null
function hearTimes(song, t, times, i) {
  const x = times.get(i), l = song.lines[i];
  if (x) return x.end !== null && x.end > x.start ? x : null;
  return l.start !== null && l.end > l.start ? l : null;
}
// 찍은 지점 하나만 옮긴다. 그 지점을 경계로 하는 앞 소절의 끝과 이 소절의 시작만 바뀌고, 옆 지점은 넘지 못한다.
function nudgeTap(song, k, dir) {
  const t = tapState(song), at = Math.round((t.taps[k] + dir * 0.1) * 100) / 100;
  if (!(at > (t.taps[k - 1] ?? -Infinity) && at < (t.taps[k + 1] ?? Infinity) && at >= 0)) return;
  t.taps[k] = at;
  saveTaps();
  updateTimes(song);
}
function updateTap() {
  const btn = $('#tap');
  if (!btn) return;
  const t = tapping, at = t.from + t.taps.length, n = songs.find(s => s.file === t.file).lines.length;
  btn.textContent = at < n ? `${at + 1}번 소절 시작` : at === n ? '마지막 소절 끝' : '다 찍었어요';
  btn.disabled = at > n || !player.playing || player.line !== WHOLE_SONG; // 구간을 들어보는 중에는 찍지 않는다
  player.setRate(player.line === WHOLE_SONG ? t.rate : 1); // 구간은 보통 속도로 듣는다
}

function tapNow(song) {
  const t = tapState(song);
  if ($('#tap').disabled) return;
  const now = Math.round(player.now() * 100) / 100;
  if (now <= (t.taps.at(-1) ?? -1)) {
    $('#message').textContent = `앞 기록(${clock(t.taps.at(-1))})보다 이른 곳이에요. 노래를 그 뒤로 옮기거나 한 소절 되돌리세요.`;
    return;
  }
  $('#message').textContent = '';
  t.taps.push(now);
  saveTaps();
  updateTimes(song);
}
document.addEventListener('pointerdown', e => {
  // 손을 뗄 때가 아니라 닿는 순간에 기록해야 정확하다
  if (e.target.closest('#tap') && timingSong()) tapNow(timingSong());
});
document.addEventListener('click', e => {
  const song = timingSong(), btn = e.target.closest('button');
  if (!song || !btn) return;
  const t = tapState(song);
  // 처음 재생할 때와 구간을 들어본 뒤에는 찍던 곳 조금 전부터 듣는다. 이 다음에 app.js가 재생을 시작한다.
  if (btn.id === 'play' && (player.fresh || (player.line !== WHOLE_SONG && !player.playing))) {
    player.line = WHOLE_SONG;
    const from = t.taps.length ? t.taps.at(-1) : song.lines[t.from].start;
    if (from) player.seek(from - 3);
  } else if (btn.dataset.hear) {
    const x = hearTimes(song, t, tappedTimes(song, t), +btn.dataset.hear);
    if (x) player.hear(x.start, x.end);
  } else if (btn.dataset.nudge) {
    const [k, dir] = btn.dataset.nudge.split(',').map(Number);
    nudgeTap(song, k, dir);
  } else if (btn.id === 'tap' && e.detail === 0) tapNow(song); // 키보드로 누른 경우
  else if (btn.id === 'undo' && t.taps.length) {
    player.seek(t.taps.pop() - 3); // 지운 소절이 시작하기 조금 전으로 되감는다
    saveTaps();
    updateTimes(song);
  } else if (btn.id === 'rate') {
    t.rate = t.rate === 1 ? 0.75 : 1;
    btn.textContent = t.rate === 1 ? '보통 속도' : '0.75배속';
    saveTaps();
    player.setRate(t.rate);
  } else if (btn.id === 'clearTaps') {
    if (!t.taps.length || !confirm('찍은 기록을 모두 지울까요?')) return;
    t.taps = [];
    saveTaps();
    updateTimes(song);
  } else if (btn.id === 'copy') copyText(timedText(song, tappedTimes(song, t)));
});
document.addEventListener('change', e => {
  const song = timingSong();
  if (!song || e.target.id !== 'from') return;
  const t = tapState(song);
  if (t.taps.length && !confirm('시작할 소절을 바꾸면 지금까지 찍은 기록이 지워져요.')) {
    e.target.value = t.from;
    return;
  }
  t.from = +e.target.value;
  t.taps = [];
  saveTaps();
  const line = song.lines[t.from];
  if (line.start !== null) player.seek(line.start - 3);
  updateTimes(song);
});
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    $('#copyNote').textContent = '복사했어요. GitHub의 곡 파일에 붙여넣으세요.';
  } catch {
    // 복사가 막히면 직접 길게 눌러 복사할 수 있게 보여준다
    $('#copyNote').innerHTML = '자동 복사가 안 돼요. 아래 글을 길게 눌러 모두 선택해서 복사하세요.<textarea readonly></textarea>';
    const box = $('#copyNote textarea');
    box.value = text;
    box.select();
  }
}
