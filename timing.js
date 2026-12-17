'use strict';
/* 시간 찍기. 노래를 들으며 소절이 시작될 때마다 버튼을 눌러 소절 시간을 기록한다.
 누른 순간이 그 소절의 시작이자 앞 소절의 끝이다. 마지막 소절이 끝나면 한 번 더 누른다.
 결과는 시간 줄만 바꾼 곡 파일 전체로 복사해서, GitHub의 곡 파일에 붙여넣는다.
 시간은 직접 입력할 수도 있다 (간주 자르기 등). 찍은 그대로인 경계는 앞 소절의 끝과 뒤 소절의 시작이 "연결"되어 함께 움직이고,
 한쪽을 직접 입력하면 "끊겨서" 따로 움직인다. 🔗 잇기를 누르면 입력한 값을 지우고 찍은 지점으로 돌아간다. */
const LATE = 0.3;                // 소리를 듣고 누르기까지 늦는 시간. 시작은 이만큼 앞으로, 끝은 뒤로 넉넉하게 잡는다.
const TAPS_KEY = 'hitofushi-taps'; // 찍던 기록. 앱을 나갔다 와도 이어서 한다.
let tapping = null;              // { file, from: 시작한 소절, taps: [누른 시간], rate: 재생 속도, edits: { 소절 순서: { start, end } 직접 입력한 시간 } }

function tapState(song) {
  if (tapping?.file !== song.file) {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(TAPS_KEY)); } catch {}
    tapping = saved?.file === song.file ? saved : { file: song.file, from: 0, taps: [], rate: 1 };
    tapping.edits ||= {};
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
// 소절마다 지금 쓸 시간. 직접 입력 > 찍은 시간 > 원래 시간
//  tapStart, tapEnd: 그 쪽 시간을 정하는 찍은 기록의 순서 (없으면 null). 직접 입력한 쪽은 찍은 기록을 따르지 않는다.
function lineTimes(song, t) {
  const tapped = tappedTimes(song, t);
  return song.lines.map((l, i) => {
    const x = tapped.get(i), n = i - t.from, e = t.edits[i] || {};
    const tapStart = x && e.start === undefined ? n : null;
    const tapEnd = x && e.end === undefined && n + 1 < t.taps.length ? n + 1 : null;
    return {
      start: e.start ?? (x ? x.start : l.start),
      end: e.end ?? (x ? x.end : l.end),
      tapStart, tapEnd, changed: !!x || e.start !== undefined || e.end !== undefined,
      // 찍은 경계인데 한쪽을 직접 입력해서 끊긴 경계 (이 소절의 끝 쪽)
      broken: !!x && n + 1 < t.taps.length && (e.end !== undefined || t.edits[i + 1]?.start !== undefined) && i + 1 < song.lines.length,
    };
  });
}
// 시간 줄만 바꾼 곡 파일 전체
function timedText(song, list) {
  const rows = song.text.replace(/^﻿/, '').split(/\r?\n/);
  list.forEach((x, i) => {
    if (x.changed && x.start !== null && x.end !== null) rows[song.lines[i].no - 1] = `[${clock(x.start)} - ${clock(x.end)}]`;
  });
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
  const t = tapState(song), list = lineTimes(song, t), at = t.from + t.taps.length, n = song.lines.length;
  $('#nextTap').innerHTML = at < n ? `<div class="sub">다음: ${at + 1}번 소절 시작</div><div class="ja" lang="ja">${lyricHtml(song.lines[at])}</div>`
    : at === n ? '<div class="sub">마지막 소절이 끝나면 누르세요</div>' : '<div class="sub">다 찍었어요. 아래에서 확인하고 복사하세요.</div>';
  const show = v => (v === null ? '?' : clock(v));
  $('#tapList').innerHTML = song.lines.map((l, i) => {
    const x = list[i], old = l.start === null ? '시간 없음' : `${clock(l.start)} - ${clock(l.end)}`;
    const side = (key, name) => `<span class="side">${name}
      <button class="tval" data-edit="${i},${key}" aria-label="${i + 1}번 소절 ${name} 시간 입력">${show(x[key])}</button>
      ${x[key] === null ? '' : `<button data-nudge="${i},${key},-1" aria-label="${i + 1}번 소절 ${name} 0.1초 앞으로">−0.1</button><button data-nudge="${i},${key},1" aria-label="${i + 1}번 소절 ${name} 0.1초 뒤로">+0.1</button>`}</span>`;
    return `<li class="${i === at ? 'next' : x.changed ? 'done' : ''}" data-i="${i}"><span class="ja" lang="ja">${esc(l.ja)}</span>
      <div class="row"><span class="when">${x.changed ? `<b>${show(x.start)} - ${show(x.end)}</b> <s>${old}</s>` : old}</span>
        ${hearTimes(list, i) ? `<button class="hear" data-hear="${i}" aria-label="${i + 1}번 소절 들어보기">${ICON.play}</button>` : ''}</div>
      <div class="row">${side('start', '시작')}${side('end', '끝')}
        ${x.broken ? `<button class="relink" data-relink="${i}" aria-label="${i + 1}번 소절 끝과 ${i + 2}번 소절 시작을 다시 잇기">🔗 잇기</button>` : ''}</div></li>`;
  }).join('');
  const noEnd = list.map((x, i) => (x.changed && x.start !== null && x.end === null ? i + 1 : 0)).filter(Boolean);
  $('#copyNote').textContent = noEnd.length ? `${noEnd.join(', ')}번 소절은 끝 시간이 없어서 원래 시간 그대로 둬요.` : '';
  $('#undo').disabled = !t.taps.length;
  updateTap();
}
// 들어볼 구간: 지금 쓸 시간 (직접 입력 > 찍은 시간(보정 포함) > 원래 시간). 시작이나 끝이 없으면 null
const hearTimes = (list, i) => (list[i].start !== null && list[i].end > list[i].start ? list[i] : null);

