import { getFriendDisplayName } from '@/features/friends/display-name';
import type { FileDto } from '@/features/files/types';
import { isCipher } from '@/features/vault/crypto';
import type { Category } from '@/features/categories/types';
import type { Budget, BudgetPeriode } from '@/features/budgets/types';
import type {
    ExchangeBudgetLine,
    ExchangeBudgetLineChoice,
    ExchangeEntry,
    ExchangePerson,
    ExchangeSummaryItem
} from '@/features/exchanges/types';

/** Nom affiché d’une personne du fil : surnom, sinon nom de profil. */
export function exchangePersonName(person: ExchangePerson): string {
    return getFriendDisplayName(
        {
            publicId: person.publicId,
            username: person.username,
            firstName: person.firstName,
            name: person.name,
            profilePicture: person.profilePicture
        },
        person.nickname
    );
}

/** Lien affiché : « ami », « foyer », les deux, ou aucun (fil en lecture seule). */
export function exchangeRelationKeys(person: ExchangePerson): ('friend' | 'household')[] {
    const keys: ('friend' | 'household')[] = [];
    if (person.isFriend) keys.push('friend');
    if (person.isHouseholdMember) keys.push('household');
    return keys;
}

/** Nombre d’éléments qui attendent ma réponse pour cette personne (pastille). */
export function exchangeBadgeCount(item: ExchangeSummaryItem | null | undefined): number {
    if (!item) return 0;
    return Math.max(0, item.pendingCount) + Math.max(0, item.repaymentsToConfirm);
}

/** Clé i18n du texte d’une entrée, selon sa nature et son sens. */
export function exchangeEntryMessageKey(entry: Pick<ExchangeEntry, 'kind' | 'direction'>): string {
    return `exchanges.entry.${entry.kind}.${entry.direction}`;
}

