import type {
    ExchangeAck,
    ExchangeBudgetLine,
    ExchangeCategoryNode,
    ExchangeEntry,
    ExchangeKind,
    ExchangePendingList,
    ExchangeTier,
    ExchangePerson,
    ExchangeThread
} from '@/features/exchanges/types';
import { EXCHANGE_ACKS, EXCHANGE_BUDGET_LINES_MAX, EXCHANGE_NOTE_MAX } from '@/features/exchanges/types';
import { isSendableFile } from '@/features/exchanges/format';
import type { SharedDebt } from '@/features/shared-debts/types';
import { AppError } from '@/utils/errors/app-error';
import { createPublicId, demoDb, pageOf } from '@/features/demo/db';
import { findDemoFile, uploadDemoFile } from '@/features/demo/files';
import { textPdf } from '@/features/demo/ocr-samples/pdf-writer';
import { isCipher } from '@/features/vault/crypto';
import type { Tier } from '@/features/tiers/types';
import type { Category, CategoryType, CreateCategoryPayload } from '@/features/categories/types';
import type { Budget, BudgetPeriode, CreateBudgetPayload } from '@/features/budgets/types';

/** Créations rejouées par le routeur de démo (évite un import circulaire avec `handle.ts`). */
export type DemoExchangeDeps = {
    createCategory: (body: CreateCategoryPayload) => Category;
    createBudget: (body: CreateBudgetPayload) => Budget;
};

/** Durée de vie d’une entrée du fil (roadmap Échanges, D7). */
const RETENTION_DAYS = 30;
const DAY_MS = 24 * 3600 * 1000;

type Result = { status: number; body: unknown } | null;
const ok = (body: unknown): Result => ({ status: 200, body });

/** Envoi de démo en attente (phase 3) : le ticket du restaurant, sans fichier source chez soi. */
const SEED_FILE_ID = 'EXCMARCFILE';
/** Dates écrites au jour de référence de la démo (14 novembre) : le glissement des mois les garde cohérentes. */
const SEED_FILE_SENT_AT = '2026-11-13T17:30:00.000Z';

/** Fiche tiers de démo en attente (phase 4) : Chloé, amie et membre du foyer, vous envoie son garagiste. */
const SEED_TIER_ID = 'EXCCHLOTIER';
const SEED_TIER_SENT_AT = '2026-11-12T09:15:00.000Z';

/** Modèle de budget de démo en attente (phase 5) : Marc vous envoie ses budgets « Courses » et « Sport ». */
const SEED_BUDGET_ID = 'EXCMARCBUDGET';
const SEED_BUDGET_SENT_AT = '2026-11-13T19:00:00.000Z';

function seedTicketPdf(): Uint8Array {
    return textPdf([
        {
            lines: [
                { cells: [[0, 'Restaurant Le Vieux-Port']], size: 14, bold: true },
                {
                    cells: [
                        [0, 'Menu du jour x2'],
                        [300, 'CHF 40.00']
                    ]
                },
                {
                    cells: [
                        [0, 'Part de Marc'],
                        [300, 'CHF 20.00']
                    ],
                    bold: true
                }
            ]
        }
    ]);
}

/**
 * Fil de démo : Marc a déclaré avoir remboursé 20 CHF du restaurant (même dette que `SHDMARC`)
 * et vous a envoyé le ticket et un modèle de budget, en attente de votre réponse ; Chloé (amie et membre du foyer) vous a
 * envoyé son garagiste.
 */
