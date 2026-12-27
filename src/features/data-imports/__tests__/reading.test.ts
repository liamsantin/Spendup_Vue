import { describe, expect, it } from 'vitest';
import { readDataFile } from '@/features/data-imports/reading/read-file';
import { DATA_TABLE_EXTRA_ROWS, DATA_TABLE_MAX_ROWS } from '@/features/data-imports/reading/table';
import { deflatedZip, excelWorkbook, fileOf } from '@/features/data-imports/__tests__/workbook-fixture';
import { buildZip } from '@/utils/helpers/zip-helpers';

const text = (value: string) => new TextEncoder().encode(value);

describe('lecture d’un fichier de données sur l’appareil', () => {
    it('lit un classeur Excel : texte partagé, nombres arrondis comme Excel, dates, feuilles masquées laissées de côté', async () => {
        const file = await readDataFile(fileOf('donnees.xlsx', excelWorkbook()));

        expect(file.tables.map((table) => [table.id, table.name, table.kind])).toEqual([
            [0, 'Comptes', 'excel'],
            [1, 'Tiers', 'excel']
        ]);
        expect(file.tables[0].rows).toEqual([
            { rowNumber: 1, cells: ['Nom', 'Solde', null, 'Ouvert le'] },
            { rowNumber: 3, cells: ['Compte privé', '49.9', null, '2026-01-01'] },
            { rowNumber: 4, cells: ['Épargne', '2', 'true', '2026-01-01'] },
            { rowNumber: 5, cells: ['Texte', null] }
        ]);
    });

    it('compte les dates depuis 1904 quand le classeur le demande', async () => {
        const workbook = excelWorkbook({
            'xl/workbook.xml': `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><workbookPr date1904="1"/><sheets><sheet name="Comptes" sheetId="1" r:id="rId1"/></sheets></workbook>`
        });
        const file = await readDataFile(fileOf('mac.xlsx', workbook));
        expect(file.tables[0].rows[1].cells[3]).toBe('2030-01-02');
    });

    it('lit un CSV et un ZIP de CSV, une feuille par fichier', async () => {
        const csv = await readDataFile(fileOf('Mes tiers.csv', '﻿Nom;IBAN\r\nMigros;\r\n'));
        expect(csv.tables).toHaveLength(1);
        expect(csv.tables[0]).toMatchObject({ name: 'Mes tiers', kind: 'csv', encoding: 'utf-8', separator: ';' });
        expect(csv.tables[0].rows[1].cells).toEqual(['Migros', null]);

        const zip = await readDataFile(
            fileOf(
                'export.zip',
                deflatedZip({
                    'export/Tags.csv': 'Nom\nVacances\n',
                    'export/vide.csv': '\n\n',
                    '__MACOSX/export/._Tags.csv': 'x',
                    'export/lisez-moi.pdf': '%PDF',
                    'export/classeur.xlsx': excelWorkbook()
                })
            )
        );
        expect(zip.tables.map((table) => table.name)).toEqual(['Tags', 'Comptes', 'Tiers']);
    });

    it('lit un pourcentage comme Excel l’affiche', async () => {
        const cell = (value: string, style: number) => `<c s="${style}"><v>${value}</v></c>`;
        const file = await readDataFile(
            fileOf(
                'taux.xlsx',
                excelWorkbook({
                    'xl/styles.xml':
                        '<styleSheet><numFmts count="1"><numFmt numFmtId="170" formatCode="0.000%"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="10"/><xf numFmtId="170"/></cellXfs></styleSheet>',
                    'xl/worksheets/sheet1.xml': `<worksheet><sheetData><row>${cell('0.02', 0)}${cell('0.02', 1)}${cell('0.01125', 2)}${cell('0.07', 1)}</row></sheetData></worksheet>`
                })
            )
        );
        expect(file.tables[0].rows[0].cells).toEqual(['0.02', '2%', '1.125%', '7%']);
    });

    it('garde une longue note entière', async () => {
        const note = 'a'.repeat(4000);
        const file = await readDataFile(fileOf('tiers.csv', `Nom;Notes\nMigros;${note}\n`));
        expect(file.tables[0].rows[1].cells[1]).toBe(note);
    });

    it.each([
        ['un fichier vide', 'vide.csv', '', 'empty'],
        ['un fichier sans contenu', 'blanc.csv', '\n;;\n', 'nothingToRead'],
        ['un format inconnu', 'photo.png', 'x', 'unsupported'],
        ['un classeur à macros', 'macro.xlsm', 'x', 'macros'],
        ['l’ancien format Excel', 'ancien.xls', new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 1]), 'oldExcel'],
        ['un classeur protégé', 'secret.xlsx', new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 1]), 'protected'],
        ['un ZIP protégé', 'secret.zip', deflatedZip({ 'a.csv': 'Nom\nx' }, { encrypted: true }), 'protected'],
        ['un classeur tronqué', 'coupe.xlsx', excelWorkbook().slice(0, 400), 'damaged'],
        ['un fichier plus gros qu’annoncé', 'bombe.zip', deflatedZip({ 'a.csv': 'Nom\n'.repeat(1000) }, { lieSize: 10 }), 'damaged'],
        [
            'une archive trop grande une fois ouverte',
            'enorme.zip',
            deflatedZip({ 'a.csv': 'x' }, { lieSize: 60 * 1024 * 1024 }),
            'tooLarge'
        ],
        ['un fichier binaire renommé', 'binaire.csv', new Uint8Array([65, 0, 66]), 'notText'],
        ['un XML avec une DTD', 'dtd.xlsx', excelWorkbook({ 'xl/sharedStrings.xml': '<!DOCTYPE a [<!ENTITY b "c">]><sst/>' }), 'damaged']
    ])('refuse %s', async (_label, name, content, code) => {
        await expect(readDataFile(fileOf(name, content))).rejects.toMatchObject({ name: 'DataFileError', code });
    });

    it('refuse une feuille trop longue, pas une feuille aux lignes vides', async () => {
        const rows = (count: number, cell: string) => Array.from({ length: count }, (_, i) => `<row r="${i + 1}">${cell}</row>`).join('');
        const sheet = (content: string) =>
            excelWorkbook({ 'xl/worksheets/sheet3.xml': `<worksheet xmlns="x"><sheetData>${content}</sheetData></worksheet>` });
        const limit = DATA_TABLE_MAX_ROWS + DATA_TABLE_EXTRA_ROWS;

        const empty = await readDataFile(fileOf('vide.xlsx', sheet(rows(limit + 50, '<c/>') + '<row><c><v>7</v></c></row>')));
        expect(empty.tables[1].rows.at(-1)?.cells).toEqual(['7']);
        await expect(readDataFile(fileOf('long.xlsx', sheet(rows(limit + 1, '<c><v>1</v></c>'))))).rejects.toMatchObject({
            code: 'tooManyRows',
            params: { max: DATA_TABLE_MAX_ROWS }
        });
        await expect(readDataFile(fileOf('long.csv', 'x\n'.repeat(limit + 1)))).rejects.toMatchObject({ code: 'tooManyRows' });
    });

    it('relit ce que l’application écrit elle-même (ZIP sans compression)', async () => {
        const file = await readDataFile(fileOf('app.zip', buildZip([{ name: 'Tags.csv', data: text('Nom\nÉté\n') }])));
        expect(file.tables[0].rows[1].cells).toEqual(['Été']);
    });
});
