/**
 * LRC 歌词解析 + 翻译合并。
 *
 * 支持 `[mm:ss.xx]` / `[mm:ss.xxx]` / `[mm:ss:xx]`，一行多个时间标签，
 * 返回按时间升序的 `{ time, text, tr }`（time 单位毫秒）。
 */
'use strict';

const TAG_RE = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;

function parseTimestamp(match) {
  const minutes = Number(match[1]) || 0;
  const seconds = Number(match[2]) || 0;
  const fractionRaw = match[3] || '0';
  const fraction = Number(fractionRaw.padEnd(3, '0').slice(0, 3)) || 0;
  return minutes * 60_000 + seconds * 1_000 + fraction;
}

function parseLrc(text) {
  const lines = [];
  for (const rawLine of String(text || '').split(/\r?\n/)) {
    const stamps = [];
    TAG_RE.lastIndex = 0;
    let match;
    while ((match = TAG_RE.exec(rawLine)) !== null) stamps.push(parseTimestamp(match));
    if (stamps.length === 0) continue;
    const content = rawLine.replace(TAG_RE, '').trim();
    if (!content) continue;
    for (const time of stamps) lines.push({ time, text: content, tr: '' });
  }
  lines.sort((a, b) => a.time - b.time);
  return lines;
}

function parseTranslation(text) {
  const map = new Map();
  for (const line of parseLrc(text)) {
    if (!map.has(line.time)) map.set(line.time, line.text);
  }
  return map;
}

function mergeTranslation(lines, translationMap) {
  return lines.map((line) => ({
    ...line,
    tr: translationMap.get(line.time) || '',
  }));
}

function parseLyricPayload(payload) {
  const original = payload?.lrc?.lyric || '';
  const translated = payload?.tlyric?.lyric || '';
  const lines = parseLrc(original);
  const merged = mergeTranslation(lines, parseTranslation(translated));
  return merged.filter((line) => line.text || line.tr);
}

module.exports = { parseLrc, parseTranslation, mergeTranslation, parseLyricPayload };
