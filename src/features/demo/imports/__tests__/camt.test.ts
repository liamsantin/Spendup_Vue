import { beforeEach, describe, expect, it } from 'vitest';
import { demoDb, resetDemoDb } from '@/features/demo/db';
import { camtAccount, readCamt } from '@/features/demo/imports/camt';

/** Lecture locale d'un relevé camt (lot 1, chantier 1.2) : mêmes règles que `CamtStatementReader` de l'API. */

const OWN_IBAN = 'CH9300762011623852957';
const EURO_IBAN = 'CH5604835012345678009';
const OTHER_IBAN = 'CH5800791123000889012';

const amount = (value: number, currency = 'CHF') =>
    `<Amt Ccy="${currency}">${Math.abs(value).toFixed(2)}</Amt><CdtDbtInd>${value < 0 ? 'DBIT' : 'CRDT'}</CdtDbtInd>`;

function entry(value: number, content = '', options: { date?: string; status?: string; reference?: string | null } = {}): string {
    const { date = '2026-11-09', status = '<Sts><Cd>BOOK</Cd></Sts>', reference = 'REF1' } = options;
    return (
        `<Ntry>${amount(value)}${status}<BookgDt><Dt>${date}</Dt></BookgDt><ValDt><Dt>${date}</Dt></ValDt>` +
        `${reference ? `<AcctSvcrRef>${reference}</AcctSvcrRef>` : ''}${content}</Ntry>`
    );
}

const details = (...items: string[]) => `<NtryDtls>${items.map((item) => `<TxDtls>${item}</TxDtls>`).join('')}</NtryDtls>`;
const balance = (code: string, value: number, date: string) =>
    `<Bal><Tp><CdOrPrtry><Cd>${code}</Cd></CdOrPrtry></Tp>${amount(value)}<Dt><Dt>${date}</Dt></Dt></Bal>`;
const statement = (content: string, iban: string | null = OWN_IBAN) =>
    `<Stmt><Acct><Id>${iban ? `<IBAN>${iban}</IBAN>` : '<Othr><Id>1</Id></Othr>'}</Id><Ccy>CHF</Ccy></Acct>${content}</Stmt>`;
const camt = (...statements: string[]) =>
    `<?xml version="1.0" encoding="UTF-8"?><Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.08"><BkToCstmrStmt>${statements.join('')}</BkToCstmrStmt></Document>`;

const encode = (text: string) => new TextEncoder().encode(text);

function account(publicId = 'ACCCOUR') {
    const found = demoDb().accounts.find((item) => item.publicId === publicId);
    if (!found) throw new Error(`compte ${publicId} absent`);
    return found;
}

function read(text: string, target = account()) {
    return readCamt(demoDb(), target, encode(text), 2000);
}

