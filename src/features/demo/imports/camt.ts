/**
 * Lecture locale d'un relevé (mode démo) : fichier camt.053 ou camt.054 (ISO 20022).
 * Portage de `Application/Imports/Parsing/CamtStatementReader.cs` et `CamtImportSource.cs` de l'API.
 * Les éléments sont cherchés par nom, sans tenir compte de la version du schéma.
 */
import type { Account } from '@/features/accounts/types';
import type { ImportStatement, ImportWarning } from '@/features/imports/types';
import { isValidIban, isValidQrr, isValidScor, normalizeIban } from '@/features/ocr/parse/iban';
import type { DemoDb } from '@/features/demo/db';
import { refuse } from '@/features/imports/reading/csv';
import { LABEL_MAX_LENGTH, ORIGINAL_LABEL_MAX_LENGTH, type ParsedImportLine } from '@/features/demo/imports/interpreter';
import { cleanLabel } from '@/features/imports/reading/text';
import { roundCents } from '@/features/exchange-rates/convert';

const UNREADABLE = "Le relevé camt n'est pas un XML lisible.";
/** Taille maximale d'une référence de banque (Max35Text). */
const REFERENCE_MAX_LENGTH = 35;

interface CamtEntry {
    date: string | null;
    valueDate: string | null;
    amount: number;
    currency: string | null;
    label: string | null;
    counterpartyName: string | null;
    counterpartyIban: string | null;
    paymentReference: string | null;
    /** Identifie l'écriture chez la banque : le même mouvement lu dans deux fichiers donne la même valeur. */
    bankReference: string | null;
}

interface CamtStatement {
    iban: string | null;
    currency: string | null;
    opening: { amount: number; date: string } | null;
    closing: { amount: number; date: string } | null;
    entries: CamtEntry[];
    /** Écritures non comptabilisées, non reprises. */
    pending: number;
}

/** Lecture prête à analyser : lignes, soldes du relevé et avertissements propres au format. */
export interface CamtReading {
    lines: ParsedImportLine[];
    statement: ImportStatement;
    warnings: ImportWarning[];
}

/** Un XML : par son extension, ou par l'espace de noms camt en tête. */
export function looksLikeCamt(bytes: Uint8Array, extension: string): boolean {
    return extension === '.xml' || new TextDecoder().decode(bytes.subarray(0, 1024)).includes('iso:20022:tech:xsd:camt.');
}

/** Identifiant de l'écriture entière : celui d'un détail sans son suffixe. */
export function camtEntryOf(bankReference: string): string {
    const index = bankReference.indexOf('#');
    return index > 0 ? bankReference.slice(0, index) : bankReference;
}

function children(parent: Element | null | undefined, name: string): Element[] {
    return parent ? Array.from(parent.children).filter((item) => item.localName === name) : [];
}

/** Élément au bout du chemin, premier de son nom à chaque niveau. */
function child(parent: Element | null | undefined, ...path: string[]): Element | null {
    let current: Element | null = parent ?? null;
    for (const name of path) current = children(current, name)[0] ?? null;
    return current;
}

/** Texte trimé ; vide ou `NOTPROVIDED` (valeur de remplissage de la norme) vaut `null`. */
function clean(raw: string | null | undefined): string | null {
    const text = raw?.trim();
    return text && text.toUpperCase() !== 'NOTPROVIDED' ? text : null;
}

function textOf(parent: Element | null | undefined, ...path: string[]): string | null {
    return clean(child(parent, ...path)?.textContent);
}

function signed(amount: Element | null, isDebit: boolean): number | null {
    const raw = amount?.textContent?.trim() ?? '';
    if (!/^\d*\.?\d+$/.test(raw)) return null;
    return isDebit ? -Number(raw) : Number(raw);
}

function currencyOf(amount: Element | null): string | null {
    return clean(amount?.getAttribute('Ccy'))?.toUpperCase() ?? null;
}

/** Date civile d'un choix `Dt` / `DtTm` : les dix premiers caractères, sans convertir de fuseau. */
function dateOf(choice: Element | null): string | null {
    const day = (textOf(choice, 'Dt') ?? textOf(choice, 'DtTm'))?.slice(0, 10) ?? '';
    return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null;
}