export function seedDemoExchanges(): ExchangeEntry[] {
    const end = new Date(Date.parse(SEED_FILE_SENT_AT) + RETENTION_DAYS * DAY_MS).toISOString();
    return [
        {
            publicId: SEED_FILE_ID,
            kind: 'file',
            status: 'pending',
            direction: 'received',
            withUserPublicId: 'FRDMARC',
            note: 'Le ticket du resto, pour tes comptes.',
            debt: null,
            ack: null,
            ackAt: null,
            canAck: false,
            createdAt: SEED_FILE_SENT_AT,
            respondedAt: null,
            expiresAt: end,
            erasesAt: end,
            file: {
                name: 'ticket-restaurant.pdf',
                extension: 'pdf',
                mimeType: 'application/pdf',
                sizeBytes: seedTicketPdf().length,
                documentDate: null
            },
            copiedRefPublicId: null,
            canAccept: true,
            canWithdraw: false
        },
        {
            publicId: SEED_TIER_ID,
            kind: 'tier',
            status: 'pending',
            direction: 'received',
            withUserPublicId: 'FRDCHLO',
            note: 'Mon garagiste, très correct pour les pneus.',
            debt: null,
            ack: null,
            ackAt: null,
            canAck: false,
            createdAt: SEED_TIER_SENT_AT,
            respondedAt: null,
            expiresAt: new Date(Date.parse(SEED_TIER_SENT_AT) + RETENTION_DAYS * DAY_MS).toISOString(),
            erasesAt: new Date(Date.parse(SEED_TIER_SENT_AT) + RETENTION_DAYS * DAY_MS).toISOString(),
            tier: {
                name: 'Garage du Lac',
                nature: 'company',
                email: 'atelier@garagedulac.ch',
                phone: '+41 21 555 12 34',
                website: 'https://garagedulac.ch/',
                iban: null,
                donationEligible: false,
                notes: 'Demander Luca.',
                protectedOmitted: false,
                nameTaken: false
            },
            copiedRefPublicId: null,
            canAccept: true,
            canWithdraw: false
        },
        {
            publicId: SEED_BUDGET_ID,
            kind: 'budgetTemplate',
            status: 'pending',
            direction: 'received',
            withUserPublicId: 'FRDMARC',
            note: 'Mes budgets du mois, si ça peut t’aider.',
            debt: null,
            ack: null,
            ackAt: null,
            canAck: false,
            createdAt: SEED_BUDGET_SENT_AT,
            respondedAt: null,
            expiresAt: new Date(Date.parse(SEED_BUDGET_SENT_AT) + RETENTION_DAYS * DAY_MS).toISOString(),
            erasesAt: new Date(Date.parse(SEED_BUDGET_SENT_AT) + RETENTION_DAYS * DAY_MS).toISOString(),
            budgetLines: [
                {
                    name: 'Courses',
                    limitAmount: 450,
                    currency: 'CHF',
                    periode: 'mensuel',
                    rollover: 'aucun',
                    categoryPath: ['Courses'],
                    categoryType: 'depense'
                },
                {
                    name: 'Sport',
                    limitAmount: 60,
                    currency: 'CHF',
                    periode: 'mensuel',
                    rollover: 'reliquat',
                    categoryPath: ['Loisirs', 'Sport'],
                    categoryType: 'depense'
                }
            ],
            copiedRefPublicId: null,
            canAccept: true,
            canWithdraw: false
        },
        signal('EXCMARC', 'repaymentDeclared', 'received', 'FRDMARC', 'SHDMARC', 'Restaurant', 20, 'CHF', '2026-11-28T18:00:00.000Z')
    ];
}

function signal(
    publicId: string,
    kind: ExchangeKind,
    direction: ExchangeEntry['direction'],
    withUserPublicId: string,
    sharedDebtPublicId: string,
    label: string,
    amount: number,
    currency: string,
    createdAt: string
): ExchangeEntry {
    return {
        publicId,
        kind,
        status: 'sent',
        direction,
        withUserPublicId,
        note: null,
        debt: { sharedDebtPublicId, label, amount, currency },
        ack: null,
        ackAt: null,
        canAck: direction === 'received',
        createdAt,
        respondedAt: null,
        expiresAt: null,
        erasesAt: new Date(Date.parse(createdAt) + RETENTION_DAYS * DAY_MS).toISOString()
    };
}

/** Écrit l’entrée d’un signal de dette rejoué en démo (rappel, déclaration, contestation), comme l’API. */
export function recordDemoDebtSignal(kind: 'debtReminder' | 'repaymentDeclared' | 'repaymentContested', debt: SharedDebt, amount: number) {
    const direction =
        kind === 'repaymentDeclared' ? (debt.role === 'debtor' ? 'sent' : 'received') : debt.role === 'creditor' ? 'sent' : 'received';
    demoDb().exchanges.unshift(
        signal(
            createPublicId(),
            kind,
            direction,
            debt.counterpart.publicId,
            debt.publicId,
            debt.label,
            amount,
            debt.currency,
            new Date().toISOString()
        )
    );
}

