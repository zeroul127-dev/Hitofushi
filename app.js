'use strict';
const $ = s => document.querySelector(s);
const app = $('#app');
const esc = v => String(v).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
let songs = []; // [{ file, ...song }]

/* ---------- 곡 불러오기 ---------- */
const ON_PC = ['localhost', '127.0.0.1'].includes(location.hostname);
let notice = ''; // 곡 목록에 보여줄 말

async function getText(url) {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`${url} (${res.status})`);
  return res.text();
}
// PC에서는 songs 폴더를, 폰에서는 받아 둔 곡을 읽는다. 곡 저장소를 연결하기 전에는 예시곡만 보여준다.
async function loadSongs() {
  let files;
  if (!ON_PC && library.link) files = library.files;
  else {
    let hrefs = [encodeURIComponent('예시곡.txt')];
    if (ON_PC) {
      const page = new DOMParser().parseFromString(await getText('songs/'), 'text/html');
      hrefs = [...page.querySelectorAll('a')].map(a => a.getAttribute('href')).filter(h => /\.txt$/i.test(h));
    }
    files = await Promise.all(hrefs.map(async h => ({ file: decodeURIComponent(h), text: await getText('songs/' + h) })));
  }
  songs = files.map(f => ({ file: f.file, text: f.text, ...parseSong(f.text) }));
}
// 곡 저장소에서 바뀐 곡을 받는다. 공부하는 중에는 화면을 건드리지 않는다.
let lastSync = 0;
async function syncSongs() {
  if (ON_PC || !library.link || Date.now() - lastSync < 10000) return;
  lastSync = Date.now();
  try {
    const changed = await library.download();
    notice = '';
    if (changed) await loadSongs();
  } catch (e) { notice = e.message; }
  if (['', '#', '#/'].includes(location.hash) || !app.innerHTML) render();
}

