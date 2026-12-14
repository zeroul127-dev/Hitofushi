'use strict';
/* 복습: 단어 화면의 한자 카드에서 ★로 마킹한 한자를 모아 본다.
 마킹은 이 기기에만 저장한다 (localStorage). { "合": 마킹한 시각, ... } */
const MARKS_KEY = 'hitofushi-marks';
let marks = {};
try { marks = JSON.parse(localStorage.getItem(MARKS_KEY)) || {}; } catch { marks = {}; }

const isMarked = c => Object.hasOwn(marks, c);
function toggleMark(c) {
  if (isMarked(c)) delete marks[c];
  else {
    marks[c] = Date.now();
    // 저장 공간이 모자랄 때 브라우저가 마킹을 지우지 않도록 부탁한다
    navigator.storage?.persist?.();
  }
  localStorage.setItem(MARKS_KEY, JSON.stringify(marks));
  document.querySelectorAll('.mark').forEach(b => { if (b.dataset.mark === c) b.outerHTML = markButton(c); });
}
const STAR = on => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z"
  ${on ? '' : 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"'}/></svg>`;
function markButton(c) {
  const on = isMarked(c);
  return `<button class="mark" data-mark="${esc(c)}" aria-pressed="${on}" aria-label="${esc(c)} ${on ? '복습에서 빼기' : '복습에 넣기'}">${STAR(on)}</button>`;
}

// 마킹한 한자, 최근에 마킹한 것부터
const markedChars = () => Object.keys(marks).sort((a, b) => marks[b] - marks[a]);

function reviewEntryHtml() {
  const n = markedChars().length;
  return `<a class="item song" href="#/review"><div class="cover star">${STAR(true)}</div>
    <div><div class="title">복습</div><div class="sub">${n ? `마킹한 한자 ${n}개` : '마킹한 한자가 아직 없어요'}</div></div></a>`;
}
function reviewView() {
  $('#top').innerHTML = '<a class="back" href="#/">‹ 곡 목록</a>';
  const chars = markedChars();
  return `<h1>복습</h1><p class="sub">${chars.length ? `마킹한 한자 ${chars.length}개 · 최근에 마킹한 순서` : '단어 화면의 한자 카드에서 ☆를 누르면 여기에 모여요.'}</p>
    ${chars.length ? '<p><a class="button" href="#/quiz">퀴즈</a></p>' : ''}
    <div class="tiles">${chars.map(c => `<a class="tile" lang="ja" href="#/review/${encodeURIComponent(c)}">${esc(c)}</a>`).join('')}</div>`;
}
// 곡 파일에 적힌 한국어 훈음
function hunOf(c) {
  for (const song of songs) for (const line of song.lines) for (const w of line.words) {
    const k = w.kanji.find(x => x.char === c);
    if (k && k.hun) return k.hun;
  }
  return '';
}
// 한자 하나의 카드와, 모든 곡에서 그 한자가 나온 곳
function reviewCardView(c) {
  $('#top').innerHTML = '<a class="back" href="#/review">‹ 복습</a>';
  const places = songs.map(song => {
    const words = new Map(); // 단어 → 소절 번호들
    song.lines.forEach((line, i) => line.words.forEach(w => {
      if (![...w.text].includes(c)) return;
      if (!words.has(w.text)) words.set(w.text, []);
      if (!words.get(w.text).includes(i)) words.get(w.text).push(i);
    }));
    return words.size ? `<div class="place"><div class="sub">${esc(song.title || song.file)}</div>
      ${[...words].map(([text, list]) => `<div class="row"><span class="ja" lang="ja">${esc(text)}</span>
        ${list.map(i => `<a class="button" href="${studyUrl(song, i, 2)}" aria-label="${i + 1}번째 소절">${i + 1}</a>`).join('')}</div>`).join('')}</div>` : '';
  }).join('');
  return `${kanjiCard({ char: c, hun: hunOf(c) }, null)}
    <h2>나온 곳</h2>${places || '<p class="sub">지금 있는 곡에는 나오지 않아요.</p>'}`;
}