function person(userPublicId: string): ExchangePerson | null {
    const db = demoDb();
    const friend = db.friendsDirectory.find((item) => item.userPublicId === userPublicId);
    const isFriend = friend?.status === 'accepted';
    const isHouseholdMember = !!db.family?.members.some((m) => m.userPublicId === userPublicId && m.status === 'active');
    if (!friend || friend.status === 'blocked') return null;
    return {
        publicId: userPublicId,
        username: friend.username,
        firstName: friend.firstName,
        name: friend.name,
        profilePicture: friend.profilePicture,
        nickname: isFriend ? friend.nickname : null,
        isFriend,
        isHouseholdMember,
        canExchange: isFriend || isHouseholdMember
    };
}

/** La démo ne lance pas la purge : un envoi reste ouvert tant qu’on n’y a pas répondu. */
function isOpen(entry: ExchangeEntry) {
    return entry.status === 'pending';
}

/** Un tiers personnel porte déjà ce nom (casse ignorée), comme `TierRules.EnsureNameAvailableAsync`. */
function tierNameTaken(name: string): boolean {
    const key = name.trim().toLowerCase();
    return demoDb().tiers.some((tier) => !tier.isFamily && tier.name.trim().toLowerCase() === key);
}

/** Comme `ExchangeProjection.ToResponse` : droits recalculés à chaque lecture. */
function view(entry: ExchangeEntry, pairValid: boolean): ExchangeEntry {
    const received = entry.direction === 'received';
    const signalKind = entry.kind === 'debtReminder' || entry.kind === 'repaymentDeclared' || entry.kind === 'repaymentContested';
    const tier = entry.tier ? { ...entry.tier, nameTaken: received && isOpen(entry) && tierNameTaken(entry.tier.name) } : entry.tier;
    return {
        ...entry,
        tier,
        canAck: received && signalKind && pairValid,
        canAccept: received && isOpen(entry) && pairValid,
        canWithdraw: !received && isOpen(entry)
    };
}

function thread(withUserPublicId: string, query: URLSearchParams): ExchangeThread {
    const db = demoDb();
    const who = person(withUserPublicId);
    const entries = db.exchanges
        .filter((entry) => entry.withUserPublicId === withUserPublicId)
        .map((entry) => view(entry, !!who?.canExchange))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    if (!who || (!who.canExchange && !entries.length)) throw new AppError('Personne introuvable.', 404);

    const open = db.sharedDebts.filter(
        (debt) =>
            debt.counterpart.publicId === withUserPublicId && (debt.status === 'aRembourser' || debt.status === 'partiellementRemboursee')
    );
    const byCurrency = new Map<string, number>();
    open.forEach((debt) => {
        const signed = debt.role === 'creditor' ? debt.remainingAmount : -debt.remainingAmount;
        byCurrency.set(debt.currency, (byCurrency.get(debt.currency) ?? 0) + signed);
    });
    const paged = pageOf(entries, query, 20);
    return {
        person: who,
        openDebtBalance: [...byCurrency.entries()].map(([currency, net]) => ({ currency, net: Math.round(net * 100) / 100 })),
        openDebtCount: open.length,
        shareCount: 0,
        retentionDays: RETENTION_DAYS,
        ...paged
    };
}

function ack(exchangePublicId: string, body: unknown): ExchangeEntry {
    const entry = demoDb().exchanges.find((item) => item.publicId === exchangePublicId);
    if (!entry) throw new AppError('Échange introuvable.', 404);
    if (entry.direction !== 'received') throw new AppError('Seul le destinataire peut répondre à cette entrée.', 400);
    const raw = (body ?? {}) as Record<string, unknown>;
    const value = raw.ack == null || raw.ack === '' ? null : String(raw.ack);
    if (value !== null && !(EXCHANGE_ACKS as readonly string[]).includes(value)) throw new AppError('Valeur invalide pour ack.', 400);
    entry.ack = value as ExchangeAck | null;
    entry.ackAt = value ? new Date().toISOString() : null;
    return { ...entry };
}

function summary() {
    const db = demoDb();
    const counts = new Map<string, { pendingCount: number; repaymentsToConfirm: number }>();
    const bump = (userPublicId: string, key: 'pendingCount' | 'repaymentsToConfirm') => {
        const current = counts.get(userPublicId) ?? { pendingCount: 0, repaymentsToConfirm: 0 };
        current[key] += 1;
        counts.set(userPublicId, current);
    };
    db.sharedDebts
        .filter((debt) => debt.role === 'creditor' && debt.declaredRepayment)
        .forEach((debt) => bump(debt.counterpart.publicId, 'repaymentsToConfirm'));
    db.exchanges
        .filter((entry) => entry.direction === 'received' && isOpen(entry))
        .forEach((entry) => bump(entry.withUserPublicId, 'pendingCount'));
    return { items: [...counts.entries()].map(([userPublicId, value]) => ({ userPublicId, ...value })) };
}

