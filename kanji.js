'use strict';
/* 단어 화면의 한자 카드. 자료는 kanji.json (tools/한자자료만들기.py 로 만든다)
 kanji.json: { "警": { on: ["ケイ"], kun: ["いまし.める"], more: [상용한자표에 없는 읽기], rad: "言", n: 19,
   parts: [["敬", "공경할 경"], ...], hun: "경계할 경" } } */

let kanjiData = null, kanjiLoading = null;
function loadKanji() {
  kanjiLoading ??= fetch('kanji.json').then(res => {
    if (!res.ok) throw new Error(res.status);
    return res.json();
  }).then(data => { kanjiData = data; }).catch(e => { kanjiLoading = null; throw e; });
  return kanjiLoading;
}

/* ---------- 이 단어에서 쓰인 읽기 찾기 ---------- */
const VOICED = { か: 'が', き: 'ぎ', く: 'ぐ', け: 'げ', こ: 'ご', さ: 'ざ', し: 'じ', す: 'ず', せ: 'ぜ', そ: 'ぞ',
  た: 'だ', ち: 'じ', つ: 'づ', て: 'で', と: 'ど', は: 'ば', ひ: 'び', ふ: 'ぶ', へ: 'べ', ほ: 'ぼ' };
const HALF = { は: 'ぱ', ひ: 'ぴ', ふ: 'ぷ', へ: 'ぺ', ほ: 'ぽ' };
const stemOf = r => toHiragana(r.split('.')[0].replace(/-/g, ''));
const isOn = r => /^[ァ-ヺ]/.test(r);
// 읽기가 단어 안에서 바뀌는 모양: 연탁 (ひと → びと), 촉음 (がく → がっ, か.つ → かっ), 送り仮名 일부 (くす.ぶる → くすぶ)
function soundsOf(r, notFirst, notLast) {
  const stem = stemOf(r), okuri = toHiragana(r.split('.')[1] || '');
  const out = [stem];
  for (let k = 1; k < okuri.length; k++) out.push(stem + okuri.slice(0, k));
  if (/^[つるく]/.test(okuri)) out.push(stem + 'っ');
  if (notFirst) {
    if (VOICED[stem[0]]) out.push(VOICED[stem[0]] + stem.slice(1));
    if (HALF[stem[0]]) out.push(HALF[stem[0]] + stem.slice(1));
  }
  if (notLast) for (const s of [...out]) if (/[つくちき]$/.test(s)) out.push(s.slice(0, -1) + 'っ');
  return out;
}
// 한자들에 읽기를 하나씩 나눠 준다. 못 나누면 null
function divideReading(chars, reading, first, last) {
  const result = [];
  const walk = (i, rest) => {
    if (i === chars.length) return rest === '';
    const char = chars[i] === '々' && i ? chars[i - 1] : chars[i];
    const info = kanjiData && kanjiData[char];
    if (!info) return false;
    const more = info.more || [];
    for (const [kind, list, extra] of [['on', info.on], ['kun', info.kun], ['on', more.filter(isOn), true], ['kun', more.filter(r => !isOn(r)), true]])
      for (const r of list) {
        const stem = stemOf(r);
        if (!stem) continue;
        for (const s of soundsOf(r, !(first && i === 0), !(last && i === chars.length - 1)))
          if (rest.startsWith(s)) {
            result[i] = { kind, stem, extra: extra ? r : '', taken: s.length > stem.length && s.startsWith(stem) ? s.slice(stem.length) : '' };
            if (walk(i + 1, rest.slice(s.length))) return true;
          }
      }
    return false;
  };
  return walk(0, reading) ? result : null;
}
// 한자마다 바로 뒤에 오는 히라가나 (開けて → 開: けて)
function kanaAfter(text, reading) {
  const out = [], pieces = splitReading(text, reading);
  pieces.forEach((p, n) => {
    if (!p.reading) return;
    const count = [...p.text].filter(isKanji).length;
    for (let i = 0; i < count; i++) out.push(i === count - 1 && pieces[n + 1] ? toHiragana(pieces[n + 1].text) : '');
  });
  return out;
}
// 단어 안의 한자마다 { kind, stem, extra, after: [활용형 뒤, 기본형 뒤] } 를 돌려준다. 못 찾으면 null
function usedReadings(w) {
  const used = [], pieces = splitReading(w.text, w.reading);
  const after = kanaAfter(w.text, w.reading), baseAfter = kanaAfter(w.base, w.baseReading);
  pieces.forEach((p, n) => {
    if (!p.reading) return;
    const chars = [...p.text].filter(isKanji);
    const found = divideReading(chars, toHiragana(p.reading), n === 0, n === pieces.length - 1);
    chars.forEach((c, i) => {
      const at = used.length;
      used.push(found ? { ...found[i], after: [after[at] || '', baseAfter[at] || ''] } : null);
    });
  });
  return used;
}
// 한자별로 나눌 수 없고 통째로 읽는 부분을 찾는다 (今日 → きょう). 사전에 없는 한자가 섞였으면 알 수 없으므로 뺀다.
function wholeReadings(w) {
  if (!kanjiData) return [];
  const pieces = splitReading(w.text, w.reading);
  return pieces.filter((p, n) => {
    const chars = [...p.text];
    return p.reading && chars.length > 1 && chars.every(c => isKanji(c) && (c === '々' || kanjiData[c]))
      && !divideReading(chars, toHiragana(p.reading), n === 0, n === pieces.length - 1);
  });
}
function wholeHtml({ text, reading }) {
  const count = ['', '', '두', '세', '네'][[...text].length];
  return `<p class="whole sub"><span lang="ja">${esc(text)}</span>: ${count ? count + ' 글자를' : '글자들을'} 묶어서 <span lang="ja">${esc(reading)}</span>${/[んン]$/.test(reading) ? '으로' : '로'} 읽어요.</p>`;
}

