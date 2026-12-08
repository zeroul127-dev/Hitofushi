'use strict';
/* 한자 쓰기 칸. 흐린 글자에 획 번호와 화살표를 보여주고, 그 위에 따라 쓴다. 채점은 하지 않는다.
 획순 자료: KanjiVG (http://kanjivg.tagaini.net), Ulrich Apel, CC BY-SA 3.0 */
const PAD = 109; // KanjiVG 좌표의 한 변

let strokesLoading = null;
function loadStrokes() {
  strokesLoading ??= fetch('strokes.json').then(res => {
    if (!res.ok) throw new Error(res.status);
    return res.json();
  }).catch(e => { strokesLoading = null; throw e; });
  return strokesLoading;
}

function guideSvg(char, strokes) {
  if (!strokes) return `<svg viewBox="0 0 ${PAD} ${PAD}"><text class="glyph" x="50%" y="50%" lang="ja">${char}</text></svg>`;
  return `<svg viewBox="0 0 ${PAD} ${PAD}">
    <defs><marker id="arrow" viewBox="0 0 6 6" refX="4" refY="3" markerWidth="5" markerHeight="5" markerUnits="userSpaceOnUse" orient="auto"><path d="M0,0 L6,3 L0,6 z"/></marker></defs>
    ${strokes.map(s => `<path class="faint" d="${s[0]}"/>`).join('')}
    ${strokes.map(s => `<path class="way" d="${s[0]}" marker-end="url(#arrow)"/>`).join('')}
    ${strokes.map((s, i) => `<text class="no" x="${s[1]}" y="${s[2]}">${i + 1}</text>`).join('')}</svg>`;
}

// box 안에 쓰기 칸을 만든다. 한자를 바꿀 때마다 다시 부른다.
async function openPad(box, char) {
  box.dataset.char = char;
  box.innerHTML = '<div class="guide"></div><canvas></canvas>';
  setUpInk(box.querySelector('canvas'));
  let strokes, note = '';
  try {
    strokes = (await loadStrokes())[char];
    if (!strokes) note = '획순 자료가 없는 한자예요.';
  } catch { note = '획순 자료를 불러오지 못했어요.'; }
  if (box.dataset.char !== char || !box.isConnected) return; // 기다리는 동안 다른 한자로 넘어갔다
  box.querySelector('.guide').innerHTML = guideSvg(char, strokes);
  document.querySelector('#padNote').textContent = note;
}

function setUpInk(canvas) {
  const size = canvas.clientWidth, dpr = window.devicePixelRatio || 1;
  canvas.width = canvas.height = Math.round(size * dpr);
  const ctx = canvas.getContext('2d');
  ctx.scale(canvas.width / PAD, canvas.width / PAD);
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#fff';

  let pen = null, last, mid;
  const at = e => {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * PAD, y: (e.clientY - r.top) / r.height * PAD };
  };
  canvas.onpointerdown = e => {
    if (pen !== null || e.button !== 0) return; // 손가락 하나만 따라간다
    pen = e.pointerId;
    canvas.setPointerCapture(pen);
    last = mid = at(e);
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
  };
  canvas.onpointermove = e => {
    if (e.pointerId !== pen) return;
    const events = e.getCoalescedEvents?.() ?? [];
    for (const p of (events.length ? events : [e]).map(at)) {
      const next = { x: (last.x + p.x) / 2, y: (last.y + p.y) / 2 };
      ctx.beginPath();
      ctx.moveTo(mid.x, mid.y);
      ctx.quadraticCurveTo(last.x, last.y, next.x, next.y);
      ctx.stroke();
      last = p;
      mid = next;
    }
  };
  canvas.onpointerup = canvas.onpointercancel = e => {
    if (e.pointerId !== pen) return;
    pen = null;
    ctx.beginPath();
    ctx.moveTo(mid.x, mid.y);
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
  };
}
function clearPad(box) {
  const canvas = box.querySelector('canvas');
  canvas.getContext('2d').clearRect(0, 0, PAD, PAD);
}