function pending(): ExchangePendingList {
    const items: ExchangePendingList['items'] = [];
    demoDb()
        .exchanges.filter((entry) => entry.direction === 'received' && isOpen(entry))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .forEach((entry) => {
            const from = person(entry.withUserPublicId);
            if (from) items.push({ entry: view(entry, from.canExchange), from });
        });
    return { items };
}

function findEntry(exchangePublicId: string): ExchangeEntry {
    const entry = demoDb().exchanges.find((item) => item.publicId === exchangePublicId);
    if (!entry) throw new AppError('Échange introuvable.', 404);
    return entry;
}

/** Contenu d’un envoi reçu en attente : en démo, seul le ticket de Marc arrive d’ailleurs. */
function content(exchangePublicId: string): Blob {
    const entry = findEntry(exchangePublicId);
    if (entry.kind !== 'file' || entry.direction !== 'received' || !isOpen(entry))
        throw new AppError('Contenu de l’envoi introuvable.', 404);
    if (entry.publicId === SEED_FILE_ID) return new Blob([seedTicketPdf() as BlobPart], { type: 'application/pdf' });
    throw new AppError('Contenu de l’envoi introuvable.', 404);
}

/** Instantané d’un tiers, comme `ExchangeProjection.TierPayload` : un champ chiffré par le Coffre ne part pas. */
function tierSnapshot(tier: Tier, includeNote: boolean): ExchangeTier {
    let protectedOmitted = false;
    const plain = (value: string | null | undefined) => {
        const text = value?.trim();
        if (!text) return null;
        if (isCipher(text)) {
            protectedOmitted = true;
            return null;
        }
        return text;
    };
    const snapshot = {
        name: tier.name,
        nature: tier.nature,
        email: plain(tier.email),
        phone: plain(tier.phone),
        website: plain(tier.website),
        iban: plain(tier.iban),
        donationEligible: tier.donationEligible === true,
        notes: includeNote ? plain(tier.notes) : null
    };
    return { ...snapshot, protectedOmitted, nameTaken: false };
}

/** Toutes les catégories (racines et sous-catégories) de la démo. */
function allCategories(): Category[] {
    return demoDb().categories.flatMap((root) => [root, ...(root.children ?? [])]);
}

/** Instantané d’une catégorie et de ses sous-catégories, comme `ExchangeTemplates.CategoryPayloadAsync`. */
function categorySnapshot(category: Category): ExchangeCategoryNode {
    const node = (c: Category, children: ExchangeCategoryNode[]): ExchangeCategoryNode => ({
        name: c.name,
        type: c.type,
        color: c.color,
        icone: c.icone,
        spendingKind: c.spendingKind ?? null,
        children
    });
    return node(
        category,
        (category.children ?? []).map((child) => node(child, []))
    );
}

/** Lignes d’un modèle de budget, avec le chemin (noms) de leur catégorie. */
function budgetSnapshot(ids: unknown): ExchangeBudgetLine[] {
    const list = Array.isArray(ids) ? [...new Set(ids.map(String).filter((id) => id.trim()))] : [];
    if (!list.length) throw new AppError('Choisissez au moins un budget.', 400);
    if (list.length > EXCHANGE_BUDGET_LINES_MAX) throw new AppError(`Un modèle compte au plus ${EXCHANGE_BUDGET_LINES_MAX} budgets.`, 400);
    const categories = allCategories();
    return list.map((id) => {
        const budget = demoDb().budgets.find((item) => item.publicId === id);
        if (!budget) throw new AppError('Budget introuvable.', 404);
        const category = categories.find((item) => item.publicId === budget.categoryPublicId) ?? null;
        const parent = category?.parentPublicId ? (categories.find((item) => item.publicId === category.parentPublicId) ?? null) : null;
        return {
            name: budget.name,
            limitAmount: budget.limitAmount,
            currency: budget.currency,
            periode: budget.periode,
            rollover: budget.rollover ?? 'aucun',
            categoryPath: category ? [...(parent ? [parent.name] : []), category.name] : null,
            categoryType: category?.type ?? null
        };
    });
}

