import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, PageSizes, rgb } from 'pdf-lib';

const ink = rgb(0.12, 0.16, 0.27);
const muted = rgb(0.35, 0.39, 0.49);
const violet = rgb(0.32, 0.27, 0.69);
const line = rgb(0.86, 0.87, 0.92);
const paperTint = rgb(0.96, 0.96, 0.995);
const [pageWidth, pageHeight] = PageSizes.A4;
const margin = 46;
const bottom = 58;
const contentWidth = pageWidth - 2 * margin;

const itemLabels = {
  question: '첫 답',
  transfer: '새 상황의 답',
  remedy: '추가 퀘스트의 답',
  recheck: '도움 뒤 다시 확인한 답',
};

let fontRequest;

function loadFont() {
  fontRequest ??= fetch('/fonts/NotoSansKR-Regular.ttf').then((response) => {
    if (!response.ok) throw new Error('PDF용 한글 글꼴을 열 수 없어요.');
    return response.arrayBuffer();
  }).catch((error) => {
    fontRequest = undefined;
    throw error;
  });
  return fontRequest;
}

function assessment(record, demo) {
  if (record?.stage === 'confirmed') return demo ? '활동 확인' : '이해 확인';
  if (record?.pending || record?.stage === 'analysis-pending') return '분석 대기';
  if (record?.stage === 'transfer' || record?.stage === 'needs-transfer') return '새 상황 확인 중';
  if (['remedy', 'recheck', 'practice', 'needs-practice'].includes(record?.stage)) return '추가 확인 필요';
  return record?.attempts?.length ? '진행 중' : '시작 전';
}

function reportFeedback(record) {
  const text = record?.feedback?.trim();
  if (!text || record.pending) return null;
  const copiesReason = record.attempts?.some(({ reason }) => {
    const explanation = reason?.trim();
    return explanation?.length >= 2 && text.includes(explanation);
  });
  return copiesReason ? null : text;
}