/* ---------- 카드 ---------- */
const kunText = r => r.replace(/-/g, '').replace(/\.(.+)$/, '($1)');
// 동사의 끝 글자가 い단으로 바뀐 모양 (分かる → 分かり, 痛む → 痛み)
const I_ROW = { う: 'い', く: 'き', ぐ: 'ぎ', す: 'し', つ: 'ち', ぬ: 'に', ぶ: 'び', む: 'み', る: 'り' };
// 단어에 쓰인 읽기를 표시한다. 같은 읽기가 여럿이면 送り仮名가 단어와 가장 잘 맞는 하나만 고른다.
//  기본형 뒤와 똑같은 것 (合わない → 合う: あ(う)) > 활용한 모양이 맞는 것 (分かり: わ(かる)) > 많이 겹치는 것 (開けて: あ(ける))
//  그래도 같으면 사전에서 먼저 나오는 것 (大通り: おお)
function markUsed(list, used) {
  const same = (a, b) => { let k = 0; while (k < a.length && a[k] === b[k]) k++; return k; };
  const score = (okuri, after) => {
    if (okuri && after === okuri) return 100;
    const stem = I_ROW[okuri.slice(-1)] ? okuri.slice(0, -1) + I_ROW[okuri.slice(-1)] : '';
    if (stem && after.startsWith(stem)) return 50 + stem.length;
    return same(okuri, after);
  };
  const fit = list.map(r => (stemOf(r) === used.stem
    ? Math.max(...used.after.map(a => score(toHiragana(r.split('.')[1] || ''), used.taken + a))) : -1));
  const best = fit.indexOf(Math.max(...fit));
  return fit.map((f, i) => f >= 0 && i === best);
}
function readingsHtml(list, more, kind, used, toText) {
  const show = r => `<span lang="ja">${esc(toText(r))}</span>`;
  const mine = used && used.kind === kind ? used : null;
  // 상용한자표에 없는 읽기로 쓰였으면 그 읽기를 덧붙인다
  if (mine && mine.extra) {
    const extras = more.filter(r => isOn(r) === (kind === 'on')), marks = markUsed(extras, mine);
    return list.map(show).join('・') + (list.length ? '・' : '')
      + [...new Set(extras.filter((r, i) => marks[i]).map(show))].map(h => `<mark>${h}</mark>`).join('・') + ' <small>상용 외</small>';
  }
  if (!list.length) return '―';
  const marks = mine ? markUsed(list, mine) : [];
  return list.map((r, i) => (marks[i] ? `<mark>${show(r)}</mark>` : show(r))).join('・');
}
function kanjiCard(k, used) {
  const info = (kanjiData && kanjiData[k.char]) || null;
  const rows = [];
  if (info) {
    rows.push(['음', readingsHtml(info.on, info.more || [], 'on', used, r => r)]);
    rows.push(['훈', readingsHtml(info.kun, info.more || [], 'kun', used, kunText)]);
    if (info.parts) rows.push(['모양', info.parts.map(([c, h]) => `<span lang="ja">${esc(c)}</span> ${esc(h)}`).join(' + ')]);
    if (info.rad || info.n) rows.push(['부수', `<span lang="ja">${esc(info.rad || '')}</span>${info.rad && info.n ? ' · ' : ''}${info.n ? info.n + '획' : ''}`]);
  }
  return `<div class="kanji">
    <div class="glyph" lang="ja">${esc(k.char)}</div>
    <div class="info"><div class="hun">${esc(k.hun || (info && info.hun) || '')}</div>
      ${rows.length ? `<dl>${rows.map(([t, v]) => `<dt>${t}</dt><dd>${v}</dd>`).join('')}</dl>`
        : `<p class="sub">${kanjiData ? '사전에 없는 한자예요.' : '한자 풀이를 불러오는 중…'}</p>`}</div>
    <a class="dict" href="https://hanja.dict.naver.com/#/search?query=${encodeURIComponent(k.char)}" target="_blank" rel="noopener" aria-label="${esc(k.char)} 네이버 한자사전에서 보기">↗</a>
    ${markButton(k.char)}
  </div>`;
}
// 소절의 단어와 한자를 차례로 늘어놓는다. 앞에서 풀이한 한자는 글자만 작게 보여준다.
function wordsHtml(line) {
  const seen = new Set();
  return line.words.map(w => {
    const used = usedReadings(w), cards = [], again = [], mine = new Set();
    let n = 0;
    for (const c of [...w.text]) {
      if (!isKanji(c)) continue;
      const at = n++;
      if (c === '々') continue;
      const k = w.kanji.find(x => x.char === c) || { char: c, hun: '' };
      if (mine.has(c)) continue;
      if (seen.has(c)) { if (!again.includes(c)) again.push(c); continue; }
      seen.add(c);
      mine.add(c);
      cards.push(kanjiCard(k, used[at]));
    }
    return `<section class="word">
      <div class="ja" lang="ja">${rubyHtml(w.text, w.reading)}</div>
      <div class="meaning">${w.base === w.text ? '' : `<span class="ja" lang="ja">→ ${rubyHtml(w.base, w.baseReading)}</span>`}<span>${esc(w.meaning)}</span></div>
      ${wholeReadings(w).map(wholeHtml).join('')}
      ${cards.join('')}
      ${again.length ? `<p class="again sub">앞에 나온 한자: <span lang="ja">${again.map(esc).join(' ')}</span></p>` : ''}
    </section>`;
  }).join('');
}