function ibanOf(account: Element | null): string | null {
    const raw = textOf(account, 'Id', 'IBAN');
    return raw && isValidIban(raw) ? normalizeIban(raw) : null;
}

/** Nom d'une partie : `Nm` (.04) ou `Pty/Nm` (.08). */
function nameOf(party: Element | null): string | null {
    return textOf(party, 'Nm') ?? textOf(party, 'Pty', 'Nm');
}

/** Référence de la banque, compacte, sans les séparateurs de l'identifiant. */
function referenceOf(parent: Element | null | undefined): string | null {
    const raw = textOf(parent, 'AcctSvcrRef');
    return raw ? normalizeIban(raw).replace(/[#|]/g, '-').slice(0, REFERENCE_MAX_LENGTH) : null;
}

/** Montant signé d'un détail, dans la monnaie de l'écriture ; `null` s'il manque ou s'il est dans une autre. */
function detailAmount(detail: Element, entryIsDebit: boolean, currency: string | null): number | null {
    const amount = child(detail, 'Amt') ?? child(detail, 'AmtDtls', 'TxAmt', 'Amt');
    if (!amount || currencyOf(amount) !== currency) return null;
    const indicator = textOf(detail, 'CdtDbtInd');
    return signed(amount, indicator ? indicator === 'DBIT' : entryIsDebit);
}

/** Une écriture simple donne une ligne ; une écriture groupée, une par détail si leurs montants redonnent le total. */
function readEntry(entry: Element): CamtEntry[] {
    const isDebit = textOf(entry, 'CdtDbtInd') === 'DBIT';
    const total = signed(child(entry, 'Amt'), isDebit) ?? 0;
    const currency = currencyOf(child(entry, 'Amt'));
    const isReversal = ['true', '1'].includes(textOf(entry, 'RvslInd') ?? '');
    const valueDate = dateOf(child(entry, 'ValDt'));
    const date = dateOf(child(entry, 'BookgDt')) ?? valueDate;
    const details = children(entry, 'NtryDtls').flatMap((group) => children(group, 'TxDtls'));
    const reference = referenceOf(entry) ?? (details.length === 1 ? referenceOf(child(details[0], 'Refs')) : null);
    // Date et montant compris : une banque peut donner la même référence au paiement et à ses frais.
    const key = reference && `${reference}|${date?.replaceAll('-', '') ?? ''}|${total.toFixed(2)}`;

    const line = (detail: Element | null, amount: number, bankReference: string | null): CamtEntry => {
        // L'autre partie : le créancier d'un débit, le débiteur d'un crédit. Une extourne garde les parties d'origine.
        const role = amount < 0 !== isReversal ? 'Cdtr' : 'Dbtr';
        const parties = child(detail, 'RltdPties');
        const name = nameOf(child(parties, role)) ?? nameOf(child(parties, `Ultmt${role}`));
        const remittance = child(detail, 'RmtInf');
        const structured = children(remittance, 'Strd');
        const message = [...children(remittance, 'Ustrd'), ...structured.flatMap((item) => children(item, 'AddtlRmtInf'))]
            .map((item) => clean(item.textContent))
            .filter(Boolean)
            .join(' ');
        const payment = structured
            .map((item) => textOf(item, 'CdtrRefInf', 'Ref'))
            .find((ref) => ref && (isValidQrr(ref) || isValidScor(ref)));
        const paymentReference = payment ? normalizeIban(payment) : null;
        return {
            date,
            valueDate,
            amount,
            currency,
            label:
                [name, message].filter(Boolean).join(', ') ||
                (textOf(detail, 'AddtlTxInf') ?? textOf(entry, 'AddtlNtryInf') ?? paymentReference ?? reference),
            counterpartyName: name,
            counterpartyIban: ibanOf(child(parties, `${role}Acct`)),
            paymentReference,
            bankReference
        };
    };

    const amounts = details.map((detail) => detailAmount(detail, isDebit, currency));
    if (details.length > 1 && amounts.every((amount) => amount != null)) {
        const parts = amounts as number[];
        if (roundCents(parts.reduce((sum, amount) => sum + amount, 0)) === roundCents(total)) {
            const seen = new Set<string>();
            return details.map((detail, index) => {
                const own = referenceOf(child(detail, 'Refs'));
                const suffix = own && own !== reference && !seen.has(own) ? own : String(index + 1);
                seen.add(suffix);
                return line(detail, parts[index], key && `${key}#${suffix}`);
            });
        }
    }
    return [line(details.length === 1 ? details[0] : null, total, key)];
}

function balanceOf(statement: Element, code: string): CamtStatement['opening'] {
    for (const balance of children(statement, 'Bal')) {
        const amount = signed(child(balance, 'Amt'), textOf(balance, 'CdtDbtInd') === 'DBIT');
        const date = dateOf(child(balance, 'Dt'));
        if (textOf(balance, 'Tp', 'CdOrPrtry', 'Cd') === code && amount != null && date) return { amount, date };
    }
    return null;
}

function readStatement(statement: Element): CamtStatement {
    const account = child(statement, 'Acct');
    const entries: CamtEntry[] = [];
    let pending = 0;
    for (const entry of children(statement, 'Ntry')) {
        // .04 : <Sts>BOOK</Sts> ; .08 : <Sts><Cd>BOOK</Cd></Sts>
        const status = textOf(entry, 'Sts', 'Cd') ?? textOf(entry, 'Sts');
        if (status && status !== 'BOOK') pending += 1;
        else entries.push(...readEntry(entry));
    }
    return {
        iban: ibanOf(account),
        currency: textOf(account, 'Ccy'),
        opening: balanceOf(statement, 'OPBD'),
        closing: balanceOf(statement, 'CLBD'),
        entries,
        pending
    };
}

function decode(bytes: Uint8Array): string {
    const head = new TextDecoder('iso-8859-1').decode(bytes.subarray(0, 200));
    try {
        return new TextDecoder(/encoding=["']([\w-]+)["']/.exec(head)?.[1] ?? 'utf-8').decode(bytes);
    } catch {
        return refuse(UNREADABLE);
    }
}

function readDocument(bytes: Uint8Array): { kind: 'camt.053' | 'camt.054'; statements: CamtStatement[] } {
    const text = decode(bytes);
    // Aucune DTD : un relevé n'en a jamais besoin.
    if (/<!DOCTYPE/i.test(text)) refuse(UNREADABLE);
    const root = new DOMParser().parseFromString(text, 'application/xml');
    if (root.getElementsByTagName('parsererror').length) refuse(UNREADABLE);
    const statement = child(root.documentElement, 'BkToCstmrStmt');
    if (statement) return { kind: 'camt.053', statements: children(statement, 'Stmt').map(readStatement) };
    const notice = child(root.documentElement, 'BkToCstmrDbtCdtNtfctn');
    if (notice) return { kind: 'camt.054', statements: children(notice, 'Ntfctn').map(readStatement) };
    return refuse("Ce fichier XML n'est ni un relevé camt.053 ni un avis camt.054.");
}

function ownIban(account: Account): string | null {
    return account.iban ? normalizeIban(account.iban) : null;
}

function matchAccounts(db: DemoDb, ibans: (string | null)[]): Account[] {
    return db.accounts.filter((account) => account.isOwned && ownIban(account) && ibans.includes(ownIban(account)));
}

/** Compte qui porte l'IBAN du relevé, quand aucun compte n'est choisi à l'envoi. */
export function camtAccount(db: DemoDb, bytes: Uint8Array): Account {
    const found = matchAccounts(
        db,
        readDocument(bytes).statements.map((item) => item.iban)
    );
    if (!found.length) refuse("Aucun de vos comptes n'est reconnu par l'IBAN de ce relevé : choisissez le compte à alimenter.");
    if (found.length > 1) refuse('Ce fichier contient les relevés de plusieurs de vos comptes : choisissez le compte à alimenter.');
    return found[0];
}

/** Relevés du compte cible. Un IBAN de compte connu doit correspondre ; absent, on avertit. */
function selectStatements(db: DemoDb, account: Account, statements: CamtStatement[], warnings: ImportWarning[]): CamtStatement[] {
    const ibans = [...new Set(statements.map((item) => item.iban))];
    const other = ibans.find(Boolean);
    const own = ownIban(account);
    if (own) {
        const matching = statements.filter((item) => item.iban === own);
        if (matching.length) {
            if (ibans.length > 1) {
                warnings.push({
                    code: 'OTHER_ACCOUNTS_SKIPPED',
                    message: "Le fichier contient aussi les relevés d'autres comptes : seul celui du compte choisi est repris."
                });
            }
            return matching;
        }
        if (other) refuse(`Ce relevé concerne le compte …${other.slice(-4)}, pas le compte choisi.`);
    }
    if (ibans.length > 1) {
        refuse("Ce fichier contient les relevés de plusieurs comptes : renseignez l'IBAN du compte choisi pour retrouver le sien.");
    }
    const owner = other && matchAccounts(db, [other]).find((item) => item.publicId !== account.publicId);
    if (owner) refuse(`Ce relevé est celui du compte « ${owner.name} », pas du compte choisi.`);
    warnings.push({
        code: 'STATEMENT_ACCOUNT_UNVERIFIED',
        message: "L'IBAN du relevé n'a pas pu être comparé à celui du compte choisi : vérifiez que c'est le bon compte."
    });
    return statements;
}

/** Première ouverture et dernière clôture : un fichier peut contenir un relevé par jour. */
function summarize(kind: string, statements: CamtStatement[], currency: string): ImportStatement {
    const comparable = statements.filter((item) => !item.currency || item.currency.toUpperCase() === currency);
    const balances = (key: 'opening' | 'closing') =>
        comparable.flatMap((item) => item[key] ?? []).sort((a, b) => a.date.localeCompare(b.date));
    const opening = balances('opening')[0];
    const closing = balances('closing').at(-1);
    const iban = statements.find((item) => item.iban)?.iban;
    return {
        kind,
        accountIbanEnding: iban ? `…${iban.slice(-4)}` : null,
        openingDate: opening?.date ?? null,
        openingBalance: opening?.amount ?? null,
        closingDate: closing?.date ?? null,
        closingBalance: closing?.amount ?? null,
        balanceSnapshotPublicId: null
    };
}

/** Lit le fichier pour le compte cible. Refuse un relevé d'un autre compte, sans écriture, ou trop long. */
export function readCamt(db: DemoDb, account: Account, bytes: Uint8Array, maxLines: number): CamtReading {
    const { kind, statements: all } = readDocument(bytes);
    const warnings: ImportWarning[] = [];
    const statements = selectStatements(db, account, all, warnings);
    const entries = statements.flatMap((item) => item.entries);
    if (!entries.length) refuse('Ce relevé ne contient aucune écriture comptabilisée.');
    if (entries.length > maxLines) {
        refuse(`Le relevé contient ${entries.length} écritures (maximum ${maxLines}) : demandez une période plus courte à la banque.`);
    }
    const pending = statements.reduce((sum, item) => sum + item.pending, 0);
    if (pending) {
        warnings.push({
            code: 'PENDING_SKIPPED',
            message: `${pending} écriture(s) en attente ne sont pas reprises : elles viendront avec un prochain relevé, une fois comptabilisées.`
        });
    }
    const statement = summarize(kind, statements, account.currency);
    const { openingBalance, closingBalance } = statement;
    const total = entries.reduce((sum, entry) => sum + entry.amount, 0);
    if (openingBalance != null && closingBalance != null && roundCents(openingBalance + total) !== roundCents(closingBalance)) {
        warnings.push({
            code: 'STATEMENT_INCOMPLETE',
            message:
                "Les écritures du relevé n'expliquent pas l'écart entre son solde d'ouverture et son solde de clôture : il en manque peut-être."
        });
    }
    const lines = entries.map(
        (entry, index): ParsedImportLine => ({
            rowNumber: index + 1,
            cells: [],
            operationDate: entry.date,
            valueDate: entry.valueDate,
            label: cleanLabel(entry.label, LABEL_MAX_LENGTH),
            originalLabel: cleanLabel(entry.label, ORIGINAL_LABEL_MAX_LENGTH),
            amount: entry.amount,
            currency: entry.currency,
            balance: null,
            categoryName: null,
            tierName: entry.counterpartyName,
            paymentMethodName: null,
            isParasite: false,
            issues: [],
            counterpartyIban: entry.counterpartyIban,
            paymentReference: entry.paymentReference,
            bankReference: entry.bankReference
        })
    );
    return { lines, statement, warnings };
}
