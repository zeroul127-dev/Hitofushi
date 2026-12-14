'use strict';
/* 퀴즈: 마킹한 한자로 하는 짝 맞추기 놀이. 점수나 기록은 저장하지 않는다.
 한자 / 뜻 / 음독 / 훈독 네 열을 따로 섞어 놓고, 같은 한자의 칸 4개를 순서 상관없이 누르면 맞힌 것이다.
 글자가 똑같은 칸(工와 口의 コウ・ク, 읽기 없음 "―")은 어느 것을 눌러도 맞게 친다. */
const QUIZ_SIZE = 8, QUIZ_MIN = 4;
const QUIZ_COLS = ['한자', '뜻', '음독', '훈독'];
let quiz = null; // { items: [[한자, 뜻, 음독, 훈독]], cols: [[{ text, done }]], picked: [{ c, r }], solved: Set, busy }

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function newQuiz() {
  const items = shuffle(markedChars()).slice(0, QUIZ_SIZE).map(c => {
    const info = kanjiData[c] || {};
    return [c, hunOf(c) || info.hun || '―', (info.on || []).join('・') || '―', (info.kun || []).map(kunText).join('・') || '―'];
  });
  quiz = { items, cols: QUIZ_COLS.map((_, c) => shuffle(items.map(it => ({ text: it[c], done: false })))), picked: [], solved: new Set(), busy: false };
}

function quizView() {
  $('#top').innerHTML = '<a class="back" href="#/review">‹ 복습</a>';
  const head = '<h1>퀴즈</h1><p class="sub">같은 한자의 한자, 뜻, 음독, 훈독을 차례로 눌러 보세요. 순서는 상관없어요.</p>';
  if (markedChars().length < QUIZ_MIN) return head + `<p class="sub">한자를 ${QUIZ_MIN}개 이상 마킹하면 퀴즈를 할 수 있어요.</p>`;
  if (!kanjiData) return head + '<p class="sub">한자 풀이를 불러오는 중…</p>';
  newQuiz();
  return head + `<div id="quiz">${QUIZ_COLS.map(t => `<div class="qhead">${t}</div>`).join('')}
    ${quiz.items.map((_, r) => QUIZ_COLS.map((_, c) => `<div class="qcell${c ? '' : ' char'}" data-c="${c}" data-r="${r}">
      <button class="qpick"><span class="qtext" lang="ja">${esc(quiz.cols[c][r].text)}</span></button></div>`).join('')).join('')}</div>
    <div id="quizEnd" hidden><p>다 맞혔어요!</p><button class="main" id="newQuiz">새 퀴즈</button></div>`;
}
// 칸에 다 들어가지 않는 글자에는 ▾ 펼치기 버튼을 단다. 화면에 넣은 다음에 불러야 잴 수 있다.
function fitQuiz() {
  document.querySelectorAll('.qcell').forEach(cell => {
    const text = cell.querySelector('.qtext');
    if (text.scrollWidth > text.clientWidth + 1) {
      cell.classList.add('more');
      cell.insertAdjacentHTML('beforeend', '<button class="qmore" aria-expanded="false" aria-label="전체 보기">▾</button>');
    }
  });
}
const cellOf = (c, r) => document.querySelector(`.qcell[data-c="${c}"][data-r="${r}"]`);
function showQuiz() {
  document.querySelectorAll('.qcell').forEach(cell => {
    const c = +cell.dataset.c, r = +cell.dataset.r, done = quiz.cols[c][r].done;
    cell.classList.toggle('on', quiz.picked.some(p => p.c === c && p.r === r));
    cell.classList.toggle('done', done);
    cell.querySelector('.qpick').disabled = done;
  });
  $('#quizEnd').hidden = quiz.solved.size < quiz.items.length;
}

function pickCell(c, r) {
  if (quiz.busy || quiz.cols[c][r].done) return;
  const text = quiz.cols[c][r].text;
  const at = quiz.picked.findIndex(p => p.c === c && p.r === r);
  if (at >= 0) quiz.picked.splice(at, 1); // 고른 칸을 다시 누르면 고르기를 취소한다
  else {
    // 같은 열에서 글자가 똑같은 칸을 누르면 바꿔 고른 것으로 본다
    const same = quiz.picked.findIndex(p => p.c === c && quiz.cols[c][p.r].text === text);
    if (same >= 0) quiz.picked.splice(same, 1);
    quiz.picked.push({ c, r });
    // 고른 칸들과 모두 맞는, 아직 못 맞힌 한자
    const fits = quiz.items.map((it, k) => k).filter(k => !quiz.solved.has(k)
      && quiz.picked.every(p => quiz.items[k][p.c] === quiz.cols[p.c][p.r].text));
    if (!fits.length) {
      quiz.busy = true;
      showQuiz();
      quiz.picked.forEach(p => cellOf(p.c, p.r).classList.add('wrong'));
      setTimeout(() => {
        document.querySelectorAll('.qcell.wrong').forEach(e => e.classList.remove('wrong'));
        quiz.picked = [];
        quiz.busy = false;
        showQuiz();
      }, 700);
      return;
    }
    if (quiz.picked.length === QUIZ_COLS.length) {
      quiz.solved.add(fits[0]);
      quiz.picked.forEach(p => { quiz.cols[p.c][p.r].done = true; });
      quiz.picked = [];
    }
  }
  showQuiz();
}

// 펼친 창은 ▾를 다시 누르거나 다른 곳을 누르면 닫는다. 스크롤에는 click이 생기지 않으므로 닫히지 않는다.
// 창을 닫는 터치는 칸을 고르지 않는다.
document.addEventListener('click', e => {
  if (!quiz || !$('#quiz')) return;
  const more = e.target.closest('.qmore'), open = $('.qdrop');
  if (open) {
    const same = more && more.parentNode === open.parentNode;
    open.parentNode.querySelector('.qmore').setAttribute('aria-expanded', 'false');
    open.remove();
    if (!more || same) return;
  }
  if (more) {
    const cell = more.parentNode, c = +cell.dataset.c;
    const lines = c >= 2 ? quiz.cols[c][+cell.dataset.r].text.split('・') : [quiz.cols[c][+cell.dataset.r].text];
    cell.insertAdjacentHTML('beforeend', `<div class="qdrop${c >= 2 ? ' right' : ''}" lang="ja">${lines.map(l => `<div>${esc(l)}</div>`).join('')}</div>`);
    more.setAttribute('aria-expanded', 'true');
    return;
  }
  if (e.target.closest('#newQuiz')) {
    render();
    return;
  }
  const pick = e.target.closest('.qpick');
  if (pick) pickCell(+pick.parentNode.dataset.c, +pick.parentNode.dataset.r);
});
