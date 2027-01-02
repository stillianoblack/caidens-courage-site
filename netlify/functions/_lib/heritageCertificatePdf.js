const fs = require('fs');
const path = require('path');

const TEMPLATE_PATH = path.join(__dirname, 'certificate-assets', 'Courage_Fund_Heritage_Certificate.pdf');
const NAVY = '0.062745 0.180392 0.282353';
const TIMES_WIDTHS = [250,333,408,500,500,833,778,180,333,333,500,564,250,333,250,278,500,500,500,500,500,500,500,500,500,500,278,278,564,564,564,444,921,722,667,667,722,611,556,722,722,333,389,722,611,889,722,722,556,722,667,556,611,722,722,944,722,722,611,333,278,333,469,500,333,444,500,444,500,444,333,500,500,278,278,500,278,778,500,500,500,500,333,389,278,500,500,722,500,500,444,480,200,480,541,500,500,500,333,500,444,1000,500,500,333,1000,556,333,889,500,611,500,500,333,333,444,444,350,500,1000,333,980,389,333,722,500,444,500,250,333,500,500,500,500,200,500,333,760,276,500,564,333,760,333,400,564,300,300,333,500,453,250,333,300,310,500,750,750,750,444,722,722,722,722,722,722,889,667,611,611,611,611,333,333,333,333,722,722,722,722,722,722,722,564,722,722,722,722,722,722,556,500,444,444,444,444,444,444,667,444,444,444,444,444,278,278,278,278,500,500,500,500,500,500,500,564,500,500,500,500,500,500,500,500];

const WIN_ANSI = {
  0x2018: 0x91,
  0x2019: 0x92,
  0x201c: 0x93,
  0x201d: 0x94,
  0x2013: 0x96,
  0x2014: 0x97,
  0x2022: 0x95,
};

function toWinAnsiBytes(value) {
  const bytes = [];
  for (const char of String(value || '')) {
    const code = char.codePointAt(0);
    if (code >= 32 && code <= 126) bytes.push(code);
    else if (code >= 160 && code <= 255) bytes.push(code);
    else if (WIN_ANSI[code]) bytes.push(WIN_ANSI[code]);
    else if (code === 9 || code === 10 || code === 13) bytes.push(32);
  }
  return bytes;
}

function measureWinAnsi(bytes, fontSize) {
  const units = bytes.reduce((sum, byte) => sum + (TIMES_WIDTHS[byte - 32] || 500), 0);
  return (units * fontSize) / 1000;
}

function pdfLiteral(bytes) {
  let out = '(';
  bytes.forEach((byte) => {
    if (byte === 0x28 || byte === 0x29 || byte === 0x5c) out += `\\${String.fromCharCode(byte)}`;
    else if (byte < 32 || byte > 126) out += `\\${byte.toString(8).padStart(3, '0')}`;
    else out += String.fromCharCode(byte);
  });
  return `${out})`;
}

function wrapBytes(bytes, fontSize, maxWidth) {
  const words = [];
  let current = [];
  bytes.forEach((byte) => {
    if (byte === 32 && current.length) {
      words.push(current);
      current = [];
    } else if (byte !== 32) {
      current.push(byte);
    }
  });
  if (current.length) words.push(current);
  const lines = [];
  let line = [];
  words.forEach((word) => {
    const next = line.length ? line.concat([32], word) : word.slice();
    if (line.length && measureWinAnsi(next, fontSize) > maxWidth) {
      lines.push(line);
      line = word.slice();
    } else {
      line = next;
    }
  });
  if (line.length) lines.push(line);
  return lines.length ? lines : [[]];
}

function fitField(text, width, height, startSize, minSize) {
  const bytes = toWinAnsiBytes(text);
  for (let size = startSize; size >= minSize; size -= 1) {
    if (measureWinAnsi(bytes, size) <= width - 8) {
      return { size, lines: [bytes] };
    }
  }
  const lines = wrapBytes(bytes, minSize, width - 8);
  if (lines.length <= 2 && lines.every((line) => measureWinAnsi(line, minSize) <= width - 8)) {
    return { size: minSize, lines };
  }
  return { size: minSize, lines: lines.slice(0, 2) };
}

function appearanceStream(width, height, fitted) {
  const lineHeight = fitted.size + 2;
  const blockHeight = fitted.lines.length * fitted.size + (fitted.lines.length - 1) * 2;
  let y = (height + blockHeight) / 2 - fitted.size;
  const commands = ['q', 'BT', `/Time ${fitted.size} Tf`, `${NAVY} rg`];
  fitted.lines.forEach((line) => {
    const textWidth = measureWinAnsi(line, fitted.size);
    const x = Math.max(2, (width - textWidth) / 2);
    commands.push(`1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm`);
    commands.push(`${pdfLiteral(line)} Tj`);
    y -= lineHeight;
  });
  commands.push('ET', 'Q');
  return commands.join('\n');
}

function readStartXref(pdf) {
  const text = pdf.toString('latin1');
  const marker = text.lastIndexOf('startxref');
  if (marker < 0) throw new Error('certificate_template_xref');
  const start = Number(text.slice(marker + 9).trim().split(/\s+/)[0]);
  if (!Number.isInteger(start)) throw new Error('certificate_template_xref');
  return start;
}

