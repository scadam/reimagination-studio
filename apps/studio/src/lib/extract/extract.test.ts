import { existsSync } from 'node:fs';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { extract, LIMITS } from './index';
import { ensureSumPrecise, pdfAssets, sumPrecise } from './pdfjs';

/** A PDF from its objects, numbered from 1 (the first is the catalogue), with the cross-reference table worked out. */
function pdfOf(objects: string[]): Buffer {
  let body = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((o, i) => { offsets.push(Buffer.byteLength(body, 'latin1')); body += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = Buffer.byteLength(body, 'latin1');
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}`;
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body, 'latin1');
}

const ucs2 = (text: string) => Buffer.from(text, 'utf16le').swap16().toString('hex').toUpperCase();

/** Korean set in a font that is not embedded and has a predefined encoding, as Korean office software writes it. */
function koreanPdf(korean: string): Buffer {
  const content = `BT /F2 12 Tf 72 780 Td (Supplier quotation review for the Ulsan plant, with response times.) Tj ET\n`
    + `BT /F1 14 Tf 72 750 Td <${ucs2(korean)}> Tj ET`;
  return pdfOf([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 7 0 R >> >> /Contents 8 0 R >>',
    '<< /Type /Font /Subtype /Type0 /BaseFont /HYSMyeongJo-Medium-UniKS-UCS2-H /Encoding /UniKS-UCS2-H /DescendantFonts [5 0 R] >>',
    '<< /Type /Font /Subtype /CIDFontType0 /BaseFont /HYSMyeongJo-Medium /CIDSystemInfo << /Registry (Adobe) /Ordering (Korea1) /Supplement 1 >> /FontDescriptor 6 0 R /DW 1000 >>',
    '<< /Type /FontDescriptor /FontName /HYSMyeongJo-Medium /Flags 6 /FontBBox [0 -148 1001 880] /ItalicAngle 0 /Ascent 880 /Descent -148 /CapHeight 880 /StemV 91 >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
  ]);
}

/**
 * A report that opens without a password but restricts editing, encrypted with AES-256 (revision 6) by pypdf: pdf.js works out
 * its key with Math.sumPrecise.
 */
const RESTRICTED = [
  'JVBERi0xLjMKJeLjz9MKMSAwIG9iago8PAovUHJvZHVjZXIgPGU2NDhjM2ZlODI4YWEwMGZjNjc0YjYzMWY2YjFlZmYxYTllZDlkZGNhOWEwM2QwYmEzNzRh',
  'NmU0YzM2YjBhNTE+Cj4+CmVuZG9iagoyIDAgb2JqCjw8Ci9UeXBlIC9QYWdlcwovQ291bnQgMQovS2lkcyBbIDQgMCBSIF0KPj4KZW5kb2JqCjMgMCBvYmoK',
  'PDwKL1R5cGUgL0NhdGFsb2cKL1BhZ2VzIDIgMCBSCi9PdXRsaW5lcyA4IDAgUgo+PgplbmRvYmoKNCAwIG9iago8PAovQ29udGVudHMgNSAwIFIKL01lZGlh',
  'Qm94IFsgMCAwIDU5NS4yNzU2IDg0MS44ODk4IF0KL1Jlc291cmNlcyA8PAovRm9udCA2IDAgUgovUHJvY1NldCBbIC9QREYgL1RleHQgL0ltYWdlQiAvSW1h',
  'Z2VDIC9JbWFnZUkgXQo+PgovUm90YXRlIDAKL1RyYW5zIDw8Cj4+Ci9UeXBlIC9QYWdlCi9QYXJlbnQgMiAwIFIKPj4KZW5kb2JqCjUgMCBvYmoKPDwKL0Zp',
  'bHRlciBbIC9BU0NJSTg1RGVjb2RlIC9GbGF0ZURlY29kZSBdCi9MZW5ndGggMjU2Cj4+CnN0cmVhbQokfQZsIJjKniSAGDIMLwh2U0k/Z55KlF/JSyE9xrpK',
  'IUFbghny1Vsqr3T1BEcrbsnQArPduYTx2EjSqNU7oCKD2UsfONC/adqvfrJC3y3uyk5PbyKFgRSKU9meDyu4mPBW9folp1LXSf/XNrZXlcPJJq2YDuvq3EP3',
  'HOZFlr/fhWnySBcdPvKJE+emquTE73ycbFocNS3faLmEe5v1V4RMMXD5r3SmJfRmPiccEZ4S9D72LNu/JBP8KSZ/8mZiFnf7dF/4WhqtTQiReV9WIlBZQlbQ',
  'nKcb9P7kv9SGCP3cv9fY0djRldIlPMpdDo2dtK4+sqgSihkcKQef+9sW+ZTfCmVuZHN0cmVhbQplbmRvYmoKNiAwIG9iago8PAovRjEgNyAwIFIKPj4KZW5k',
  'b2JqCjcgMCBvYmoKPDwKL0Jhc2VGb250IC9IZWx2ZXRpY2EKL0VuY29kaW5nIC9XaW5BbnNpRW5jb2RpbmcKL05hbWUgL0YxCi9TdWJ0eXBlIC9UeXBlMQov',
  'VHlwZSAvRm9udAo+PgplbmRvYmoKOCAwIG9iago8PAo+PgplbmRvYmoKOSAwIG9iago8PAovViA1Ci9SIDYKL0xlbmd0aCAyNTYKL1AgNDI5NDk2MzM5Mgov',
  'RmlsdGVyIC9TdGFuZGFyZAovTyA8YWEyN2MxZTI0ODY1ZmQ5MTNmMzQyMmZhNDczZTIyMzk0OTgyMWE2Nzk4NjhlY2M3NmZjMTU4YTI4M2MwNmFmYzkzMmRl',
  'NWJmZmUyOWIxYzBhM2NjZDY1OWYwMzliYmUxPgovVSA8ODc1N2RhOWFhNjQ1NjNlZDhkZTYyYTU2ODFjMTg2OGY0MDMwMjgwNTJiYmQyODdlYWMxNGFmZjk1',
  'NzhhYjkxN2M4Y2ZmNTI4ZTk1ZTRkMWUwOTJjYWUzYTRhYWNhYmYxPgovQ0YgPDwKL1N0ZENGIDw8Ci9BdXRoRXZlbnQgL0RvY09wZW4KL0NGTSAvQUVTVjMK',
  'L0xlbmd0aCAzMgo+Pgo+PgovU3RtRiAvU3RkQ0YKL1N0ckYgL1N0ZENGCi9PRSA8YWMyOGY2YWMzOGY3ZWMyMDJhM2Q4Nzk1MmYxNTE3ODE0ZWM5ODFlMjVl',
  'NjIyNTRkNGFiOTE0MGMzZTZhMzU0MD4KL1VFIDwyYTQyNmI1YWNmNWUxYzRhNmY1YTRjNWE0ZWYwNWM2NzA4MTUzZDgxOTE1MmRhNDI3NDU0NzQwYmNlY2Q3',
  'NzFiPgovUGVybXMgPDI3OThhZTQ1MzU0ZGUxYTA0YzhjOWQyZmY3OGQ4MTg2Pgo+PgplbmRvYmoKeHJlZgowIDEwCjAwMDAwMDAwMDAgNjU1MzUgZiAKMDAw',
  'MDAwMDAxNSAwMDAwMCBuIAowMDAwMDAwMTEzIDAwMDAwIG4gCjAwMDAwMDAxNzIgMDAwMDAgbiAKMDAwMDAwMDIzNyAwMDAwMCBuIAowMDAwMDAwNDM2IDAw',
  'MDAwIG4gCjAwMDAwMDA3ODMgMDAwMDAgbiAKMDAwMDAwMDgxNCAwMDAwMCBuIAowMDAwMDAwOTIxIDAwMDAwIG4gCjAwMDAwMDA5NDIgMDAwMDAgbiAKdHJh',
  'aWxlcgo8PAovU2l6ZSAxMAovUm9vdCAzIDAgUgovSW5mbyAxIDAgUgovSUQgWyA8NjIzNTY1Mzc2MzMyMzY2NDM1Mzg2NjYyNjU2MTY2NjEzNDM0Mzc2NTM2',
  'MzUzMTY1NjM2MjM2MzYzNTYxMzk2Mj4gPDYyMzU2NTM3NjMzMjM2NjQzNTM4NjY2MjY1NjE2NjYxMzQzNDM3NjUzNjM1MzE2NTYzNjIzNjM2MzU2MTM5NjI+',
  'IF0KL0VuY3J5cHQgOSAwIFIKPj4Kc3RhcnR4cmVmCjE0OTcKJSVFT0YK',
].join('');

describe('Math.sumPrecise for pdf.js', () => {
  it('adds without the rounding error of a running sum', () => {
    expect(sumPrecise([0.1, 0.2, 0.3])).toBe(0.6);
    expect(sumPrecise([1e20, 0.1, -1e20])).toBe(0.1);
    expect(sumPrecise([3, 4, 5])).toBe(12);
    expect(sumPrecise(new Uint8Array([200, 100, 50]))).toBe(350);
  });

  it('follows the standard for no numbers, -0, NaN and the infinities', () => {
    expect(Object.is(sumPrecise([]), -0)).toBe(true);
    expect(Object.is(sumPrecise([-0, -0]), -0)).toBe(true);
    expect(Object.is(sumPrecise([-0, 0]), 0)).toBe(true);
    expect(sumPrecise([1, Number.NaN])).toBeNaN();
    expect(sumPrecise([Infinity, -Infinity])).toBeNaN();
    expect(sumPrecise([Infinity, 1])).toBe(Infinity);
    expect(sumPrecise([-Infinity, 1])).toBe(-Infinity);
  });

  it('refuses anything but numbers', () => {
    expect(() => sumPrecise([1, '2'] as unknown as number[])).toThrow(TypeError);
    expect(() => sumPrecise(5 as unknown as number[])).toThrow(TypeError);
  });

  it('is installed where Math has none, and a native one is left alone', () => {
    const math = Math as { sumPrecise?: unknown };
    const native = Object.getOwnPropertyDescriptor(Math, 'sumPrecise');
    try {
      delete math.sumPrecise;
      ensureSumPrecise();
      expect(math.sumPrecise).toBe(sumPrecise);
      const own = () => 42;
      Object.defineProperty(Math, 'sumPrecise', { value: own, writable: true, configurable: true });
      ensureSumPrecise();
      expect(math.sumPrecise).toBe(own);
    } finally {
      delete math.sumPrecise;
      if (native) Object.defineProperty(Math, 'sumPrecise', native);
    }
  });
});

describe('opening an archive', () => {
  it('counts what its parts really expand to, whatever sizes it declares', async () => {
    const zip = new JSZip();
    zip.file('word/document.xml', '<w:p>x</w:p>'.repeat(250_000));
    const bytes = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
    // The local header (PK 3 4) and the central directory (PK 1 2) both claim ten bytes.
    bytes.writeUInt32LE(10, bytes.indexOf(Buffer.from([0x50, 0x4b, 3, 4])) + 22);
    bytes.writeUInt32LE(10, bytes.indexOf(Buffer.from([0x50, 0x4b, 1, 2])) + 24);
    const most = LIMITS.archiveBytes;
    LIMITS.archiveBytes = 1_000_000;
    try {
      expect(await extract('report.docx', bytes)).toMatchObject({ status: 'unreadable', text: '', message: expect.stringContaining('expands beyond the size limit') });
    } finally { LIMITS.archiveBytes = most; }
  });
});

describe('reading a PDF', () => {
  it('points pdf.js at the character maps and standard fonts of pdfjs-dist, as folder paths', () => {
    const assets = pdfAssets();
    expect(assets.cMapUrl).toMatch(/cmaps\/$/);
    expect(assets.cMapUrl).not.toMatch(/^file:/);
    expect(existsSync(`${assets.cMapUrl}UniKS-UCS2-H.bcmap`)).toBe(true);
    expect(existsSync(`${assets.standardFontDataUrl}LiberationSans-Regular.ttf`)).toBe(true);
  });

  it('keeps Korean text set in a font with a predefined character map', async () => {
    const result = await extract('quotation-review.pdf', koreanPdf('견적 요청 응답 시간은 평균 12일입니다'));
    expect(result.status).toBe('read');
    expect(result.text).toContain('Supplier quotation review');
    expect(result.text.replace(/\s+/g, '')).toContain('견적요청응답시간은평균12일입니다');
  });

  it('opens a report encrypted with AES-256 that only restricts editing', async () => {
    const result = await extract('restricted.pdf', Buffer.from(RESTRICTED, 'base64'));
    expect(result.status).toBe('read');
    expect(result.text).toContain('the median RFQ waits 12 days for engineering sign-off');
  });
});