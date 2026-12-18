import { jsPDF } from 'jspdf';
import type { Petition } from '@/types';
import {
  drawRichLine,
  tokenizeWithEmojis,
  wrapRichText,
} from './pdf-rich-text';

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
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, pageWidth, pageHeight, 'F');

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

  const signatureBlockHeight = 52;
  if (cursorY + signatureBlockHeight > pageHeight - 20) {
    doc.addPage();
    currentPage += 1;
    drawPageFrame(currentPage);
    cursorY = 34;
  } else {
    cursorY = Math.max(cursorY + 12, pageHeight - 72);
  }

  doc.setDrawColor(225, 175, 200);
  doc.setLineWidth(0.35);
  doc.line(marginX, cursorY, pageWidth - marginX, cursorY);

  cursorY += 10;
  const boxWidth = (contentWidth - 12) / 2;
  const leftBoxX = marginX;
  const rightBoxX = marginX + boxWidth + 12;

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

  cursorY += 34;
  doc.setFont('times', 'italic');
  doc.setFontSize(11.5);
  doc.setTextColor(175, 58, 114);
  const closingTokens = tokenizeWithEmojis(
    'Agreed with love, sealed with memories. 💗'
  );
  drawRichLine(doc, closingTokens, pageWidth / 2, cursorY, 4.2, 'center');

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