export async function createReportPdf({
  unit,
  quests = unit.quests,
  records = {},
  includeResponses = false,
  demo = false,
  scope = '단원 전체',
  fontBytes,
}) {
  const document = await PDFDocument.create();
  document.registerFontkit(fontkit);
  // Keep original Hangul glyph IDs and use standard spaces in copied text.
  const font = await document.embedFont(fontBytes ?? await loadFont(), {
    features: { calt: false, liga: false, kern: false },
  });
  document.setTitle(`${unit.title} 학습 결과`);
  document.setCreator('과학 탐사대');
  const characterSet = new Set(font.getCharacterSet());
  const clean = (value) => Array.from(String(value ?? '').normalize('NFC').replace(/\r\n?/gu, '\n').replace(/\t/gu, ' '))
    .map((character) => {
      if (character === '\n' || characterSet.has(character.codePointAt(0))) return character;
      if (/\p{C}/u.test(character)) return '';
      return '□';
    }).join('');

  function wrap(value, size, width) {
    const wrapped = [];
    const fits = (text) => font.widthOfTextAtSize(text, size) <= width;
    for (const paragraph of clean(value).split('\n')) {
      let current = '';
      for (const word of paragraph.trim().split(/\s+/u)) {
        const joined = current ? `${current} ${word}` : word;
        if (fits(joined)) {
          current = joined;
          continue;
        }
        if (current) wrapped.push(current);
        current = '';
        for (const character of word) {
          if (current && !fits(current + character)) {
            wrapped.push(current);
            current = '';
          }
          current += character;
        }
      }
      wrapped.push(current);
    }
    return wrapped;
  }

  let page;
  let cursor;

  function addPage() {
    page = document.addPage(PageSizes.A4);
    const headerY = pageHeight - margin;
    page.drawText('과학 탐사대', { x: margin, y: headerY, font, size: 11, color: violet });
    page.drawLine({ start: { x: margin, y: headerY - 14 }, end: { x: pageWidth - margin, y: headerY - 14 }, color: line, thickness: 0.65 });
    cursor = headerY - 42;
  }

  function ensureSpace(height) {
    if (cursor - height < bottom) addPage();
  }

  function write(value, { x = margin, width = pageWidth - margin - x, size = 11, color = ink, gap = 0 } = {}) {
    const leading = size * 1.52;
    for (const text of wrap(value, size, width)) {
      ensureSpace(leading);
      if (text) page.drawText(text, { x, y: cursor, font, size, color });
      cursor -= leading;
    }
    cursor -= gap;
  }

  function writeModeSummary(entries) {
    const confirmedCount = entries.filter(({ record }) => record?.stage === 'confirmed').length;
    ensureSpace(76);
    page.drawRectangle({ x: margin, y: cursor - 42, width: contentWidth, height: 61, color: paperTint });
    write(`${demo ? '활동을 확인한 퀘스트' : '이해를 확인한 퀘스트'} ${confirmedCount} / ${entries.length}`, { x: margin + 13, size: 13, color: violet });
    write(includeResponses ? '응답 전체와 분석 결과' : '분석 결과만', { x: margin + 13, size: 10, color: muted, gap: 32 });
    if (demo) write('체험 모드에서는 선택한 답을 기준으로 기록을 정리해요.', { size: 10, color: muted, gap: 9 });
  }

  function writeAttempt(quest, attempt) {
    const label = itemLabels[attempt.item];
    if (!label) return;
    const question = attempt.item === 'recheck' ? quest.recheck ?? quest.transfer : quest[attempt.item];
    const chosen = question?.options?.[attempt.choice];
    const reason = typeof attempt.reason === 'string' ? attempt.reason.trim() : '';
    if (typeof chosen !== 'string' && !reason) return;

    ensureSpace(45);
    write(label, { x: margin + 12, size: 10, color: violet });
    if (typeof chosen === 'string') write(`고른 답  ${chosen}`, { x: margin + 12 });
    if (reason) write(`내 설명  ${reason}`, { x: margin + 12 });
    cursor -= 9;
  }

  const entries = Array.from(new Map(quests.map((quest) => [quest.id, quest])).values(), (quest) => ({
    quest,
    record: records[`${unit.id}/${quest.id}`],
  }));

  addPage();
  write('학습 결과', { size: 25, gap: 4 });
  write(unit.title, { size: 17 });
  const semester = unit.grade && unit.term ? `${unit.grade}학년 ${unit.term}학기` : '';
  write([semester, scope].filter(Boolean).join('  ·  '), { size: 10.5, color: muted, gap: 14 });
  writeModeSummary(entries);

  if (entries.length === 0) write('저장할 퀘스트를 골라 주세요.', { size: 11, color: muted });
  for (const { quest, record } of entries) {
    ensureSpace(73);
    write(quest.title, { size: 15 });
    write(quest.concept, { size: 10.5, color: muted });
    write(assessment(record, demo), { size: 11, color: violet, gap: 8 });
    const feedback = reportFeedback(record);
    if (feedback) write(feedback, { size: 10.5, color: muted, gap: 8 });

    if (includeResponses) {
      for (const attempt of record?.attempts ?? []) writeAttempt(quest, attempt);
    }

    if (cursor >= bottom) {
      page.drawLine({ start: { x: margin, y: cursor }, end: { x: pageWidth - margin, y: cursor }, color: line, thickness: 0.65 });
    }
    cursor -= 24;
  }

  const pages = document.getPages();
  for (const [index, reportPage] of pages.entries()) {
    const counter = `${index + 1} / ${pages.length}`;
    reportPage.drawText(counter, {
      x: pageWidth - margin - font.widthOfTextAtSize(counter, 9), y: margin - 14, font, size: 9, color: muted,
    });
  }

  return document.save();
}

export function saveReportPdf(bytes, filename = '과학 탐사대 학습 결과.pdf') {
  const name = filename.replace(/[<>:"/\\|?*\u0000-\u001f]/gu, '_');
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = /\.pdf$/iu.test(name) ? name : `${name}.pdf`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