function send(body: unknown): ExchangeEntry {
    const raw = (body ?? {}) as Record<string, unknown>;
    if (raw.kind !== 'file' && raw.kind !== 'tier' && raw.kind !== 'categoryTemplate' && raw.kind !== 'budgetTemplate')
        throw new AppError('Nature d’envoi inconnue.', 400);
    const to = person(String(raw.recipientUserPublicId ?? ''));
    if (!to?.canExchange) throw new AppError('Personne introuvable.', 404);
    const note = typeof raw.note === 'string' && raw.note.trim() ? raw.note.trim() : null;
    if (note && note.length > EXCHANGE_NOTE_MAX) throw new AppError(`La note ne doit pas dépasser ${EXCHANGE_NOTE_MAX} caractères.`, 400);
    if (raw.kind === 'tier') {
        const source = demoDb().tiers.find((tier) => tier.publicId === String(raw.tierPublicId ?? ''));
        if (!source) throw new AppError('Tier introuvable.', 404);
        return pushSent(to.publicId, note, { kind: 'tier', tier: tierSnapshot(source, raw.includeNote === true) });
    }
    if (raw.kind === 'categoryTemplate') {
        const source = allCategories().find((category) => category.publicId === String(raw.categoryPublicId ?? ''));
        if (!source) throw new AppError('Catégorie introuvable.', 404);
        return pushSent(to.publicId, note, { kind: 'categoryTemplate', categoryTemplate: categorySnapshot(source) });
    }
    if (raw.kind === 'budgetTemplate')
        return pushSent(to.publicId, note, { kind: 'budgetTemplate', budgetLines: budgetSnapshot(raw.budgetPublicIds) });
    const file = findDemoFile(String(raw.filePublicId ?? ''));
    if (!isSendableFile(file)) throw new AppError('Ce fichier ne peut pas être envoyé.', 400);
    return pushSent(to.publicId, note, {
        kind: 'file',
        file: {
            name: file.nameOriginal,
            extension: file.extension,
            mimeType: file.mimeType,
            sizeBytes: file.sizeBytes,
            documentDate: file.documentDate
        }
    });
}

function pushSent(
    withUserPublicId: string,
    note: string | null,
    object: Pick<ExchangeEntry, 'kind' | 'file' | 'tier' | 'categoryTemplate' | 'budgetLines'>
): ExchangeEntry {
    const now = new Date();
    const end = new Date(now.getTime() + RETENTION_DAYS * DAY_MS).toISOString();
    const entry: ExchangeEntry = {
        publicId: createPublicId(),
        ...object,
        status: 'pending',
        direction: 'sent',
        withUserPublicId,
        note,
        debt: null,
        ack: null,
        ackAt: null,
        canAck: false,
        createdAt: now.toISOString(),
        respondedAt: null,
        expiresAt: end,
        erasesAt: end,
        copiedRefPublicId: null
    };
    demoDb().exchanges.unshift(entry);
    return view(entry, true);
}

/** Premier « Nom (n) » libre, comme l’acceptation côté API. */
function freeTierName(name: string): string {
    for (let n = 2; n <= 99; n++) {
        const candidate = `${name} (${n})`;
        if (!tierNameTaken(candidate)) return candidate;
    }
    throw new AppError('Vous avez déjà trop de tiers à ce nom.', 400);
}

/** Copie d’une fiche tiers acceptée : tiers personnel sans rôle, catégorie ni lien ; null avec « ne rien créer ». */
function acceptTier(entry: ExchangeEntry, onDuplicate: unknown): string | null {
    const card = entry.tier;
    if (!card) throw new AppError('Contenu de l’envoi introuvable.', 404);
    if (onDuplicate != null && onDuplicate !== 'rename' && onDuplicate !== 'skip')
        throw new AppError('Choix inconnu pour un tiers déjà présent (rename, skip).', 400);
    let name = card.name;
    if (tierNameTaken(name)) {
        if (onDuplicate === 'skip') return null;
        if (onDuplicate !== 'rename')
            throw new AppError('Vous avez déjà un tiers à ce nom. Choisissez de le renommer ou de ne rien créer.', 400);
        name = freeTierName(name);
    }
    const created: Tier = {
        publicId: createPublicId(),
        name,
        nature: card.nature,
        email: card.email,
        phone: card.phone,
        website: card.website,
        iban: card.iban,
        notes: card.notes,
        roles: [],
        person: null,
        company: null,
        organization: null,
        bank: null,
        donationEligible: card.donationEligible,
        isFamily: false,
        createdAt: new Date().toISOString(),
        updatedAt: null
    };
    demoDb().tiers.unshift(created);
    return created.publicId;
}

