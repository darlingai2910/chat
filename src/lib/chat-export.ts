import { jsPDF } from 'jspdf';
import type { Message } from '@/types';
import {
  drawRichLine,
  measureTokensWidth,
  tokenizeWithEmojis,
  wrapRichText,
} from './pdf-rich-text';

function formatDateHeading(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

function formatDayKey(iso: string): string {
  try {
    const d = new Date(iso);
    return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  } catch {
    return iso;
  }
}

function formatShortTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function formatShortDateTime(iso: string): string {
  try {
    const d = new Date(iso);
    const day = d.toLocaleDateString([], { month: 'short', day: 'numeric' });
    const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return `${day} · ${time}`;
  } catch {
    return '';
  }
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/**
 * Generates an A4 multi-page PDF of ONLY the middle chat box ("OUR LITTLE CONVERSATION")
 * preserving its exact bubble design, pastel colors, alignment, moods, and timestamps
 * from the first message to the last.
 */
export function generateConversationPdf(messages: Message[]): void {
  if (!messages.length) {
    throw new Error('Send at least one message before downloading the conversation.');
  }

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const cardX = 12;
  const cardY = 12;
  const cardWidth = pageWidth - cardX * 2;
  const cardHeight = pageHeight - cardY * 2;
  const innerLeft = cardX + 8;
  const innerRight = cardX + cardWidth - 8;
  const bottomLimit = cardY + cardHeight - 12;

  const firstDate = formatDateHeading(messages[0].created_at);
  const lastDate = formatDateHeading(messages[messages.length - 1].created_at);
  const dateRange =
    firstDate === lastDate ? firstDate : `${firstDate} — ${lastDate}`;

  const drawChatCardFrame = (pageNum: number): number => {
    // Soft blush pastel outer background
    doc.setFillColor(255, 244, 249);
    doc.rect(0, 0, pageWidth, pageHeight, 'F');

    // Middle chat box glass card
    doc.setFillColor(255, 250, 253);
    doc.setDrawColor(249, 168, 212);
    doc.setLineWidth(0.45);
    doc.roundedRect(cardX, cardY, cardWidth, cardHeight, 6, 6, 'FD');

    // Card header band
    doc.setFillColor(255, 241, 247);
    doc.roundedRect(cardX + 0.3, cardY + 0.3, cardWidth - 0.6, pageNum === 1 ? 23 : 16, 5.5, 5.5, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(pageNum === 1 ? 13 : 11);
    doc.setTextColor(91, 40, 73);
    const titleTokens = tokenizeWithEmojis(
      pageNum === 1
        ? 'OUR LITTLE CONVERSATION 💗'
        : 'OUR LITTLE CONVERSATION 💗 (Continued)'
    );
    drawRichLine(
      doc,
      titleTokens,
      innerLeft,
      cardY + (pageNum === 1 ? 10.5 : 10),
      pageNum === 1 ? 4.3 : 3.8,
      'left'
    );

    if (pageNum === 1) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(219, 39, 119);
      doc.text(
        `SUPI-OMMI  •  ${messages.length} messages  •  ${dateRange}`,
        innerLeft,
        cardY + 17.5
      );
    }

    // Divider line under card header
    const headerBottom = cardY + (pageNum === 1 ? 23.5 : 16.5);
    doc.setDrawColor(252, 231, 243);
    doc.setLineWidth(0.35);
    doc.line(innerLeft, headerBottom, innerRight, headerBottom);

    return headerBottom + 7;
  };

  let currentPage = 1;
  let cursorY = drawChatCardFrame(currentPage);
  let lastDayKey = '';

  const maxBubbleWidth = 118;
  const bubblePadX = 4.5;
  const bubblePadY = 3.8;
  const lineHeight = 5.0;
  const emojiSizeMm = 3.7;

  const ensureSpace = (neededMm: number) => {
    if (cursorY + neededMm > bottomLimit) {
      doc.addPage();
      currentPage += 1;
      cursorY = drawChatCardFrame(currentPage);
    }
  };

  for (const msg of messages) {
    const dayKey = formatDayKey(msg.created_at);
    if (dayKey !== lastDayKey) {
      ensureSpace(12);
      const dayLabel = formatDateHeading(msg.created_at);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      const pillWidth = Math.min(doc.getTextWidth(dayLabel) + 12, 95);
      doc.setFillColor(253, 242, 248);
      doc.setDrawColor(251, 207, 232);
      doc.setLineWidth(0.25);
      doc.roundedRect(
        pageWidth / 2 - pillWidth / 2,
        cursorY - 3.8,
        pillWidth,
        6.2,
        3,
        3,
        'FD'
      );
      doc.setTextColor(190, 24, 93);
      doc.text(dayLabel, pageWidth / 2, cursorY + 0.5, { align: 'center' });
      cursorY += 8.5;
      lastDayKey = dayKey;
    }

    const isOmmi = msg.sender === 'ommi';
    const senderHeader = isOmmi
      ? `Ommi 💙 ${msg.mood || '💙'}`
      : `Supi 🌸 ${msg.mood || '🌸'}`;
    const timeText = formatShortDateTime(msg.created_at);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    const headerTokens = tokenizeWithEmojis(senderHeader);
    const headerWidth = measureTokensWidth(doc, headerTokens, 3.3);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.8);
    const wrappedLines = wrapRichText(
      doc,
      msg.content,
      maxBubbleWidth - bubblePadX * 2,
      emojiSizeMm
    );

    let maxLineWidth = headerWidth;
    for (const line of wrappedLines) {
      maxLineWidth = Math.max(
        maxLineWidth,
        measureTokensWidth(doc, line, emojiSizeMm)
      );
    }

    doc.setFontSize(7.5);
    maxLineWidth = Math.max(maxLineWidth, doc.getTextWidth(timeText));

    const bubbleWidth = Math.min(
      maxBubbleWidth,
      Math.max(42, maxLineWidth + bubblePadX * 2)
    );
    const bubbleHeight =
      bubblePadY * 2 + 4.8 + wrappedLines.length * lineHeight + 4.2;

    ensureSpace(bubbleHeight + 3);

    const bubbleX = isOmmi ? innerLeft : innerRight - bubbleWidth;

    if (isOmmi) {
      doc.setFillColor(239, 246, 255);
      doc.setDrawColor(191, 219, 254);
    } else {
      doc.setFillColor(253, 242, 248);
      doc.setDrawColor(251, 207, 232);
    }
    doc.setLineWidth(0.35);
    doc.roundedRect(bubbleX, cursorY, bubbleWidth, bubbleHeight, 3.5, 3.5, 'FD');

    // Sender header inside bubble
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    if (isOmmi) {
      doc.setTextColor(29, 78, 216);
    } else {
      doc.setTextColor(190, 24, 93);
    }
    drawRichLine(
      doc,
      headerTokens,
      bubbleX + bubblePadX,
      cursorY + bubblePadY + 2.8,
      3.3,
      'left'
    );

    // Message content lines
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.8);
    if (isOmmi) {
      doc.setTextColor(37, 50, 74);
    } else {
      doc.setTextColor(74, 34, 57);
    }

    let textY = cursorY + bubblePadY + 8.0;
    for (const lineTokens of wrappedLines) {
      drawRichLine(
        doc,
        lineTokens,
        bubbleX + bubblePadX,
        textY,
        emojiSizeMm,
        'left'
      );
      textY += lineHeight;
    }

    // Timestamp inside bubble
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    if (isOmmi) {
      doc.setTextColor(59, 130, 246);
    } else {
      doc.setTextColor(219, 39, 119);
    }
    doc.text(timeText, bubbleX + bubblePadX, textY + 0.8);

    cursorY += bubbleHeight + 3.5;
  }

  // Page numbers
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(140, 102, 128);
    doc.text(
      `SUPI-OMMI • Our Little Conversation • Page ${p} of ${totalPages}`,
      pageWidth / 2,
      pageHeight - 5.5,
      { align: 'center' }
    );
  }

  const fileDate = new Date().toISOString().slice(0, 10);
  doc.save(`SUPI-OMMI-Our-Conversation-${fileDate}.pdf`);
}