function parseXrefChain(pdf) {
  const offsets = new Map();
  let cursor = readStartXref(pdf);
  const seen = new Set();
  while (Number.isInteger(cursor) && cursor >= 0 && !seen.has(cursor)) {
    seen.add(cursor);
    const text = pdf.toString('latin1', cursor, Math.min(pdf.length, cursor + 200000));
    if (!text.startsWith('xref')) throw new Error('certificate_template_xref');
    const lines = text.split(/\r?\n/);
    let index = 1;
    while (index < lines.length && !lines[index].startsWith('trailer')) {
      const header = lines[index].trim().split(/\s+/);
      if (header.length !== 2) break;
      const first = Number(header[0]);
      const count = Number(header[1]);
      index += 1;
      for (let i = 0; i < count; i += 1) {
        const entry = String(lines[index + i] || '').trim();
        const objectNumber = first + i;
        if (entry.endsWith(' n') && !offsets.has(objectNumber)) {
          offsets.set(objectNumber, Number(entry.slice(0, 10)));
        }
      }
      index += count;
    }
    const trailerIndex = text.indexOf('trailer');
    const prevMatch = text.slice(trailerIndex).match(/\/Prev\s+(\d+)/);
    cursor = prevMatch ? Number(prevMatch[1]) : -1;
  }
  return offsets;
}

function readObject(pdf, offsets, objectNumber) {
  const offset = offsets.get(objectNumber);
  if (!Number.isInteger(offset)) throw new Error(`certificate_template_object_${objectNumber}`);
  const slice = pdf.toString('latin1', offset, Math.min(pdf.length, offset + 4000));
  const end = slice.indexOf('endobj');
  if (end < 0) throw new Error(`certificate_template_object_${objectNumber}`);
  return slice.slice(0, end + 6);
}

function replaceFieldValue(objectText, bytes) {
  if (!/\/V\s*\(/.test(objectText) && !/\/V\s*</.test(objectText)) {
    return objectText.replace(/\/T\s*\(/, `/V ${pdfLiteral(bytes)}\n/T (`);
  }
  return objectText.replace(/\/V\s*\((?:\\.|[^\\)])*\)/, `/V ${pdfLiteral(bytes)}`);
}

function streamObject(objectNumber, dictionary, stream) {
  const body = Buffer.from(stream, 'latin1');
  return Buffer.concat([
    Buffer.from(`${objectNumber} 0 obj\n<< ${dictionary} /Length ${body.length} >>\nstream\n`, 'latin1'),
    body,
    Buffer.from('\nendstream\nendobj\n', 'latin1'),
  ]);
}

function formatIssueDate(issuedAt) {
  const issued = issuedAt instanceof Date ? issuedAt : new Date(issuedAt || Date.now());
  return issued.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

function assertHeritageTemplate(template) {
  if (!Buffer.isBuffer(template) || template.subarray(0, 5).toString() !== '%PDF-') {
    throw new Error('certificate_template_invalid');
  }
  const text = template.toString('latin1');
  if (!text.includes('/AcroForm') || !text.includes('recipient') || !text.includes('issue')) {
    throw new Error('certificate_template_invalid');
  }
}

function populateHeritageCertificate({ recipientName, issuedAt }) {
  if (!fs.existsSync(TEMPLATE_PATH)) {
    throw new Error('certificate_template_unavailable');
  }
  const template = fs.readFileSync(TEMPLATE_PATH);
  assertHeritageTemplate(template);
  const offsets = parseXrefChain(template);
  const nameBytes = toWinAnsiBytes(recipientName);
  const dateLabel = formatIssueDate(issuedAt);
  const dateBytes = toWinAnsiBytes(dateLabel);
  const nameFit = fitField(recipientName, 340, 35, 23, 12);
  const dateFit = fitField(dateLabel, 130, 22, 13, 9);

  const field5 = replaceFieldValue(readObject(template, offsets, 5), nameBytes);
  const field8 = replaceFieldValue(readObject(template, offsets, 8), dateBytes);
  const appearance6 = streamObject(
    6,
    '/BBox [ 0 0 340 35 ] /FormType 1 /Matrix [ 1 0 0 1 0 0 ] /Resources << /Font << /Time 4 0 R >> >> /Subtype /Form /Type /XObject',
    appearanceStream(340, 35, nameFit),
  );
  const appearance9 = streamObject(
    9,
    '/BBox [ 0 0 130 22 ] /FormType 1 /Matrix [ 1 0 0 1 0 0 ] /Resources << /Font << /Time 10 0 R >> >> /Subtype /Form /Type /XObject',
    appearanceStream(130, 22, dateFit),
  );

  const updates = [
    { number: 5, body: Buffer.from(`${field5}\n`, 'latin1') },
    { number: 6, body: appearance6 },
    { number: 8, body: Buffer.from(`${field8}\n`, 'latin1') },
    { number: 9, body: appearance9 },
  ];

  const previousXref = readStartXref(template);
  const chunks = [template, Buffer.from('\n', 'latin1')];
  let cursor = template.length + 1;
  const written = [];
  updates.forEach((update) => {
    written.push({ number: update.number, offset: cursor });
    chunks.push(update.body);
    cursor += update.body.length;
  });

  const xrefStart = cursor;
  const xref = [
    'xref',
    ...written.flatMap((entry) => [
      `${entry.number} 1`,
      `${String(entry.offset).padStart(10, '0')} 00000 n `,
    ]),
    'trailer',
    `<< /Size 37 /Root 1 1 R /Prev ${previousXref} >>`,
    'startxref',
    String(xrefStart),
    '%%EOF',
    '',
  ].join('\n');
  chunks.push(Buffer.from(xref, 'latin1'));
  return {
    pdf: Buffer.concat(chunks),
    issueDate: dateLabel,
  };
}

module.exports = {
  TEMPLATE_PATH,
  populateHeritageCertificate,
  formatIssueDate,
  toWinAnsiBytes,
  assertHeritageTemplate,
};
