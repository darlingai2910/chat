import { jsPDF } from 'jspdf';

const emojiCache = new Map<string, string>();

/**
 * Renders a Unicode emoji onto a transparent offscreen canvas so jsPDF
 * can embed it crisply inline alongside standard PDF vector typography.
 */
export function renderEmojiPng(emoji: string): string | null {
  if (typeof document === 'undefined') return null;
  const cached = emojiCache.get(emoji);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  const size = 64;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, size, size);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font =
    '48px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  ctx.fillText(emoji, size / 2, size / 2 + 2);

  const dataUrl = canvas.toDataURL('image/png');
  emojiCache.set(emoji, dataUrl);
  return dataUrl;
}

const EMOJI_SEGMENT_RE =
  /(\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*)/gu;

export interface TextToken {
  kind: 'text' | 'emoji';
  value: string;
}

export function tokenizeWithEmojis(input: string): TextToken[] {
  const tokens: TextToken[] = [];
  let lastIndex = 0;

  for (const match of input.matchAll(EMOJI_SEGMENT_RE)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      tokens.push({ kind: 'text', value: input.slice(lastIndex, idx) });
    }
    tokens.push({ kind: 'emoji', value: match[0] });
    lastIndex = idx + match[0].length;
  }

  if (lastIndex < input.length) {
    tokens.push({ kind: 'text', value: input.slice(lastIndex) });
  }

  return tokens;
}

export function measureTokensWidth(
  doc: jsPDF,
  tokens: TextToken[],
  emojiSizeMm: number
): number {
  let width = 0;
  for (const token of tokens) {
    if (token.kind === 'text') {
      width += doc.getTextWidth(token.value);
    } else {
      width += emojiSizeMm + 0.8;
    }
  }
  return width;
}

/**
 * Wraps text with emojis into lines that fit maxWidthMm, returning line token arrays.
 * Preserves explicit newlines inside multi-line messages.
 */
export function wrapRichText(
  doc: jsPDF,
  text: string,
  maxWidthMm: number,
  emojiSizeMm: number
): TextToken[][] {
  const paragraphs = text.split(/\r?\n/);
  const lines: TextToken[][] = [];

  for (const paragraph of paragraphs) {
    if (paragraph === '') {
      lines.push([{ kind: 'text', value: '' }]);
      continue;
    }

    const words = paragraph.split(/(\s+)/);
    let currentLine: TextToken[] = [];
    let currentWidth = 0;

    for (const chunk of words) {
      if (!chunk) continue;
      const chunkTokens = tokenizeWithEmojis(chunk);
      const chunkWidth = measureTokensWidth(doc, chunkTokens, emojiSizeMm);

      if (
        currentLine.length > 0 &&
        currentWidth + chunkWidth > maxWidthMm &&
        chunk.trim() !== ''
      ) {
        lines.push(currentLine);
        currentLine = chunkTokens;
        currentWidth = chunkWidth;
      } else {
        currentLine.push(...chunkTokens);
        currentWidth += chunkWidth;
      }
    }

    if (currentLine.length > 0) {
      lines.push(currentLine);
    }
  }

  return lines.length > 0 ? lines : [[{ kind: 'text', value: '' }]];
}

export function drawRichLine(
  doc: jsPDF,
  tokens: TextToken[],
  x: number,
  y: number,
  emojiSizeMm: number,
  align: 'left' | 'center' = 'left'
): void {
  const totalWidth = measureTokensWidth(doc, tokens, emojiSizeMm);
  let cursorX = align === 'center' ? x - totalWidth / 2 : x;

  for (const token of tokens) {
    if (token.kind === 'text') {
      if (token.value.length > 0) {
        doc.text(token.value, cursorX, y);
        cursorX += doc.getTextWidth(token.value);
      }
    } else {
      const png = renderEmojiPng(token.value);
      if (png) {
        doc.addImage(
          png,
          'PNG',
          cursorX,
          y - emojiSizeMm * 0.78,
          emojiSizeMm,
          emojiSizeMm
        );
      }
      cursorX += emojiSizeMm + 0.8;
    }
  }
}
