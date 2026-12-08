'use strict';
/* 곡 파일(글)을 앱이 쓰는 모양으로 바꾼다. 형식은 계획서 6번에 있다.

 song: { title, artist, videoId, lines: [line], problems: [고칠 점] }
 line: { start, end, ja, ko, words: [word] }        시간은 초
 word: { text 가사에 나온 모양, reading, base 기본형, baseReading, meaning, kanji: [{ char, hun }] } */

const isKanji = t => /[\p{Script=Han}々]/u.test(t);
const isJapanese = t => isKanji(t) || /[ぁ-ゖァ-ヺ]/.test(t);
const toHiragana = t => t.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));

const TIME = '(\\d+):(\\d{1,2}(?:\\.\\d+)?)';
const TIME_ROW = new RegExp(`^\\[\\s*${TIME}\\s*[-–—~～]\\s*${TIME}\\s*\\]$`);
const KANA = '[ぁ-ゖァ-ヺー・\\s]+';
const READING = `\\s*[(（](${KANA})[)）]\\s*`;
const WORD_ROW = new RegExp(`^([^(（→]+?)${READING}(?:(?:→|->)\\s*([^(（]+?)${READING})?(.+)$`);
const KANA_WORD_ROW = /^([ぁ-ゖァ-ヺー]+)\s+(?:(?:→|->)\s*([ぁ-ゖァ-ヺー]+)\s+)?(.+)$/; // 가나 단어는 읽는 법을 생략할 수 있다

function parseWord(row) {
  const [left, right = ''] = row.split(/[|｜]/).map(s => s.trim());
  const kanji = right.split(/[,，、]/).map(s => s.trim()).filter(Boolean).map(s => {
    const char = [...s][0];
    return { char, hun: s.slice(char.length).trim() };
  });
  let m = left.match(WORD_ROW);
  if (m) {
    const text = m[1].trim(), reading = m[2].trim();
    return { text, reading, base: m[3] ? m[3].trim() : text, baseReading: m[4] ? m[4].trim() : reading, meaning: m[5].trim(), kanji };
  }
  m = left.match(KANA_WORD_ROW);
  if (m) return { text: m[1], reading: m[1], base: m[2] || m[1], baseReading: m[2] || m[1], meaning: m[3].trim(), kanji };
  return null;
}

