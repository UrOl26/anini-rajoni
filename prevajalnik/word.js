// Makes the Word file on this device. Loaded separately, because the library is large.
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';

const MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/** Paragraph text; line breaks inside a block become line breaks in Word. */
const runs = (text) =>
  text.split('\n').map((line, i) => new TextRun({ text: line, break: i ? 1 : undefined }));

export async function makeWordFile(blocks, language) {
  const doc = new Document({
    title: 'Prevod',
    creator: 'Prevajalnik',
    styles: {
      default: {
        document: {
          run: { font: 'Calibri', size: 22, language: { value: language.code } },
          paragraph: { spacing: { after: 160, line: 276 } },
        },
        heading1: {
          run: { font: 'Calibri', size: 30, bold: true, color: '00022D' },
          paragraph: { spacing: { before: 240, after: 120 } },
        },
      },
    },
    sections: [
      {
        // A4 with 2.5 cm margins
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            margin: { top: 1417, right: 1417, bottom: 1417, left: 1417 },
          },
        },
        children: blocks.map(
          ({ type, text }) =>
            new Paragraph({
              children: runs(text),
              heading: type === 'heading' ? HeadingLevel.HEADING_1 : undefined,
              bullet: type === 'bullet' ? { level: 0 } : undefined,
            }),
        ),
      },
    ],
  });
  const blob = await Packer.toBlob(doc);
  const now = new Date();
  const two = (n) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}`;
  return new File([blob], `prevod-${stamp}.docx`, { type: MIME });
}
