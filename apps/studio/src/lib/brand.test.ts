import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { brandOfFile, themeColours } from './brand';

const theme = (accents: string[], dk2 = '1F2A44') => `<?xml version="1.0"?><a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="T"><a:themeElements>
<a:clrScheme name="Brand"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>
<a:dk2><a:srgbClr val="${dk2}"/></a:dk2><a:lt2><a:srgbClr val="EEECE1"/></a:lt2>
${accents.map((c, i) => `<a:accent${i + 1}><a:srgbClr val="${c}"/></a:accent${i + 1}>`).join('')}
<a:hlink><a:srgbClr val="0563C1"/></a:hlink></a:clrScheme></a:themeElements></a:theme>`;

describe('the organisation\'s brand from their own Office files', () => {
  it('reads an organisation\'s theme colours, leaving out greys and near-white', () => {
    expect(themeColours(theme(['00539F', 'EE1C2E', 'F2F2F2', '7F7F7F', '00A3E0', 'FFD100']))).toEqual(['00539F', 'EE1C2E', '00A3E0', 'FFD100', '1F2A44']);
  });

  it('passes over Office\'s default themes and Microsoft\'s own brand', () => {
    expect(themeColours(theme(['4472C4', 'ED7D31', 'A5A5A5', 'FFC000', '5B9BD5', '70AD47'], '44546A'))).toBeNull();
    expect(themeColours(theme(['156082', 'E97132', '196B24', '0F9ED5', 'A02B93', '4EA72E'], '0E2841'))).toBeNull();
    expect(themeColours(theme(['0078D4', '50E6FF', '243A5E', 'FFB900', '107C10', 'D83B01']))).toBeNull();
  });

  it('finds the theme inside a deck, a document or a workbook', async () => {
    for (const part of ['ppt/theme/theme1.xml', 'word/theme/theme1.xml', 'xl/theme/theme1.xml']) {
      const zip = new JSZip();
      zip.file('[Content_Types].xml', '<Types/>');
      zip.file(part, theme(['6D2077', '00A0AF', 'E35205']));
      expect(await brandOfFile(await zip.generateAsync({ type: 'nodebuffer' })), part).toEqual(['6D2077', '00A0AF', 'E35205', '1F2A44']);
    }
    expect(await brandOfFile(Buffer.from('not a zip'))).toBeNull();
  });
});