/**
 * Generates and downloads a standalone single-file HTML page showing ONLY the middle chat box
 * ("OUR LITTLE CONVERSATION") with the exact same dreamy white-lily & pastel bubble design
 * from the first message to the last (no scroll cutoff).
 */
export function generateConversationHtml(messages: Message[]): void {
  if (!messages.length) {
    throw new Error('Send at least one message before downloading the chat page.');
  }

  let lastDayKey = '';
  const bodyBlocks: string[] = [];

  for (const msg of messages) {
    const dayKey = formatDayKey(msg.created_at);
    if (dayKey !== lastDayKey) {
      bodyBlocks.push(
        `<div class="day-divider"><span>${escapeHtml(formatDateHeading(msg.created_at))}</span></div>`
      );
      lastDayKey = dayKey;
    }

    const isOmmi = msg.sender === 'ommi';
    const sideClass = isOmmi ? 'row-left' : 'row-right';
    const bubbleClass = isOmmi ? 'bubble-ommi' : 'bubble-supi';
    const senderName = isOmmi ? 'Ommi 💙' : 'Supi 🌸';
    const mood = escapeHtml(msg.mood || (isOmmi ? '💙' : '🌸'));
    const contentHtml = escapeHtml(msg.content).replace(/\r?\n/g, '<br />');
    const timeLabel = escapeHtml(
      `${formatShortTime(msg.created_at)} · ${formatDateHeading(msg.created_at)}`
    );

    bodyBlocks.push(`
      <div class="msg-row ${sideClass}">
        <div class="bubble ${bubbleClass}">
          <div class="bubble-meta">${senderName} <span>${mood}</span></div>
          <div class="bubble-text">${contentHtml}</div>
          <div class="bubble-time">${timeLabel}</div>
        </div>
      </div>
    `);
  }

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>SUPI-OMMI 💗 — Our Little Conversation</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      padding: 32px 16px 48px;
      font-family: "Avenir Next", "Segoe UI", system-ui, -apple-system, sans-serif;
      color: #3b2338;
      background:
        radial-gradient(circle at 12% 14%, rgba(255, 204, 224, 0.55) 0%, transparent 40%),
        radial-gradient(circle at 88% 12%, rgba(221, 214, 254, 0.65) 0%, transparent 42%),
        radial-gradient(circle at 50% 82%, rgba(254, 240, 219, 0.7) 0%, transparent 48%),
        linear-gradient(155deg, #fff5f9 0%, #f6efff 48%, #fffdf8 100%);
    }
    .chat-card {
      max-width: 780px;
      margin: 0 auto;
      border-radius: 28px;
      padding: 24px;
      background: linear-gradient(180deg, rgba(255, 255, 255, 0.9) 0%, rgba(255, 244, 249, 0.88) 100%);
      border: 1px solid rgba(249, 168, 212, 0.55);
      box-shadow: 0 20px 50px rgba(236, 72, 153, 0.14);
    }
    .card-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding-bottom: 16px;
      border-bottom: 1px solid rgba(251, 207, 232, 0.7);
    }
    .header-left {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .icon-box {
      width: 46px;
      height: 46px;
      border-radius: 16px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 22px;
      background: linear-gradient(135deg, #fce7f3, #ffe4e6, #f3e8ff);
    }
    h1 {
      margin: 0;
      font-size: 15px;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #5b2849;
    }
    .subtitle {
      margin: 3px 0 0;
      font-size: 12px;
      font-weight: 600;
      color: #db2777;
    }
    .badge {
      border-radius: 9999px;
      background: #fff;
      border: 1px solid rgba(249, 168, 212, 0.7);
      padding: 6px 12px;
      font-size: 11px;
      font-weight: 700;
      color: #831843;
    }
    .messages {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 20px 0;
    }
    .day-divider {
      display: flex;
      justify-content: center;
      margin: 8px 0 4px;
    }
    .day-divider span {
      background: rgba(255, 255, 255, 0.9);
      border: 1px solid rgba(251, 207, 232, 0.8);
      border-radius: 9999px;
      padding: 4px 12px;
      font-size: 11px;
      font-weight: 700;
      color: #be185d;
    }
    .msg-row {
      display: flex;
      flex-direction: column;
    }
    .row-left { align-items: flex-start; }
    .row-right { align-items: flex-end; }
    .bubble {
      max-width: 82%;
      padding: 11px 15px;
      border-radius: 18px;
      box-shadow: 0 2px 8px rgba(59, 35, 56, 0.05);
    }
    .bubble-ommi {
      border-top-left-radius: 5px;
      background: linear-gradient(135deg, #f0f9ff, #eef2ff);
      border: 1px solid rgba(186, 230, 253, 0.9);
      color: #25324a;
    }
    .bubble-supi {
      border-top-right-radius: 5px;
      background: linear-gradient(135deg, #fdf2f8, #ffe4e6);
      border: 1px solid rgba(251, 207, 232, 0.9);
      color: #4a2239;
    }
    .bubble-meta {
      font-size: 11px;
      font-weight: 700;
      margin-bottom: 4px;
    }
    .bubble-ommi .bubble-meta { color: #1d4ed8; }
    .bubble-supi .bubble-meta { color: #be185d; }
    .bubble-text {
      font-size: 14px;
      line-height: 1.55;
      word-break: break-word;
    }
    .bubble-time {
      margin-top: 5px;
      font-size: 10px;
      opacity: 0.78;
    }
    .bubble-ommi .bubble-time { color: #2563eb; }
    .bubble-supi .bubble-time { color: #db2777; }
    .card-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-radius: 16px;
      background: rgba(255, 255, 255, 0.8);
      padding: 10px 14px;
      font-size: 11px;
      font-weight: 600;
      color: #7b5772;
    }
    .page-note {
      text-align: center;
      margin-top: 18px;
      font-size: 12px;
      color: #7a5c73;
    }
  </style>
</head>
<body>
  <main class="chat-card">
    <header class="card-header">
      <div class="header-left">
        <div class="icon-box">💗</div>
        <div>
          <h1>OUR LITTLE CONVERSATION</h1>
          <p class="subtitle">SUPI-OMMI · ${messages.length} total messages</p>
        </div>
      </div>
      <span class="badge">Complete Chat Archive 💌</span>
    </header>
    <section class="messages">
      ${bodyBlocks.join('\n')}
    </section>
    <footer class="card-footer">
      <span>← Ommi on the left</span>
      <span>💗</span>
      <span>Supi on the right →</span>
    </footer>
  </main>
  <p class="page-note">Made with love, for SUPI &amp; OMMI. Forever our little world. 💗</p>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const fileDate = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `SUPI-OMMI-Our-Conversation-${fileDate}.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
