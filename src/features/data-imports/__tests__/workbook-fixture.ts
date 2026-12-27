import { deflateRawSync } from 'node:zlib';
import { crc32 } from '@/utils/helpers/zip-helpers';

/** Archive compressée comme celles d'Excel et de Windows (`deflate`) ; `buildZip` n'écrit que des fichiers non compressés. */
export function deflatedZip(
    files: Record<string, string | Uint8Array>,
    options: { encrypted?: boolean; lieSize?: number } = {}
): Uint8Array {
    const encoder = new TextEncoder();
    const locals: Uint8Array[] = [];
    const centrals: Uint8Array[] = [];
    let offset = 0;
    for (const [path, content] of Object.entries(files)) {
        const name = encoder.encode(path);
        const data = typeof content === 'string' ? encoder.encode(content) : content;
        const packed = new Uint8Array(deflateRawSync(data));
        const size = options.lieSize ?? data.length;
        const flags = options.encrypted ? 0x0801 : 0x0800;

        const local = new Uint8Array(30 + name.length);
        const lv = new DataView(local.buffer);
        lv.setUint32(0, 0x04034b50, true);
        lv.setUint16(6, flags, true);
        lv.setUint16(8, 8, true);
        lv.setUint32(14, crc32(data), true);
        lv.setUint32(18, packed.length, true);
        lv.setUint32(22, size, true);
        lv.setUint16(26, name.length, true);
        local.set(name, 30);

        const central = new Uint8Array(46 + name.length);
        const cv = new DataView(central.buffer);
        cv.setUint32(0, 0x02014b50, true);
        cv.setUint16(8, flags, true);
        cv.setUint16(10, 8, true);
        cv.setUint32(16, crc32(data), true);
        cv.setUint32(20, packed.length, true);
        cv.setUint32(24, size, true);
        cv.setUint16(28, name.length, true);
        cv.setUint32(42, offset, true);
        central.set(name, 46);

        locals.push(local, packed);
        centrals.push(central);
        offset += local.length + packed.length;
    }
    const centralSize = centrals.reduce((sum, part) => sum + part.length, 0);
    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, centrals.length, true);
    ev.setUint16(10, centrals.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    const parts = [...locals, ...centrals, end];
    const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
    let at = 0;
    for (const part of parts) {
        out.set(part, at);
        at += part.length;
    }
    return out;
}

const MAIN = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

/** Classeur tel qu'Excel l'enregistre : texte partagé, dates en nombres, feuille masquée, cellules vides sautées. */
export function excelWorkbook(overrides: Record<string, string> = {}): Uint8Array {
    return deflatedZip({
        '[Content_Types].xml': '<?xml version="1.0"?><Types/>',
        'xl/workbook.xml': `<?xml version="1.0"?><workbook ${MAIN} xmlns:r="${REL}"><workbookPr/><sheets>
            <sheet name="Comptes" sheetId="1" r:id="rId1"/>
            <sheet name="Listes" sheetId="2" state="hidden" r:id="rId2"/>
            <sheet name="Tiers" sheetId="3" r:id="rId3"/></sheets></workbook>`,
        'xl/_rels/workbook.xml.rels': `<?xml version="1.0"?><Relationships>
            <Relationship Id="rId1" Target="worksheets/sheet1.xml"/>
            <Relationship Id="rId2" Target="worksheets/sheet2.xml"/>
            <Relationship Id="rId3" Target="/xl/worksheets/sheet3.xml"/></Relationships>`,
        'xl/sharedStrings.xml': `<?xml version="1.0"?><sst ${MAIN}>
            <si><t>Nom</t></si><si><t>Solde</t></si><si><t>Ouvert le</t></si>
            <si><r><t xml:space="preserve">Compte </t></r><r><t>privé</t></r><rPh sb="0" eb="1"><t>x</t></rPh></si></sst>`,
        'xl/styles.xml': `<?xml version="1.0"?><styleSheet ${MAIN}>
            <numFmts count="2"><numFmt numFmtId="164" formatCode="dd/mm/yyyy;@"/><numFmt numFmtId="165" formatCode="[Red]#,##0.00&quot;day&quot;"/></numFmts>
            <cellXfs count="4"><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="164"/><xf numFmtId="165"/></cellXfs></styleSheet>`,
        'xl/worksheets/sheet1.xml': `<?xml version="1.0"?><worksheet ${MAIN}><sheetData>
            <row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="D1" t="s"><v>2</v></c></row>
            <row r="3"><c r="A3" t="s"><v>3</v></c><c r="B3" s="3"><v>49.899999999999999</v></c><c r="D3" s="1"><v>46023</v></c></row>
            <row r="4"><c r="A4" t="inlineStr"><is><t>Épargne</t></is></c><c r="B4"><f>1+1</f><v>2</v></c><c r="C4" t="b"><v>1</v></c><c r="D4" s="2"><v>46023.75</v></c></row>
            <row r="5"><c r="A5" t="str"><v>Texte</v></c><c r="B5" t="e"><v>#REF!</v></c></row></sheetData></worksheet>`,
        'xl/worksheets/sheet2.xml': `<worksheet ${MAIN}><sheetData><row r="1"><c r="A1"><v>1</v></c></row></sheetData></worksheet>`,
        'xl/worksheets/sheet3.xml': `<worksheet ${MAIN}><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Migros</t></is></c></row></sheetData></worksheet>`,
        ...overrides
    });
}

export function fileOf(name: string, content: string | Uint8Array): { name: string; size: number; arrayBuffer(): Promise<ArrayBuffer> } {
    const bytes = typeof content === 'string' ? new TextEncoder().encode(content) : content;
    return {
        name,
        size: bytes.length,
        arrayBuffer: () => Promise.resolve(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
    };
}