function parseSong(source) {
  const song = { title: '', artist: '', videoId: '', lines: [], problems: [] };
  const problem = (no, msg) => song.problems.push(`${no}번째 줄: ${msg}`);
  let line = null, noTime = 0;

  const finishLine = () => {
    if (!line) return;
    if (!line.ja) problem(line.no, '소절에 가사가 없어요.');
    else if (!line.ko && isJapanese(line.ja)) // 외국어 소절은 원문만 적는다
      problem(line.no, '소절에 한국어 가사가 없어요.');
    const places = placeWords(line);
    line.words.forEach((w, i) => {
      if (!places.some(p => p.word === i)) problem(w.no, `"${w.text}"이(가) 가사에 없어요.`);
      const noHun = [...w.text].filter(c => isKanji(c) && c !== '々' && !w.kanji.some(k => k.char === c && k.hun));
      if (noHun.length) problem(w.no, `훈음이 없는 한자가 있어요: ${noHun.join(' ')}`);
    });
    const noWord = uncoveredKanji(line, places);
    if (noWord) problem(line.no, `단어 풀이에 빠진 한자가 있어요: ${noWord}`);
    song.lines.push(line);
  };

  source.replace(/^﻿/, '').split(/\r?\n/).forEach((raw, i) => {
    const row = raw.trim(), no = i + 1;
    if (!row) return;
    const time = row.match(TIME_ROW);
    if (time) {
      finishLine();
      const [m1, s1, m2, s2] = time.slice(1).map(Number);
      line = { no, start: m1 * 60 + s1, end: m2 * 60 + s2, ja: '', ko: '', words: [] };
      if (!line.start && !line.end) { line.start = line.end = null; noTime++; } // [0:00 - 0:00] 은 아직 시간을 안 넣은 소절
      else if (line.end <= line.start) problem(no, '끝 시간이 시작 시간보다 빨라요.');
    } else if (row.startsWith('[')) {
      // 시간을 잘못 적어도 뒤따르는 가사가 앞 소절에 섞이지 않게 새 소절로 둔다
      finishLine();
      problem(no, `시간을 읽지 못했어요: ${row}`);
      line = { no, start: null, end: null, ja: '', ko: '', words: [] };
    } else if (!line) {
      const head = row.match(/^(제목|가수|주소)\s*[:：]\s*(.*)$/);
      if (!head) problem(no, `읽지 못했어요: ${row}`);
      else if (head[1] === '제목') song.title = head[2];
      else if (head[1] === '가수') song.artist = head[2];
      else song.videoId = (head[2].match(/(?:[?&]v=|youtu\.be\/)([\w-]{11})/) || [])[1] || '';
    } else if (line.ko && /^[-•]\s*/.test(row)) {
      const word = parseWord(row.replace(/^[-•]\s*/, ''));
      if (word) line.words.push({ ...word, no });
      else problem(no, `단어를 읽지 못했어요: ${row}`);
    } else if (!line.ja) line.ja = row;
    else if (!line.ko) line.ko = row;
    else problem(no, `읽지 못했어요: ${row}`);
  });
  finishLine();

  if (noTime) song.problems.unshift(`시간을 넣지 않은 소절이 ${noTime}개 있어요.`);
  if (!song.title) song.problems.unshift('제목이 없어요.');
  if (!song.videoId) song.problems.unshift('유튜브 주소가 없거나 잘못됐어요.');
  if (!song.lines.length) song.problems.unshift('소절이 하나도 없어요.');
  return song;
}

/* ---------- 한자 위 히라가나 ---------- */
// 각 단어가 가사의 어디에 있는지 찾는다: [{ from, to, word: 단어 순서 }]
function placeWords(line) {
  const places = [];
  const find = (text, from) => {
    for (let a = line.ja.indexOf(text, from); a >= 0; a = line.ja.indexOf(text, a + 1))
      if (places.every(p => a + text.length <= p.from || a >= p.to)) return a;
    return -1;
  };
  let cursor = 0;
  line.words.forEach((w, word) => {
    let from = find(w.text, cursor);
    if (from < 0) from = find(w.text, 0);
    if (from < 0) return;
    cursor = from + w.text.length;
    places.push({ from, to: cursor, word });
  });
  // 한 소절에 같은 한자 단어가 여러 번 나오면 모두 찾는다
  line.words.forEach((w, word) => {
    if (!isKanji(w.text)) return;
    for (let from = find(w.text, 0); from >= 0; from = find(w.text, 0)) places.push({ from, to: from + w.text.length, word });
  });
  return places.sort((a, b) => a.from - b.from);
}
function uncoveredKanji(line, places) {
  let rest = '', pos = 0;
  for (const p of places) { rest += line.ja.slice(pos, p.from); pos = p.to; }
  return [...rest + line.ja.slice(pos)].filter(isKanji).join(' ');
}
// 見上げる + みあげる → [見上, みあ] [げる] : 한자 부분에만 읽는 법을 붙인다
function splitReading(text, reading) {
  if (!isKanji(text)) return [{ text }];
  const isKana = p => /^[ぁ-ゖァ-ヺー]/.test(p);
  const parts = text.match(/[ぁ-ゖァ-ヺー]+|[^ぁ-ゖァ-ヺー]+/g);
  const pattern = parts.map(p => (isKana(p) ? toHiragana(p) : '(.+?)')).join('');
  const m = toHiragana(reading.replace(/\s/g, '')).match(new RegExp(`^${pattern}$`));
  if (!m) return [{ text, reading }];
  let i = 1;
  return parts.map(p => (isKana(p) ? { text: p } : { text: p, reading: m[i++] }));
}
