'use strict';
const $ = s => document.querySelector(s);
const app = $('#app');
const esc = v => String(v).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
let songs = []; // [{ file, ...song }]

/* ---------- 곡 불러오기 ---------- */
// PC에서는 songs 폴더의 파일 목록을 읽는다. 인터넷에 올린 앱은 목록을 볼 수 없어 예시곡만 연다.
// (5단계에서 비공개 곡 저장소를 연결한다)
async function loadSongs() {
  const get = async url => {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error(`${url} (${res.status})`);
    return res.text();
  };
  let files = [encodeURIComponent('예시곡.txt')];
  if (['localhost', '127.0.0.1'].includes(location.hostname)) {
    const page = new DOMParser().parseFromString(await get('songs/'), 'text/html');
    files = [...page.querySelectorAll('a')].map(a => a.getAttribute('href')).filter(h => /\.txt$/i.test(h));
  }
  return Promise.all(files.map(async href => ({ file: decodeURIComponent(href), ...parseSong(await get('songs/' + href)) })));
}

/* ---------- 화면 ---------- */
const time = s => (s === null ? '시간 없음' : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`);

// 일본어 가사. 한자 위에 히라가나를 붙인다.
function lyricHtml(line) {
  let html = '', pos = 0;
  for (const p of placeWords(line)) {
    const w = line.words[p.word];
    html += esc(line.ja.slice(pos, p.from));
    html += splitReading(w.text, w.reading)
      .map(x => (x.reading ? `<ruby>${esc(x.text)}<rt>${esc(x.reading)}</rt></ruby>` : esc(x.text))).join('');
    pos = p.to;
  }
  return html + esc(line.ja.slice(pos));
}
function songListView() {
  if (!songs.length) return '<h1>곡 목록</h1><p class="sub">songs 폴더에 곡 파일(.txt)을 넣고 새로고침하세요.</p>';
  return '<h1>곡 목록</h1>' + songs.map(s => `<a class="item" href="#/${encodeURIComponent(s.file)}">
    <div class="title">${esc(s.title || s.file)}</div>
    <div class="sub">${esc(s.artist)}</div>
    ${s.problems.length ? `<div class="warn">고칠 점 ${s.problems.length}개</div>` : ''}</a>`).join('')
    + '<p class="credit">획순 자료: <a href="http://kanjivg.tagaini.net">KanjiVG</a> (Ulrich Apel, CC BY-SA 3.0)</p>';
}
const PLAY_HTML = '<button id="play"></button><p id="message" class="warn" role="status"></p>';
function lineListView(song) {
  $('#top').innerHTML = '<a class="back" href="#/">‹ 곡 목록</a>';
  return `<h1>${esc(song.title || song.file)}</h1><p class="sub">${esc(song.artist)}</p>
    ${PLAY_HTML}
    ${song.problems.length ? `<div class="problems"><b>곡 파일에서 고칠 점</b><ul>${song.problems.map(p => `<li>${esc(p)}</li>`).join('')}</ul></div>` : ''}
    ${song.lines.map((l, i) => `<a class="item" id="line${i}" href="${studyUrl(song, i, 1)}"><div class="sub">${time(l.start)}</div>
      <div class="ja" lang="ja">${lyricHtml(l)}</div><div class="ko">${esc(l.ko)}</div></a>`).join('')}`;
}

/* ---------- 소절 공부 ---------- */
const STEPS = { 1: '듣기', 2: '단어', 3: '다시 듣기' };
const studyUrl = (song, i, step, word) => `#/${encodeURIComponent(song.file)}/${i}/${step}${step === 2 ? '/' + word : ''}`;
// 한 소절에서 차례로 넘기는 화면들: [단계, 단어 순서]
const pagesOf = line => [[1], ...line.words.map((w, n) => [2, n]), [3]];

function studyView(song, i, step, word) {
  const line = song.lines[i], pages = pagesOf(line);
  const at = pages.findIndex(p => p[0] === step && (step !== 2 || p[1] === word));
  const prev = at > 0 ? [i, pages[at - 1], '이전'] : i > 0 ? [i - 1, [1], '이전 소절'] : null;
  const next = at < pages.length - 1 ? [i, pages[at + 1], '다음'] : i < song.lines.length - 1 ? [i + 1, [1], '다음 소절'] : null;
  const move = (to, look) => `<button class="${look}" data-go="${studyUrl(song, to[0], ...to[1])}">${to[2]}</button>`;
  $('#top').innerHTML = `<a class="back" href="#/${encodeURIComponent(song.file)}">‹ 소절 목록</a>
    <span class="sub">소절 ${i + 1}/${song.lines.length}${step === 2 ? ` · 단어 ${word + 1}/${line.words.length}` : ''}</span>`;
  return `<div class="steps">${[1, 2, 3].map(n => `<button data-go="${studyUrl(song, i, n, 0)}"
      ${n === 2 && !line.words.length ? 'disabled' : ''} ${n === step ? 'aria-current="step"' : ''}>${STEPS[n]}</button>`).join('')}</div>
    ${step === 2 ? wordHtml(line.words[word]) : listenHtml(line, step)}
    <div class="moves">${prev ? move(prev, '') : '<span></span>'}${next ? move(next, 'main') : `<a class="main button" href="#/${encodeURIComponent(song.file)}">소절 목록</a>`}</div>`;
}
function listenHtml(line, step) {
  return `<div class="study"><div class="ja" lang="ja">${lyricHtml(line)}</div>${step === 1 ? `<div class="ko">${esc(line.ko)}</div>` : ''}</div>
    ${PLAY_HTML}`;
}
// 히라가나는 숨겨두고, 한자를 누르면 그 위에 보여준다
const hiddenReading = (text, reading) => splitReading(text, reading).map(x => (x.reading
  ? `<ruby class="tap" role="button" tabindex="0">${esc(x.text)}<rt>${esc(x.reading)}</rt></ruby>` : esc(x.text))).join('');
function wordHtml(w) {
  return `<div class="word"><div class="ja" lang="ja">${hiddenReading(w.text, w.reading)}</div>
      <div class="meaning">${w.base === w.text ? '' : `<span class="ja" lang="ja">${hiddenReading(w.base, w.baseReading)}</span>`}<span>${esc(w.meaning)}</span></div></div>
    ${w.kanji.length ? `<div class="chars">${w.kanji.map((k, n) => `<button data-char="${esc(k.char)}" aria-pressed="${!n}"><b lang="ja">${esc(k.char)}</b>${esc(k.hun)}</button>`).join('')}</div>
      <div id="pad"></div><p id="padNote" class="warn" role="status"></p><button id="clear">지우기</button>` : '<div class="noKanji"></div>'}`;
}
function updatePlay() {
  const btn = $('#play');
  if (!btn) return;
  btn.textContent = player.playing ? '멈춤' : player.line === WHOLE_SONG ? '노래 듣기' : '소절 듣기';
  btn.disabled = !player.canPlay();
  $('#message').textContent = player.message || (player.line.end > player.line.start ? '' : '곡 파일에 소절 시간이 없거나 잘못됐어요.');
}
player.onChange = updatePlay;

let lastLine = null; // 소절 목록으로 돌아왔을 때 보던 소절로 간다
function render() {
  const [file, i, step, word] = location.hash.slice(2).split('/').map(decodeURIComponent);
  const song = songs.find(s => s.file === file), line = song && song.lines[i];
  const studying = !!line && pagesOf(line).some(p => p[0] === +step && (p[0] !== 2 || p[1] === +word));
  const listening = !!song && (!studying || +step !== 2); // 소절 목록에서는 곡 전체를 듣는다
  $('#video').hidden = !listening;
  $('#top').innerHTML = '';
  if (!listening) player.stop();
  if (studying) {
    app.innerHTML = studyView(song, +i, +step, +word);
    lastLine = line;
    if ($('#pad')) openPad($('#pad'), line.words[word].kanji[0].char);
  } else {
    app.innerHTML = song ? lineListView(song) : songListView();
    if (!song) lastLine = null;
  }
  if (listening) {
    player.open(song.videoId, studying ? line : WHOLE_SONG);
    updatePlay();
  }
  scrollTo(0, 0);
  if (song && !studying && song.lines.includes(lastLine)) $('#line' + song.lines.indexOf(lastLine)).scrollIntoView({ block: 'center' });
}

document.addEventListener('click', e => {
  const kanji = e.target.closest('.tap'), btn = e.target.closest('button');
  if (kanji) kanji.classList.toggle('show');
  if (!btn) return;
  if (btn.id === 'play') player.playing ? player.stop() : player.play();
  else if (btn.id === 'clear') clearPad($('#pad'));
  else if (btn.dataset.char) {
    document.querySelectorAll('[data-char][aria-pressed]').forEach(b => b.setAttribute('aria-pressed', b === btn));
    openPad($('#pad'), btn.dataset.char);
  // 단계를 옮겨 다녀도 폰의 뒤로 가기는 바로 소절 목록으로 간다
  } else if (btn.dataset.go) location.replace(btn.dataset.go);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.matches('.tap')) e.target.classList.toggle('show');
});

window.addEventListener('hashchange', render);
loadSongs().then(list => { songs = list; render(); }).catch(e => {
  app.innerHTML = `<h1>곡을 불러오지 못했어요</h1><p class="sub">${esc(e.message)}</p>`;
});
if (location.protocol === 'https:' && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