/**
 * Catégorie de même nom et type au même niveau du plan personnel, réutilisée ; sinon créée, suffixée « (2) » si le nom
 * est pris par un autre type (comme `ExchangeTemplates.MergeNodeAsync`).
 */
function mergeCategory(
    deps: DemoExchangeDeps,
    parent: Category | null,
    node: Pick<ExchangeCategoryNode, 'name' | 'type' | 'color' | 'icone' | 'spendingKind'>
): Category {
    const level = (parent ? (parent.children ?? []) : demoDb().categories).filter((category) => !category.isFamily);
    const key = node.name.trim().toLowerCase();
    const same = level.find((category) => category.name.trim().toLowerCase() === key && category.type === node.type);
    if (same) return same;
    const taken = new Set(level.map((category) => category.name.trim().toLowerCase()));
    let name = node.name.trim();
    if (taken.has(key)) {
        const free = Array.from({ length: 98 }, (_, i) => `${name} (${i + 2})`).find((candidate) => !taken.has(candidate.toLowerCase()));
        if (!free) throw new AppError('Vous avez déjà trop de catégories à ce nom.', 400);
        name = free;
    }
    return deps.createCategory({
        name,
        type: node.type,
        color: node.color,
        icone: node.icone,
        spendingKind: node.spendingKind,
        parentPublicId: parent?.publicId ?? null
    });
}

function acceptCategoryTemplate(entry: ExchangeEntry, deps: DemoExchangeDeps): string {
    const tree = entry.categoryTemplate;
    if (!tree) throw new AppError('Contenu de l’envoi introuvable.', 404);
    const root = mergeCategory(deps, null, tree);
    tree.children.forEach((child) => mergeCategory(deps, root, child));
    return root.publicId;
}

/** Début de la période en cours (lundi, 1er du mois, du trimestre, de l’année), comme l’API. */
function currentPeriodStart(periode: BudgetPeriode, today = new Date()): string {
    const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const y = today.getFullYear();
    const m = today.getMonth();
    if (periode === 'hebdomadaire') return ymd(new Date(y, m, today.getDate() - ((today.getDay() + 6) % 7)));
    if (periode === 'trimestriel') return ymd(new Date(y, Math.floor(m / 3) * 3, 1));
    if (periode === 'annuel') return ymd(new Date(y, 0, 1));
    return ymd(new Date(y, m, 1));
}

/** Budgets revus ligne à ligne : catégorie choisie par le destinataire, ou chemin du modèle repris. */
function acceptBudgetTemplate(entry: ExchangeEntry, body: unknown, deps: DemoExchangeDeps): string | null {
    const lines = entry.budgetLines;
    if (!lines?.length) throw new AppError('Contenu de l’envoi introuvable.', 404);
    const review = ((body ?? {}) as Record<string, unknown>).lines;
    if (!Array.isArray(review) || !review.length) throw new AppError('Revoyez les budgets du modèle avant de les accepter.', 400);
    if (review.length !== lines.length) throw new AppError('La revue ne correspond pas aux lignes du modèle.', 400);
    const personal = allCategories().filter((category) => !category.isFamily);
    const plan = lines.map((line, i) => {
        const choice = (review[i] ?? {}) as Record<string, unknown>;
        if (choice.skip === true) return null;
        const chosen = typeof choice.categoryPublicId === 'string' && choice.categoryPublicId ? choice.categoryPublicId : null;
        if (chosen) {
            const category = personal.find((item) => item.publicId === chosen);
            if (!category) throw new AppError('Catégorie introuvable.', 404);
            if (category.type !== 'depense' && category.type !== 'mixte')
                throw new AppError('Un budget ne peut être rattaché qu’à une catégorie de dépense ou mixte.', 400);
        } else if (line.categoryPath?.length && choice.createFromPath !== true) {
            throw new AppError(`Choisissez une catégorie pour le budget « ${line.name} », ou ne le créez pas.`, 400);
        }
        const limit = typeof choice.limitAmount === 'number' ? choice.limitAmount : line.limitAmount;
        if (!(limit > 0)) throw new AppError('Le montant doit être positif.', 400);
        return { line, chosen, limit, currency: typeof choice.currency === 'string' && choice.currency ? choice.currency : line.currency };
    });
    let first: string | null = null;
    plan.forEach((item) => {
        if (!item) return;
        let categoryPublicId = item.chosen;
        if (!categoryPublicId && item.line.categoryPath?.length) {
            let parent: Category | null = null;
            const type: CategoryType = item.line.categoryType ?? 'depense';
            item.line.categoryPath.forEach((name) => {
                parent = mergeCategory(deps, parent, { name, type, color: null, icone: null, spendingKind: null });
            });
            categoryPublicId = (parent as Category | null)?.publicId ?? null;
        }
        const created = deps.createBudget({
            name: item.line.name,
            limitAmount: item.limit,
            periode: item.line.periode,
            startDate: currentPeriodStart(item.line.periode),
            categoryPublicId,
            currency: item.currency as Budget['currency'],
            rollover: item.line.rollover
        });
        first ??= created.publicId;
    });
    return first;
}