// 시간을 바꾼 뒤, 바뀐 소절들의 끝이 시작보다 빠르면 되돌린다
function changeTimes(song, change) {
  const t = tapState(song), before = JSON.stringify([t.taps, t.edits]), old = lineTimes(song, t);
  change(t);
  for (const i in t.edits) if (!Object.keys(t.edits[i]).length) delete t.edits[i];
  const bad = lineTimes(song, t).find((x, i) => x.start !== null && x.end !== null && x.end <= x.start
    && (x.start !== old[i].start || x.end !== old[i].end));
  if (bad) {
    [t.taps, t.edits] = JSON.parse(before);
    $('#message').textContent = '끝이 시작보다 빠르거나 같을 수는 없어요.';
    return false;
  }
  $('#message').textContent = '';
  saveTaps();
  updateTimes(song);
  return true;
}
const tenth = v => Math.round(v * 10) / 10;
function setEdit(t, i, key, v) {
  (t.edits[i] ||= {})[key] = v;
}
// 0.1초 옮기기. 찍은 기록을 따르는 쪽이면 그 지점을 옮긴다 (연결된 옆 소절도 함께 움직인다). 옆 지점은 넘지 못한다.
// 직접 입력했거나 원래 시간인 쪽이면 그 값 하나만 옮긴다.
function nudgeTime(song, i, key, dir) {
  const t = tapState(song), x = lineTimes(song, t)[i], k = key === 'start' ? x.tapStart : x.tapEnd;
  if (k !== null) {
    const at = Math.round((t.taps[k] + dir * 0.1) * 100) / 100;
    if (!(at > (t.taps[k - 1] ?? -Infinity) && at < (t.taps[k + 1] ?? Infinity) && at >= 0)) return;
    changeTimes(song, t => { t.taps[k] = at; });
  } else if (x[key] !== null) {
    const v = tenth(x[key] + dir * 0.1);
    if (v >= 0) changeTimes(song, t => setEdit(t, i, key, v));
  }
}
// 시간 직접 입력 칸. 분과 초를 따로 받는다 (폰의 숫자 자판에는 ':'가 없다)
function openEditor(song, i, key) {
  document.querySelector('.editor')?.remove();
  const v = lineTimes(song, tapState(song))[i][key], m = v === null ? '' : Math.floor(tenth(v) / 60), s = v === null ? '' : (tenth(v) - m * 60).toFixed(1);
  document.querySelector(`#tapList li[data-i="${i}"]`).insertAdjacentHTML('beforeend', `<div class="editor" data-i="${i}" data-key="${key}">
    <span>${i + 1}번 소절 ${key === 'start' ? '시작' : '끝'}</span>
    <input class="min" inputmode="numeric" value="${m}" aria-label="분"> 분
    <input class="sec" inputmode="decimal" value="${s}" aria-label="초"> 초
    <button class="main" data-save>확인</button><button data-cancel>취소</button></div>`);
  document.querySelector('.editor .sec').focus();
}
function saveEditor(song) {
  const box = document.querySelector('.editor'), i = +box.dataset.i, key = box.dataset.key;
  const m = box.querySelector('.min').value.trim() || '0', s = box.querySelector('.sec').value.trim().replace(',', '.');
  if (!/^\d+$/.test(m) || !/^\d+(\.\d*)?$/.test(s) || +s >= 60) {
    $('#message').textContent = '분은 0 이상의 정수, 초는 0~59.9 사이로 적어 주세요.';
    return;
  }
  changeTimes(song, t => setEdit(t, i, key, tenth(+m * 60 + +s)));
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
    const x = hearTimes(lineTimes(song, t), +btn.dataset.hear);
    if (x) player.hear(x.start, x.end);
  } else if (btn.dataset.nudge) {
    const [i, key, dir] = btn.dataset.nudge.split(',');
    nudgeTime(song, +i, key, +dir);
  } else if (btn.dataset.edit) {
    const [i, key] = btn.dataset.edit.split(',');
    openEditor(song, +i, key);
  } else if (btn.hasAttribute('data-save')) saveEditor(song);
  else if (btn.hasAttribute('data-cancel')) btn.closest('.editor').remove();
  else if (btn.dataset.relink) {
    const i = +btn.dataset.relink;
    changeTimes(song, t => {
      delete t.edits[i]?.end;
      delete t.edits[i + 1]?.start;
    });
  } else if (btn.id === 'tap' && e.detail === 0) tapNow(song); // 키보드로 누른 경우
  else if (btn.id === 'undo' && t.taps.length) {
    delete t.edits[t.from + t.taps.length - 1]; // 그 소절에 직접 입력한 시간도 지운다
    for (const i in t.edits) if (!Object.keys(t.edits[i]).length) delete t.edits[i];
    player.seek(t.taps.pop() - 3); // 지운 소절이 시작하기 조금 전으로 되감는다
    saveTaps();
    updateTimes(song);
  } else if (btn.id === 'rate') {
    t.rate = t.rate === 1 ? 0.75 : 1;
    btn.textContent = t.rate === 1 ? '보통 속도' : '0.75배속';
    saveTaps();
    player.setRate(t.rate);
  } else if (btn.id === 'clearTaps') {
    if ((!t.taps.length && !Object.keys(t.edits).length) || !confirm('찍은 기록과 직접 입력한 시간을 모두 지울까요?')) return;
    t.taps = [];
    t.edits = {};
    saveTaps();
    updateTimes(song);
  } else if (btn.id === 'copy') copyText(timedText(song, lineTimes(song, t)));
});
document.addEventListener('change', e => {
  const song = timingSong();
  if (!song || e.target.id !== 'from') return;
  const t = tapState(song);
  if ((t.taps.length || Object.keys(t.edits).length) && !confirm('시작할 소절을 바꾸면 지금까지 찍은 기록과 직접 입력한 시간이 지워져요.')) {
    e.target.value = t.from;
    return;
  }
  t.from = +e.target.value;
  t.taps = [];
  t.edits = {};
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
