/**
 * Relevé camt.053 d'exemple de la démo, fabriqué dans l'onglet (aucun téléchargement depuis le site) : le compte courant de
 * Sacha, du lendemain de son dernier relevé de solde à aujourd'hui. Il reprend les opérations déjà saisies, à reconnaître
 * comme doublons, et des nouvelles : QR-facture, ordre groupé, frais de banque, écriture en attente.
 */
import { demoDb, localYmd } from '@/features/demo/db';
import { balanceAt, movementOn, shiftDay, signedAmount, snapshotDay, snapshotsOf } from '@/features/demo/reconciliation';
import { roundCents } from '@/features/exchange-rates/convert';

interface SampleParty {
    amount: number;
    name: string;
    iban?: string;
    message?: string;
    /** Référence QRR ou SCOR. */
    reference?: string;
}

interface SampleEntry {
    date: string;
    reference: string;
    amount: number;
    /** Texte de la banque, quand l'écriture n'a pas d'autre partie. */
    text?: string;
    parties?: SampleParty[];
    pending?: boolean;
}

const NEW_ENTRIES: readonly (Omit<SampleEntry, 'date'> & { daysAgo: number })[] = [
    { daysAgo: 4, reference: 'DEMO0001', amount: -48.65, text: 'MIGROS LAUSANNE' },
    {
        daysAgo: 3,
        reference: 'DEMO0002',
        amount: -59.9,
        parties: [{ amount: -59.9, name: 'Swisscom', iban: 'CH4431999123000889012', reference: '210000000003139471430009017' }]
    },
    {
        daysAgo: 3,
        reference: 'DEMO0003',
        amount: 45,
        parties: [{ amount: 45, name: 'Camille Démo', iban: 'CH5800791123000889012', message: 'Remboursement cinéma' }]
    },
    {
        daysAgo: 2,
        reference: 'DEMO0004',
        amount: -120,
        parties: [
            { amount: -85, name: 'Dr Alain Rochat', reference: 'RF18539007547034' },
            { amount: -35, name: 'Croix-Rouge vaudoise', message: 'Don' }
        ]
    },
    { daysAgo: 1, reference: 'DEMO0005', amount: -3, text: 'Frais de tenue de compte' },
    { daysAgo: 0, reference: 'DEMO0006', amount: -27.5, text: 'Restaurant du Port', pending: true }
];

function tag(name: string, ...content: (string | undefined)[]): string {
    return `<${name}>${content.filter(Boolean).join('')}</${name}>`;
}

function escapeXml(text: string): string {
    return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
}

function money(amount: number, currency: string): string {
    return `<Amt Ccy="${currency}">${Math.abs(amount).toFixed(2)}</Amt>` + tag('CdtDbtInd', amount < 0 ? 'DBIT' : 'CRDT');
}

function partyXml(party: SampleParty, currency: string): string {
    const role = party.amount < 0 ? 'Cdtr' : 'Dbtr';
    const reference = party.reference && tag('Strd', tag('CdtrRefInf', tag('Ref', party.reference)));
    const message = party.message && tag('Ustrd', escapeXml(party.message));
    return tag(
        'TxDtls',
        money(party.amount, currency),
        tag(
            'RltdPties',
            tag(role, tag('Pty', tag('Nm', escapeXml(party.name)))),
            party.iban && tag(`${role}Acct`, tag('Id', tag('IBAN', party.iban)))
        ),
        (reference || message) && tag('RmtInf', reference, message)
    );
}

function entryXml(entry: SampleEntry, currency: string): string {
    return tag(
        'Ntry',
        money(entry.amount, currency),
        tag('Sts', tag('Cd', entry.pending ? 'PDNG' : 'BOOK')),
        tag('BookgDt', tag('Dt', entry.date)),
        tag('ValDt', tag('Dt', entry.date)),
        tag('AcctSvcrRef', entry.reference),
        entry.parties && tag('NtryDtls', ...entry.parties.map((party) => partyXml(party, currency))),
        entry.text && tag('AddtlNtryInf', escapeXml(entry.text))
    );
}

function balanceXml(code: string, amount: number, date: string, currency: string): string {
    return tag('Bal', tag('Tp', tag('CdOrPrtry', tag('Cd', code))), money(amount, currency), tag('Dt', tag('Dt', date)));
}

/** Texte XML du relevé d'exemple. Le solde d'ouverture est celui du dernier relevé de solde du compte. */
export function demoSampleCamtText(now: Date = new Date()): string {
    const db = demoDb();
    const today = localYmd(now);
    const account = db.accounts.find((item) => item.publicId === 'ACCCOUR');
    const currency = account?.currency ?? 'CHF';
    const last = snapshotsOf(db, 'ACCCOUR').find((item) => snapshotDay(db, item) < today);
    const from = last ? shiftDay(snapshotDay(db, last), 1) : shiftDay(today, -10);
    const opening = last?.balance ?? (account ? balanceAt(db, account, shiftDay(from, -1)) : 0);

    const known = db.transactions.flatMap((tx): SampleEntry[] => {
        const move = movementOn(tx, 'ACCCOUR');
        if (!move || move.bankReference || tx.operationDate < from || tx.operationDate > today) return [];
        return [{ date: tx.operationDate, reference: tx.publicId, amount: signedAmount(move), text: tx.label }];
    });
    const added = NEW_ENTRIES.map(({ daysAgo, ...entry }): SampleEntry => {
        const day = shiftDay(today, -daysAgo);
        return { ...entry, date: day < from ? from : day };
    });
    const entries = [...known, ...added].sort((a, b) => a.date.localeCompare(b.date));
    const closing = entries.reduce((sum, entry) => (entry.pending ? sum : roundCents(sum + entry.amount)), opening);

    const statement = tag(
        'Stmt',
        tag('Id', `DEMO-${today}`),
        tag('CreDtTm', `${today}T06:00:00`),
        tag('Acct', tag('Id', tag('IBAN', (account?.iban ?? 'CH9300762011623852957').replace(/\s/g, ''))), tag('Ccy', currency)),
        balanceXml('OPBD', opening, from, currency),
        balanceXml('CLBD', closing, today, currency),
        ...entries.map((entry) => entryXml(entry, currency))
    );
    const header = tag('GrpHdr', tag('MsgId', `DEMO-${today}`), tag('CreDtTm', `${today}T06:00:00`));
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n' +
        `<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.08">${tag('BkToCstmrStmt', header, statement)}</Document>\n`
    );
}

/** Le relevé d'exemple comme fichier choisi par le visiteur. */
export function demoSampleCamtFile(fileName: string, now: Date = new Date()): File {
    return new File([demoSampleCamtText(now)], fileName, { type: 'text/xml' });
}