/** Acceptation : la copie entre dans « Mes fichiers », « Tiers », les catégories ou les budgets ; refus et retrait ferment l’envoi. */
function close(exchangePublicId: string, action: 'accept' | 'refuse' | 'withdraw', body: unknown, deps: DemoExchangeDeps): ExchangeEntry {
    const entry = findEntry(exchangePublicId);
    const expected = action === 'withdraw' ? 'sent' : 'received';
    if (entry.direction !== expected) throw new AppError('Échange introuvable.', 404);
    if (!isOpen(entry)) throw new AppError('Cet envoi n’attend plus de réponse.', 400);
    const pairValid = !!person(entry.withUserPublicId)?.canExchange;
    if (action === 'accept' && entry.kind === 'tier') {
        if (!pairValid) throw new AppError('Échange introuvable.', 404);
        entry.copiedRefPublicId = acceptTier(entry, ((body ?? {}) as Record<string, unknown>).onDuplicate);
    } else if (action === 'accept' && entry.kind === 'categoryTemplate') {
        if (!pairValid) throw new AppError('Échange introuvable.', 404);
        entry.copiedRefPublicId = acceptCategoryTemplate(entry, deps);
    } else if (action === 'accept' && entry.kind === 'budgetTemplate') {
        if (!pairValid) throw new AppError('Échange introuvable.', 404);
        entry.copiedRefPublicId = acceptBudgetTemplate(entry, body, deps);
    } else if (action === 'accept') {
        if (!pairValid) throw new AppError('Échange introuvable.', 404);
        const blob = content(entry.publicId);
        const name = entry.file?.name ?? 'document';
        const copy = uploadDemoFile(new File([blob], name, { type: entry.file?.mimeType ?? blob.type }));
        entry.copiedRefPublicId = copy.publicId;
    }
    entry.status = action === 'accept' ? 'accepted' : action === 'refuse' ? 'refused' : 'withdrawn';
    entry.respondedAt = new Date().toISOString();
    return view(entry, pairValid);
}

/** `/api/exchanges` rejoué en mémoire (roadmap Échanges, phases 2 à 5). */
export function routeExchanges(method: string, path: string, query: URLSearchParams, body: unknown, deps: DemoExchangeDeps): Result {
    if (path !== '/api/exchanges' && !path.startsWith('/api/exchanges/')) return null;
    if (path === '/api/exchanges' && method === 'GET') return ok(thread(String(query.get('with') ?? ''), query));
    if (path === '/api/exchanges' && method === 'POST') return { status: 201, body: send(body) };
    if (path === '/api/exchanges/pending' && method === 'GET') return ok(pending());
    if (path === '/api/exchanges/summary' && method === 'GET') return ok(summary());
    const ackMatch = /^\/api\/exchanges\/([^/]+)\/ack$/.exec(path);
    if (ackMatch && method === 'PUT') return ok(ack(decodeURIComponent(ackMatch[1]), body));
    const actionMatch = /^\/api\/exchanges\/([^/]+)\/(accept|refuse|withdraw)$/.exec(path);
    if (actionMatch && method === 'POST')
        return ok(close(decodeURIComponent(actionMatch[1]), actionMatch[2] as 'accept' | 'refuse' | 'withdraw', body, deps));
    const contentMatch = /^\/api\/exchanges\/([^/]+)\/content$/.exec(path);
    if (contentMatch && method === 'GET') return ok(content(decodeURIComponent(contentMatch[1])));
    throw new AppError('Échange introuvable.', 404);
}