/** Fusionne une page du fil sans doublon, plus récent d’abord. */
export function mergeExchangeEntries(current: ExchangeEntry[], incoming: ExchangeEntry[]): ExchangeEntry[] {
    const byId = new Map(current.map((entry) => [entry.publicId, entry]));
    incoming.forEach((entry) => byId.set(entry.publicId, entry));
    return [...byId.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Fichier envoyable : en ligne et hors coffre (le serveur refuse les autres). */
export function isSendableFile(file: Pick<FileDto, 'encrypted' | 'contentLocation'>): boolean {
    return !file.encrypted && file.contentLocation !== 'local_only';
}

/** Fichier envoyable depuis cet écran : son nom, déchiffré, est lisible (Coffre fermé : le nom chiffré ne part pas). */
export function canSendFile(file: Pick<FileDto, 'encrypted' | 'contentLocation' | 'nameOriginal'>): boolean {
    return isSendableFile(file) && !isCipher(file.nameOriginal);
}

/**
 * Clé i18n du statut d’un envoi sorti de l’attente, selon le sens ; null pour un envoi en attente ou un signal. Une
 * fiche tiers ou un modèle accepté dit où il est arrivé, ou que rien n’a été créé (nom déjà pris, lignes ignorées).
 */
export function exchangeStatusKey(
    entry: Pick<ExchangeEntry, 'status' | 'direction'> & Partial<Pick<ExchangeEntry, 'kind' | 'copiedRefPublicId'>>
): string | null {
    if (entry.status === 'pending' || entry.status === 'sent') return null;
    if (entry.status === 'accepted' && entry.direction === 'received' && entry.kind === 'tier')
        return entry.copiedRefPublicId ? 'exchanges.status.accepted.receivedTier' : 'exchanges.status.accepted.receivedTierSkipped';
    if (entry.status === 'accepted' && entry.direction === 'received' && entry.kind === 'categoryTemplate')
        return 'exchanges.status.accepted.receivedCategoryTemplate';
    if (entry.status === 'accepted' && entry.direction === 'received' && entry.kind === 'budgetTemplate')
        return entry.copiedRefPublicId
            ? 'exchanges.status.accepted.receivedBudgetTemplate'
            : 'exchanges.status.accepted.receivedBudgetTemplateSkipped';
    if (entry.status === 'accepted' && entry.direction === 'received' && entry.kind && entry.kind in ACCEPTED_RECEIVED)
        return entry.copiedRefPublicId || entry.kind !== 'tags'
            ? `exchanges.status.accepted.${ACCEPTED_RECEIVED[entry.kind]}`
            : 'exchanges.status.accepted.receivedTagsSkipped';
    return `exchanges.status.${entry.status}.${entry.direction}`;
}

/** Statut « accepté » vu du destinataire, pour les natures de la phase 8 : où la copie est arrivée. */
const ACCEPTED_RECEIVED: Partial<Record<ExchangeEntry['kind'], string>> = {
    importTemplate: 'receivedImportTemplate',
    categorizationRules: 'receivedCategorizationRules',
    recurringExpense: 'receivedRecurringExpense',
    expenseShare: 'receivedExpenseShare',
    savingsGoal: 'receivedSavingsGoal',
    tags: 'receivedTags',
    contract: 'receivedContract'
};

/** Chemin d’une catégorie de modèle : « Logement › Loyer ». */
export function budgetLinePathLabel(path: string[] | null | undefined): string {
    return (path ?? []).join(' › ');
}

/**
 * Catégorie de mon plan personnel qui porte le même chemin (noms sans tenir compte de la casse, même type pour la
 * dernière) ; null si aucune. Le plan du foyer n’est pas proposé : un budget personnel n’y est pas rattaché.
 */
export function matchCategoryByPath(
    categories: Category[],
    path: string[] | null | undefined,
    type: Category['type'] | null | undefined
): string | null {
    if (!path?.length) return null;
    const same = (a: string, b: string) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();
    let level = categories.filter((category) => !category.isFamily);
    let found: Category | null = null;
    for (let i = 0; i < path.length; i++) {
        const last = i === path.length - 1;
        found = level.find((category) => same(category.name, path[i]!) && (!last || !type || category.type === type)) ?? null;
        if (!found) return null;
        level = found.children ?? [];
    }
    return found?.publicId ?? null;
}

/**
 * Revue proposée pour chaque ligne d’un modèle de budget : ma catégorie au même chemin si j’en ai une, sinon le chemin
 * du modèle à reprendre ; montant et devise du modèle.
 */
export function defaultBudgetLineChoices(lines: ExchangeBudgetLine[], categories: Category[]): ExchangeBudgetLineChoice[] {
    return lines.map((line) => {
        const match = matchCategoryByPath(categories, line.categoryPath, line.categoryType);
        return {
            skip: false,
            categoryPublicId: match,
            createFromPath: !match && !!line.categoryPath?.length,
            limitAmount: line.limitAmount,
            currency: line.currency
        };
    });
}

/**
 * Début de la période en cours, aligné sur le calendrier (lundi, 1er du mois, du trimestre, de l’année) :
 * même règle que l’API (`ExchangeTemplates.CurrentPeriodStart`) pour un budget reçu sans date de début.
 * @param periode Période du budget.
 * @param today Aujourd’hui (`YYYY-MM-DD`) dans le fuseau de l’utilisateur.
 */
export function budgetCurrentPeriodStart(periode: BudgetPeriode, today: string): string {
    const [y, m, d] = today.split('-').map(Number) as [number, number, number];
    const pad = (n: number) => String(n).padStart(2, '0');
    if (periode === 'hebdomadaire') {
        const date = new Date(Date.UTC(y, m - 1, d));
        date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
        return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
    }
    if (periode === 'trimestriel') return `${y}-${pad(Math.floor((m - 1) / 3) * 3 + 1)}-01`;
    if (periode === 'annuel') return `${y}-01-01`;
    return `${y}-${pad(m)}-01`;
}

/**
 * Budget personnel qui occupe déjà la place d’une ligne reçue (même catégorie, période et date de début) : l’API
 * refuserait toute l’acceptation (`BudgetRules.EnsureScopeAvailableAsync`). Une catégorie à créer depuis le chemin
 * n’a pas encore de budget.
 */
export function findBudgetConflict(
    budgets: Pick<Budget, 'publicId' | 'name' | 'categoryPublicId' | 'periode' | 'startDate' | 'isFamily'>[],
    line: { categoryPublicId: string | null; periode: BudgetPeriode; startDate: string }
): Pick<Budget, 'publicId' | 'name'> | null {
    return (
        budgets.find(
            (budget) =>
                !budget.isFamily &&
                (budget.categoryPublicId ?? null) === line.categoryPublicId &&
                budget.periode === line.periode &&
                budget.startDate.slice(0, 10) === line.startDate
        ) ?? null
    );
}

/** Limites d’un résultat d’outil côté API (`ExchangeObjects`) : 16 lignes, libellé 80, valeur 120 caractères. */
export const TOOL_RESULT_LIMITS = { lines: 16, label: 80, value: 120, title: 120 } as const;

function clip(text: string, max: number): string {
    const value = text.trim();
    return value.length <= max ? value : `${value.slice(0, max - 1).trimEnd()}…`;
}

/** Lignes d’un résultat d’outil ramenées aux limites de l’API (texte coupé avec « … », lignes vides retirées). */
export function clampToolLines(lines: { label: string; value: string }[]): { label: string; value: string }[] {
    return lines
        .filter((line) => line.label.trim())
        .slice(0, TOOL_RESULT_LIMITS.lines)
        .map((line) => ({ label: clip(line.label, TOOL_RESULT_LIMITS.label), value: clip(line.value ?? '', TOOL_RESULT_LIMITS.value) }));
}

/** Jour d’une entrée du fil (fuseau du navigateur), groupes du plus ancien au plus récent, comme une conversation. */
export function exchangeEntriesByDay(entries: ExchangeEntry[]): { day: string; entries: ExchangeEntry[] }[] {
    const groups: { day: string; entries: ExchangeEntry[] }[] = [];
    const ordered = [...entries].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    for (const entry of ordered) {
        const date = new Date(entry.createdAt);
        const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
        const last = groups[groups.length - 1];
        if (last && last.day === day) last.entries.push(entry);
        else groups.push({ day, entries: [entry] });
    }
    return groups;
}