describe('lecture d’un relevé camt', () => {
    beforeEach(() => resetDemoDb());

    it('reprend date, montant signé, autre partie et référence de paiement d’une QR-facture', () => {
        const party = details(
            '<RltdPties><Cdtr><Pty><Nm>Swisscom</Nm></Pty></Cdtr><CdtrAcct><Id><IBAN>CH44 3199 9123 0008 8901 2</IBAN></Id></CdtrAcct></RltdPties>' +
                '<RmtInf><Ustrd>Facture 12</Ustrd><Strd><CdtrRefInf><Ref>210000000003139471430009017</Ref></CdtrRefInf></Strd></RmtInf>'
        );
        const { lines, warnings } = read(camt(statement(entry(-59.9, party))));

        expect(lines).toHaveLength(1);
        expect(lines[0]).toMatchObject({
            rowNumber: 1,
            operationDate: '2026-11-09',
            amount: -59.9,
            currency: 'CHF',
            label: 'Swisscom, Facture 12',
            tierName: 'Swisscom',
            counterpartyIban: 'CH4431999123000889012',
            paymentReference: '210000000003139471430009017',
            bankReference: 'REF1|20261109|-59.90'
        });
        expect(warnings).toEqual([]);
    });

    it('lit la version 04 : statut en texte, nom sans « Pty », date avec heure', () => {
        const text = camt(
            statement(
                `<Ntry>${amount(45)}<Sts>BOOK</Sts><BookgDt><DtTm>2026-11-09T23:30:00+01:00</DtTm></BookgDt>` +
                    `${details('<RltdPties><Dbtr><Nm>Camille</Nm></Dbtr></RltdPties>')}</Ntry>`
            )
        );

        expect(read(text).lines[0]).toMatchObject({ operationDate: '2026-11-09', amount: 45, label: 'Camille', bankReference: null });
    });

    it('détaille un ordre groupé seulement si ses parts redonnent le total', () => {
        const grouped = (second: number) =>
            read(
                camt(
                    statement(
                        entry(
                            -120,
                            details(
                                `${amount(-85)}<RltdPties><Cdtr><Pty><Nm>Médecin</Nm></Pty></Cdtr></RltdPties>`,
                                `${amount(second)}<Refs><AcctSvcrRef>PART2</AcctSvcrRef></Refs>`
                            )
                        )
                    )
                )
            ).lines;

        expect(grouped(-35).map((line) => [line.amount, line.bankReference])).toEqual([
            [-85, 'REF1|20261109|-120.00#1'],
            [-35, 'REF1|20261109|-120.00#PART2']
        ]);
        expect(grouped(-30).map((line) => line.amount)).toEqual([-120]);
    });

    it('garde les parties d’origine d’une extourne', () => {
        const party = details('<RltdPties><Dbtr><Pty><Nm>Sacha</Nm></Pty></Dbtr><Cdtr><Pty><Nm>Boutique</Nm></Pty></Cdtr></RltdPties>');
        expect(read(camt(statement(entry(80, `<RvslInd>true</RvslInd>${party}`)))).lines[0].tierName).toBe('Boutique');
    });

    it('donne les soldes du premier et du dernier relevé, et signale ce qui manque', () => {
        const days = [
            statement(balance('OPBD', 100, '2026-11-08') + balance('CLBD', 90, '2026-11-08') + entry(-10, '', { date: '2026-11-08' })),
            statement(balance('OPBD', 90, '2026-11-09') + balance('CLBD', 70, '2026-11-09') + entry(-20))
        ];
        const complete = read(camt(...days));
        expect(complete.statement).toEqual({
            kind: 'camt.053',
            accountIbanEnding: '…2957',
            openingDate: '2026-11-08',
            openingBalance: 100,
            closingDate: '2026-11-09',
            closingBalance: 70,
            balanceSnapshotPublicId: null
        });
        expect(complete.warnings).toEqual([]);

        const pending = entry(-5, '', { status: '<Sts><Cd>PDNG</Cd></Sts>', reference: 'REF2' });
        const missing = read(
            camt(statement(balance('OPBD', 100, '2026-11-09') + balance('CLBD', 70, '2026-11-09') + entry(-20) + pending))
        );
        expect(missing.lines).toHaveLength(1);
        expect(missing.warnings.map((item) => item.code)).toEqual(['PENDING_SKIPPED', 'STATEMENT_INCOMPLETE']);
    });

    it('un avis camt.054 n’a pas de solde', () => {
        const text =
            '<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.054.001.08"><BkToCstmrDbtCdtNtfctn><Ntfctn>' +
            `<Acct><Id><IBAN>${OWN_IBAN}</IBAN></Id></Acct>${entry(45)}</Ntfctn></BkToCstmrDbtCdtNtfctn></Document>`;
        const { statement: summary, lines } = read(text);
        expect(lines).toHaveLength(1);
        expect(summary).toMatchObject({ kind: 'camt.054', openingBalance: null, closingBalance: null, closingDate: null });
    });

    it('retrouve le compte par l’IBAN, ou demande de le choisir', () => {
        const find = (...ibans: string[]) =>
            camtAccount(demoDb(), encode(camt(...ibans.map((iban) => statement(entry(1), iban))))).publicId;

        expect(find(OWN_IBAN)).toBe('ACCCOUR');
        expect(find(EURO_IBAN, OTHER_IBAN)).toBe('ACCEURO');
        expect(() => find(OTHER_IBAN)).toThrow(/Aucun de vos comptes/);
        expect(() => find(OWN_IBAN, EURO_IBAN)).toThrow(/plusieurs de vos comptes/);
    });

    it('n’accepte que le relevé du compte choisi', () => {
        const both = read(camt(statement(entry(-10)), statement(entry(-99), OTHER_IBAN)));
        expect(both.lines.map((line) => line.amount)).toEqual([-10]);
        expect(both.warnings.map((item) => item.code)).toEqual(['OTHER_ACCOUNTS_SKIPPED']);
        expect(() => read(camt(statement(entry(-10), OTHER_IBAN)))).toThrow('Ce relevé concerne le compte …9012, pas le compte choisi.');

        // Compte sans IBAN : on ne peut pas comparer, sauf avec ceux des autres comptes.
        const savings = account('ACCSAVE');
        expect(read(camt(statement(entry(-10), OTHER_IBAN)), savings).warnings[0].code).toBe('STATEMENT_ACCOUNT_UNVERIFIED');
        expect(() => read(camt(statement(entry(-10))), savings)).toThrow(
            'Ce relevé est celui du compte « Compte courant », pas du compte choisi.'
        );
        expect(() => read(camt(statement(entry(-10), OTHER_IBAN), statement(entry(-10), null)), savings)).toThrow(/renseignez l'IBAN/);
    });

    it('refuse ce qui n’est pas un relevé camt', () => {
        expect(() => read('<Document><BkToCstmrStmt>')).toThrow("Le relevé camt n'est pas un XML lisible.");
        expect(() => read(`<!DOCTYPE Document [<!ENTITY x "y">]>${camt(statement(entry(-1)))}`)).toThrow(/XML lisible/);
        expect(() => read('<Document><Autre/></Document>')).toThrow(/ni un relevé camt.053/);
        expect(() => read(camt(statement('')))).toThrow('Ce relevé ne contient aucune écriture comptabilisée.');
        expect(() => readCamt(demoDb(), account(), encode(camt(statement(entry(-1) + entry(-2)))), 1)).toThrow(/2 écritures \(maximum 1\)/);
    });
});
