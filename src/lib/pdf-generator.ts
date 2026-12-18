import { jsPDF } from 'jspdf';
import type { Petition } from '@/types';

const emojiCache = new Map<string, string>();

/**
 * Renders a Unicode emoji onto a transparent offscreen canvas so jsPDF
 * can embed it crisply inline alongside standard PDF vector typography.
 */
function renderEmojiPng(emoji: string): string | null {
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

interface TextToken {
  kind: 'text' | 'emoji';
  value: string;
}

function tokenizeWithEmojis(input: string): TextToken[] {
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

function measureTokensWidth(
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
 */
function wrapRichText(
  doc: jsPDF,
  text: string,
  maxWidthMm: number,
  emojiSizeMm: number
): TextToken[][] {
  const words = text.split(/(\s+)/);
  const lines: TextToken[][] = [];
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

  return lines.length > 0 ? lines : [[{ kind: 'text', value: '' }]];
}

function drawRichLine(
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

export function generateRelationshipPetitionPdf(petitions: Petition[]): void {
  if (!petitions.length) {
    throw new Error('Add at least one relationship petition before generating the PDF.');
  }

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const marginX = 22;
  const contentWidth = pageWidth - marginX * 2;
  const bottomLimit = pageHeight - 24;

  const drawPageFrame = (pageNum: number) => {
    // Clean white background
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, pageWidth, pageHeight, 'F');

    // Subtle double official border in soft rose-taupe
    doc.setDrawColor(232, 195, 212);
    doc.setLineWidth(0.5);
    doc.rect(10, 10, pageWidth - 20, pageHeight - 20);

    doc.setDrawColor(244, 224, 234);
    doc.setLineWidth(0.25);
    doc.rect(12.5, 12.5, pageWidth - 25, pageHeight - 25);

    if (pageNum > 1) {
      doc.setFont('times', 'italic');
      doc.setFontSize(9);
      doc.setTextColor(145, 115, 130);
      doc.text('SUPI-OMMI RELATIONSHIP PETITION (Continued)', pageWidth / 2, 19, {
        align: 'center',
      });
    }
  };

  let currentPage = 1;
  drawPageFrame(currentPage);

  // Header
  let cursorY = 28;
  doc.setFont('times', 'bold');
  doc.setFontSize(24);
  doc.setTextColor(74, 34, 62);
  doc.text('PETITION', pageWidth / 2, cursorY, { align: 'center' });

  cursorY += 8.5;
  doc.setFont('times', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(186, 56, 118);
  doc.text('SUPI-OMMI RELATIONSHIP PETITION', pageWidth / 2, cursorY, {
    align: 'center',
  });

  cursorY += 5;
  doc.setDrawColor(219, 135, 174);
  doc.setLineWidth(0.45);
  doc.line(marginX + 20, cursorY, pageWidth - marginX - 20, cursorY);

  // Metadata block
  cursorY += 10;
  const formattedDate = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  doc.setFont('times', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(58, 42, 52);
  doc.text(`Date: ${formattedDate}`, marginX, cursorY);

  cursorY += 6.5;
  doc.text(
    `Total Number of Petitions: ${petitions.length}`,
    marginX,
    cursorY
  );

  // Section heading
  cursorY += 12;
  doc.setFont('times', 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(74, 34, 62);
  doc.text('THE PETITIONS', marginX, cursorY);

  cursorY += 2.5;
  doc.setDrawColor(235, 200, 218);
  doc.setLineWidth(0.3);
  doc.line(marginX, cursorY, pageWidth - marginX, cursorY);

  cursorY += 8;

  // Numbered list of petitions
  doc.setFont('times', 'normal');
  doc.setFontSize(11.5);
  doc.setTextColor(40, 32, 38);

  const lineHeight = 6.2;
  const emojiSizeMm = 4.2;
  const numberColWidth = 10;
  const textColWidth = contentWidth - numberColWidth;

  petitions.forEach((petition, idx) => {
    const numberLabel = `${idx + 1}.`;
    const trimmedContent = petition.content.trim();
    const fullText =
      petition.emoji && !trimmedContent.includes(petition.emoji)
        ? `${trimmedContent} ${petition.emoji}`
        : trimmedContent;

    const wrappedLines = wrapRichText(
      doc,
      fullText,
      textColWidth,
      emojiSizeMm
    );
    const blockHeight = wrappedLines.length * lineHeight + 3;

    if (cursorY + blockHeight > bottomLimit) {
      doc.addPage();
      currentPage += 1;
      drawPageFrame(currentPage);
      cursorY = 28;
      doc.setFont('times', 'normal');
      doc.setFontSize(11.5);
      doc.setTextColor(40, 32, 38);
    }

    doc.setFont('times', 'bold');
    doc.text(numberLabel, marginX, cursorY);
    doc.setFont('times', 'normal');

    wrappedLines.forEach((lineTokens, lineIndex) => {
      drawRichLine(
        doc,
        lineTokens,
        marginX + numberColWidth,
        cursorY + lineIndex * lineHeight,
        emojiSizeMm,
        'left'
      );
    });

    cursorY += blockHeight;
  });

  // Signature block kept together at the end
  const signatureBlockHeight = 52;
  if (cursorY + signatureBlockHeight > pageHeight - 20) {
    doc.addPage();
    currentPage += 1;
    drawPageFrame(currentPage);
    cursorY = 34;
  } else {
    cursorY = Math.max(cursorY + 12, pageHeight - 72);
  }

  // Divider above signatures
  doc.setDrawColor(225, 175, 200);
  doc.setLineWidth(0.35);
  doc.line(marginX, cursorY, pageWidth - marginX, cursorY);

  cursorY += 10;
  const boxWidth = (contentWidth - 12) / 2;
  const leftBoxX = marginX;
  const rightBoxX = marginX + boxWidth + 12;

  // Two side-by-side signature boxes
  doc.setDrawColor(232, 195, 212);
  doc.setFillColor(255, 251, 253);
  doc.roundedRect(leftBoxX, cursorY, boxWidth, 24, 2, 2, 'FD');
  doc.roundedRect(rightBoxX, cursorY, boxWidth, 24, 2, 2, 'FD');

  doc.setFont('times', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(74, 34, 62);
  doc.text("OMMI'S SIGNATURE", leftBoxX + boxWidth / 2, cursorY + 7.5, {
    align: 'center',
  });
  doc.text("SUPI'S SIGNATURE", rightBoxX + boxWidth / 2, cursorY + 7.5, {
    align: 'center',
  });

  doc.setFont('times', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(90, 70, 82);
  doc.text('Signature: __________________', leftBoxX + boxWidth / 2, cursorY + 18, {
    align: 'center',
  });
  doc.text('Signature: __________________', rightBoxX + boxWidth / 2, cursorY + 18, {
    align: 'center',
  });

  // Closing line below signatures
  cursorY += 34;
  doc.setFont('times', 'italic');
  doc.setFontSize(11.5);
  doc.setTextColor(175, 58, 114);
  const closingTokens = tokenizeWithEmojis(
    'Agreed with love, sealed with memories. 💗'
  );
  drawRichLine(doc, closingTokens, pageWidth / 2, cursorY, 4.2, 'center');

  // Add subtle page footer numbers across all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('times', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(150, 128, 140);
    doc.text(
      `SUPI-OMMI Official Relationship Petition  •  Page ${p} of ${totalPages}`,
      pageWidth / 2,
      pageHeight - 13.5,
      { align: 'center' }
    );
  }

  const fileDate = new Date().toISOString().slice(0, 10);
  doc.save(`SUPI-OMMI-Relationship-Petition-${fileDate}.pdf`);
}
