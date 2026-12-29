/** Caractères hors Latin-1 remplacés : le PDF de démo n’embarque aucune police. */
function latin1(text: string): string {
    return text
        .replace(/[’‘]/g, "'")
        .replace(/[–—]/g, '-')
        .replace(/[×]/g, 'x')
        .replace(/[·•]/g, '-')
        .replace(/[^\x20-\xff]/g, '?')
        .replace(/[\\()]/g, (char) => `\\${char}`);
}

/** PDF minimal (Helvetica, texte seul) : téléchargements et pièces d’exemple de la démo. */
export function buildPdf(lines: string[]): Blob {
    const perPage = 46;
    const pages: string[][] = [];
    for (let i = 0; i < lines.length; i += perPage) pages.push(lines.slice(i, i + perPage));
    const objects: string[] = [];
    const pageIds: number[] = [];
    objects.push('<< /Type /Catalog /Pages 2 0 R >>');
    objects.push('');
    objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    for (const page of pages) {
        const stream = `BT /F1 10 Tf 14 TL 50 800 Td ${page.map((text) => `(${latin1(text)}) Tj T*`).join(' ')} ET`;
        objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
        pageIds.push(objects.length + 1);
        objects.push(
            `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${objects.length} 0 R >>`
        );
    }
    objects[1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;
    let out = '%PDF-1.4\n';
    const offsets: number[] = [];
    objects.forEach((body, index) => {
        offsets.push(out.length);
        out += `${index + 1} 0 obj\n${body}\nendobj\n`;
    });
    const xref = out.length;
    out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
    out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
    const bytes = new Uint8Array(out.length);
    for (let i = 0; i < out.length; i += 1) bytes[i] = out.charCodeAt(i) & 0xff;
    return new Blob([bytes], { type: 'application/pdf' });
}