/* ---------- 화면 ---------- */
const time = s => (s === null ? '시간 없음' : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`);

// 한자 위에 히라가나를 붙인다
const rubyHtml = (text, reading) => splitReading(text, reading)
  .map(x => (x.reading ? `<ruby>${esc(x.text)}<rt>${esc(x.reading)}</rt></ruby>` : esc(x.text))).join('');
function lyricHtml(line) {
  let html = '', pos = 0;
  for (const p of placeWords(line)) {
    const w = line.words[p.word];
    html += esc(line.ja.slice(pos, p.from));
    html += rubyHtml(w.text, w.reading);
    pos = p.to;
  }
  return html + esc(line.ja.slice(pos));
}
function songListView() {
  return '<h1>곡 목록</h1>' + (notice ? `<p class="warn" role="status">${esc(notice)}</p>` : '') + reviewEntryHtml()
    + (songs.map(s => `<a class="item song" href="#/${encodeURIComponent(s.file)}">
      <div class="cover">${s.videoId ? `<img src="https://i.ytimg.com/vi/${esc(s.videoId)}/mqdefault.jpg" alt="" onerror="this.remove()">` : ''}</div>
      <div><div class="title">${esc(s.title || s.file)}</div>
      <div class="sub">${esc(s.artist)}</div>
      ${s.problems.length ? `<div class="warn">고칠 점 ${s.problems.length}개</div>` : ''}</div></a>`).join('')
      || `<p class="sub">${ON_PC ? 'songs 폴더' : '곡 저장소'}에 곡 파일(.txt)을 넣어주세요.</p>`)
    + (ON_PC ? '' : `<p class="setup"><a class="button" href="#/setup">곡 저장소 ${library.link ? '설정' : '연결'}</a></p>`)
    + `<p class="credit">한자 자료: 常用漢字表 · <a href="https://www.edrdg.org/wiki/index.php/KANJIDIC_Project">KANJIDIC2</a> (EDRDG, CC BY-SA 4.0)
      · <a href="http://kanjivg.tagaini.net">KanjiVG</a> (Ulrich Apel, CC BY-SA 3.0) · <a href="https://github.com/libhangul/libhangul">libhangul</a> (Choe Hwanjin, BSD)
      · <a href="https://www.unicode.org/charts/unihan.html">Unihan</a> (Unicode)</p>`;
}
function setupView() {
  const link = library.link, owner = location.hostname.split('.')[0];
  $('#top').innerHTML = '<a class="back" href="#/">‹ 곡 목록</a>';
  return `<h1>곡 저장소 연결</h1><p class="sub">토큰은 이 기기에만 저장되고, GitHub에서 곡을 받을 때만 써요.</p>
    <form id="setup"><label>저장소<input name="repo" value="${esc(link ? link.repo : owner + '/Hitofushi-songs')}" autocapitalize="off" autocomplete="off" spellcheck="false" required></label>
    <label>토큰<input name="token" type="password" autocomplete="off" required></label>
    <p id="setupNote" class="warn" role="status"></p><button class="main">연결</button></form>
    ${link ? '<button id="disconnect">연결 끊기</button>' : ''}`;
}
const PLAY_HTML = '<button id="play"></button><p id="message" class="warn" role="status"></p>';
function lineListView(song) {
  $('#top').innerHTML = '<a class="back" href="#/">‹ 곡 목록</a>';
  return `<h1>${esc(song.title || song.file)}</h1><p class="sub">${esc(song.artist)}</p>
    <div class="playbar"><div class="row"><button id="play"></button><a class="button" href="#/${encodeURIComponent(song.file)}/times">시간 찍기</a></div>
      <p id="message" class="warn" role="status"></p></div>
    ${song.problems.length ? `<div class="problems"><b>곡 파일에서 고칠 점</b><ul>${song.problems.map(p => `<li>${esc(p)}</li>`).join('')}</ul></div>` : ''}
    ${song.lines.map((l, i) => `<div class="linebox"><a class="item line" id="line${i}" href="${studyUrl(song, i, 1)}"><div class="sub">${time(l.start)}</div>
      <div class="ja" lang="ja">${lyricHtml(l)}</div><div class="ko">${esc(l.ko)}</div></a>
      ${l.start === null ? '' : `<button class="from" data-from="${l.start}" aria-label="이 소절부터 듣기">${ICON.play}</button>`}</div>`).join('')}`;
}

/* ---------- 소절 공부 ---------- */
const STEPS = { 1: '듣기', 2: '단어', 3: '다시 듣기' };
const studyUrl = (song, i, step) => `#/${encodeURIComponent(song.file)}/${i}/${step}`;
// 한 소절에서 차례로 넘기는 단계. 단어가 없는 소절은 단어 단계를 건너뛴다.
const stepsOf = line => (line.words.length ? [1, 2, 3] : [1, 3]);

function studyView(song, i, step) {
  const line = song.lines[i], steps = stepsOf(line), at = steps.indexOf(step);
  const prev = at > 0 ? [i, steps[at - 1], '이전'] : i > 0 ? [i - 1, 1, '이전 소절'] : null;
  const next = at < steps.length - 1 ? [i, steps[at + 1], '다음'] : i < song.lines.length - 1 ? [i + 1, 1, '다음 소절'] : null;
  const skip = step === 1 && i < song.lines.length - 1 ? [i + 1, 1, '다음 소절'] : null; // 단어와 다시 듣기를 건너뛴다
  const move = (to, look) => `<button class="${look}" data-go="${studyUrl(song, to[0], to[1])}">${to[2]}${look === 'main' ? ICON.next : ''}</button>`;
  $('#top').innerHTML = `<a class="back" href="#/${encodeURIComponent(song.file)}">‹ 소절 목록</a>
    <span class="sub">소절 ${i + 1}/${song.lines.length}</span>`;
  const tabs = `<div class="steps">${[1, 2, 3].map(n => `<button data-go="${studyUrl(song, i, n)}"
      ${steps.includes(n) ? '' : 'disabled'} ${n === step ? 'aria-current="step"' : ''}>${STEPS[n]}</button>`).join('')}</div>`;
  // 단어 단계에서는 탭과 소절 가사를 위에 고정하고 단어만 스크롤한다
  return (step === 2 ? `<div class="wordhead">${tabs}<div class="study small"><div class="ja" lang="ja">${lyricHtml(line)}</div></div></div>
      <div id="words">${wordsHtml(line)}</div>` : tabs + listenHtml(line, step))
    + `<div class="moves"><div>${prev ? move(prev, '') : '<span></span>'}${skip ? move(skip, '') : ''}</div>${next ? move(next, 'main') : `<a class="main button up" href="#/${encodeURIComponent(song.file)}">소절 목록</a>`}</div>`;
}
function listenHtml(line, step) {
  // 다시 듣기에서는 후리가나를 빼서 한자를 읽을 수 있는지 스스로 확인한다
  return `<div class="study"><div class="ja" lang="ja">${step === 3 ? esc(line.ja) : lyricHtml(line)}</div>${step === 1 ? `<div class="ko">${esc(line.ko)}</div>` : ''}</div>
    ${PLAY_HTML}`;
}
const ICON = {
  play: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8z"/></svg>',
  pause: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>',
  next: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.5"/></svg>',
};
function updatePlay() {
  const btn = $('#play');
  if (!btn) return;
  btn.innerHTML = !player.ready && !player.message ? '불러오는 중'
    : player.playing ? ICON.pause + '멈춤' : ICON.play + (player.line === WHOLE_SONG || timingSong() ? '노래 듣기' : '소절 듣기');
  btn.disabled = !player.canPlay();
  updateTap();
  $('#message').textContent = player.message || (player.line.end > player.line.start ? '' : '곡 파일에 소절 시간이 없거나 잘못됐어요.');
}
player.onChange = updatePlay;

/* ---------- 소절 목록에서 지금 나오는 소절 ---------- */
// 시간이 겹치면 모두 켜고, 소절 사이에서는 바로 앞 소절을 켜 둔다. 멈춰도 그대로 둔다.
function nowLines(song) {
  if (!player.ready || player.line !== WHOLE_SONG || player.fresh) return [];
  const t = player.yt.getCurrentTime();
  const timed = song.lines.map((l, i) => ({ l, i })).filter(x => x.l.start !== null && x.l.end > x.l.start && x.l.start <= t);
  const on = timed.filter(x => t < x.l.end);
  if (on.length) return on.map(x => x.i);
  return timed.sort((a, b) => b.l.start - a.l.start).slice(0, 1).map(x => x.i);
}
// 소절을 영상 아래 보이는 부분의 가운데로 옮긴다
function centerLine(el, behavior) {
  const top = $('#top').offsetHeight + $('#video').offsetHeight + $('.playbar').offsetHeight;
  const r = el.getBoundingClientRect();
  scrollBy({ top: r.top + r.height / 2 - (top + innerHeight) / 2, behavior });
}
let listSong = null, litKey = '', followed = '', handScroll = 0;
setInterval(() => {
  if (!listSong) return;
  const lit = nowLines(listSong), key = lit.join();
  if (key !== litKey) {
    litKey = key;
    app.classList.toggle('lit', lit.length > 0);
    document.querySelectorAll('.line.now').forEach(e => e.classList.remove('now'));
    lit.forEach(i => $('#line' + i).classList.add('now'));
  }
  // 직접 스크롤하면 3초 동안은 따라가지 않는다
  if (lit.length && player.playing && key !== followed && Date.now() - handScroll > 3000) {
    followed = key;
    // 겹치면 가장 나중에 시작한 소절로 간다
    const newest = lit.reduce((a, b) => (listSong.lines[b].start >= listSong.lines[a].start ? b : a));
    centerLine($('#line' + newest), 'smooth');
  }
}, 100);
for (const type of ['touchmove', 'wheel']) {
  addEventListener(type, () => { handScroll = Date.now(); followed = ''; }, { passive: true });
}

/* ---------- 화면 이동 ---------- */
// 뒤로 가기는 지나온 순서가 아니라 소절 공부 → 소절 목록 → 곡 목록으로 간다.
// 그래서 방문 기록에는 큰 화면에서 작은 화면으로 들어간 것만 남긴다.
let shown = null;    // 지금 보이는 화면의 주소
let goingUp = false; // 뒤로 가는 중에 또 누르면 무시한다
function goUp(url) {
  if (goingUp) return;
  if (history.state?.from === url) {
    goingUp = true;
    history.back();
  } else goSame(url);
}
// 기록을 늘리지 않고 화면만 바꾼다
function goSame(url) {
  history.replaceState(history.state, '', url);
  render();
}

const timingSong = () => (location.hash.endsWith('/times') ? songs.find(s => location.hash === `#/${encodeURIComponent(s.file)}/times`) : null);

let lastLine = null; // 소절 목록으로 돌아왔을 때 보던 소절로 간다
function render() {
  const url = location.hash.length > 2 ? location.hash : '#/';
  if (!history.state) history.replaceState({ from: shown }, ''); // 새로 들어온 화면
  shown = url;
  goingUp = false;
  const [file, i, step] = location.hash.slice(2).split('/').map(decodeURIComponent);
  const song = songs.find(s => s.file === file), line = song && song.lines[i];
  const studying = !!line && stepsOf(line).includes(+step);
  const listening = !!song && (!studying || +step !== 2); // 소절 목록에서는 곡 전체를 듣는다
  // 숨기는 영상이 포커스를 쥐고 있으면 폰에서 다음 터치가 먹히지 않을 수 있어서 앱 화면으로 되돌린다
  if (!listening && $('#video').contains(document.activeElement)) {
    document.activeElement.blur();
    window.focus();
  }
  $('#video').hidden = !listening;
  const timing = !!song && i === 'times';
  listSong = song && !studying && !timing ? song : null;
  litKey = followed = '';
  app.classList.remove('lit');
  document.body.classList.toggle('listing', !!song && !studying);
  document.body.classList.toggle('wording', studying && +step === 2);
  if (!timing) player.setRate(1);
  $('#top').innerHTML = '';
  if (!listening) player.stop();
  // 곡 목록으로 나오면 영상을 없애고 새로 미리 받아 둔다 (player.unload 설명 참고)
  if (!song && player.yt) {
    player.unload();
    player.preload(songs.find(s => s.videoId)?.videoId);
  }
  if (studying) {
    app.innerHTML = studyView(song, +i, +step);
    lastLine = line;
    // 한자 풀이 자료는 처음 단어 화면을 열 때 받는다
    if (+step === 2 && !kanjiData) loadKanji().then(() => {
      if ($('#words') && shown === url) $('#words').innerHTML = wordsHtml(line);
    }, () => {});
  } else {
    app.innerHTML = timing ? timesView(song) : song ? lineListView(song) : file === 'setup' && !ON_PC ? setupView()
      : file === 'review' ? (i ? reviewCardView(i) : reviewView()) : file === 'quiz' ? quizView() : songListView();
    // 복습 카드와 퀴즈에 쓸 한자 풀이 자료가 아직 없으면 받고 나서 다시 그린다
    if (((file === 'review' && i) || file === 'quiz') && !kanjiData) loadKanji().then(() => { if (shown === url) render(); }, () => {});
    if (file === 'quiz' && $('#quiz')) fitQuiz();
    if (!song) lastLine = null;
  }
  if (listening) {
    player.open(song.videoId, studying ? line : WHOLE_SONG);
    updatePlay();
  }
  if (timing) updateTimes(song);
  scrollTo(0, 0);
  if (listSong && song.lines.includes(lastLine)) centerLine($('#line' + song.lines.indexOf(lastLine)), 'instant');
}

document.addEventListener('click', e => {
  const btn = e.target.closest('button'), up = e.target.closest('.back, .up');
  if (up) {
    e.preventDefault();
    goUp(up.getAttribute('href'));
  }
  if (!btn) return;
  if (btn.id === 'play') player.playing ? player.stop() : player.play();
  else if (btn.dataset.mark) toggleMark(btn.dataset.mark);
  else if (btn.dataset.from) {
    handScroll = 0; // 방금 스크롤했어도 바로 따라간다
    followed = '';
    player.playFrom(+btn.dataset.from);
  }
  else if (btn.id === 'disconnect') {
    if (!confirm('연결을 끊을까요? 이 기기에 받아 둔 곡과 토큰이 지워져요. 저장소의 곡은 그대로예요.')) return;
    library.disconnect();
    notice = '';
    loadSongs().finally(() => goUp('#/'));
  }
  else if (btn.dataset.go) goSame(btn.dataset.go);
});

document.addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.target, btn = form.querySelector('button');
  const repo = form.repo.value.trim().replace(/^https:\/\/github\.com\//, '').replace(/(\.git)?\/?$/, '');
  btn.disabled = true;
  $('#setupNote').textContent = '';
  try {
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error('저장소를 "아이디/저장소" 모양으로 적어주세요.');
    await library.connect(repo, form.token.value.trim());
    notice = '';
    await loadSongs();
    if (form.isConnected) goUp('#/');
    else render();
  } catch (err) {
    if (form.isConnected) $('#setupNote').textContent = err.message;
    btn.disabled = false;
  }
});

window.addEventListener('hashchange', render);
document.addEventListener('visibilitychange', () => { if (!document.hidden) syncSongs(); });
loadSongs().then(() => {
  render();
  player.preload(songs.find(s => s.videoId)?.videoId);
  return syncSongs();
}).catch(e => {
  app.innerHTML = `<h1>곡을 불러오지 못했어요</h1><p class="sub">${esc(e.message)}</p>`;
});
if (location.protocol === 'https:' && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
