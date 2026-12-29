/**
 * Import de données en démo (`/api/data-imports`), et ses modèles (`/api/import-templates`, `kind=data`). Chaque
 * opération passe par la route de son écran : l'import ne peut rien créer que l'utilisateur ne puisse créer lui-même.
 */
import {
    DATA_IMPORT_MAX_OPERATIONS,
    DATA_IMPORT_PAGE_SIZE,
    DATA_TEMPLATE_NAME_MAX,
    type CreateDataImportResult,
    type DataImport,
    type DataImportOperation,
    type DataImportTemplate,
    type RevertDataImportResult
} from '@/features/data-imports/api';
import { ELEMENT_TYPES, isDataType, type ElementType } from '@/features/data-imports/types';
import { createPublicId, demoDb, type DemoDb } from '@/features/demo/db';
import { demoSnapshot } from '@/features/demo/undo';
import { AppError } from '@/utils/errors/app-error';

type DemoResult = { status: number; body: unknown } | null;
/** Appel d'une autre route de la démo. */
type Request = (method: string, url: string, body?: unknown) => unknown;

/** Opération faite, et de quoi la défaire. */
interface JournalEntry {
    type: ElementType;
    publicId: string;
    name: string;
    created: boolean;
    previous: object | null;
    /** Date de modification laissée par l'import : une autre date signale un changement fait depuis. */
    updatedAt: string | null;
}

export interface DemoDataImport {
    import: Omit<DataImport, 'statements' | 'revertableUntil'>;
    journal: JournalEntry[];
}

/** Mêmes limites que l'API. */
const REVERTABLE_DAYS = 90;
const PENDING_PREFIX = 'ref:';

const ROUTES: Readonly<Record<ElementType, string>> = {
    category: '/api/categories',
    tag: '/api/tags',
    account: '/api/accounts',
    tier: '/api/tiers',
    paymentMethod: '/api/payment-methods',
    rule: '/api/categorization-rules',
    recurringExpense: '/api/recurring-expenses',
    recurringIncome: '/api/recurring-incomes',
    budget: '/api/budgets',
    goal: '/api/savings-goals'
};

type Element = { publicId: string; name?: string | null; label?: string | null; updatedAt?: string | null };

function elementsOf(db: DemoDb, type: ElementType): readonly Element[] {
    switch (type) {
        case 'category':
            return db.categories.flatMap((root) => [root, ...root.children]);
        case 'tag':
            return db.tags;
        case 'account':
            return db.accounts;
        case 'tier':
            return db.tiers;
        case 'paymentMethod':
            return db.paymentMethods;
        case 'rule':
            return db.categorizationRules;
        case 'recurringExpense':
            return db.recurringExpenses;
        case 'recurringIncome':
            return db.recurringIncomes;
        case 'budget':
            return db.budgets;
        default:
            return db.goals;
    }
}

function refuse(message: string, status = 400): never {
    throw new AppError(message, status);
}

/** Remplace `ref:<ref>` par l'élément créé, dans les seuls champs qui désignent un élément. */
function resolveReferences(value: unknown, created: ReadonlyMap<string, string>, key = ''): unknown {
    if (Array.isArray(value)) return value.map((item) => resolveReferences(item, created, key));
    if (value && typeof value === 'object') {
        return Object.fromEntries(Object.entries(value).map(([name, item]) => [name, resolveReferences(item, created, name)]));
    }
    if (typeof value !== 'string' || !/publicids?$/i.test(key) || !value.startsWith(PENDING_PREFIX)) return value;
    return created.get(value.slice(PENDING_PREFIX.length)) ?? refuse('Un élément cité n’a pas été créé.');
}

function apply(operation: DataImportOperation, created: Map<string, string>, request: Request): JournalEntry {
    const { type, ref, publicId, previous } = operation;
    const route = ROUTES[type] ?? refuse('Type d’élément inconnu.');
    const payload = resolveReferences(operation.payload, created);
    const element = (
        publicId ? request('PUT', `${route}/${encodeURIComponent(publicId)}`, payload) : request('POST', route, payload)
    ) as Element;
    if (ref) created.set(ref, element.publicId);
    return {
        type,
        publicId: element.publicId,
        name: element.name ?? element.label ?? '',
        created: !publicId,
        previous: (resolveReferences(previous ?? null, created) as object | null) ?? null,
        updatedAt: element.updatedAt ?? null
    };
}

/** Tout ou rien : au premier refus, la démo revient à son état d'avant. */
function allOrNothing<Result>(run: () => Result): Result {
    const before = demoSnapshot();
    try {
        return run();
    } catch (error: unknown) {
        Object.assign(demoDb(), before);
        throw error;
    }
}

function create(body: { fileName?: string; operations?: DataImportOperation[] } | null, request: Request): CreateDataImportResult {
    const operations = body?.operations ?? [];
    if (operations.length > DATA_IMPORT_MAX_OPERATIONS) refuse(`Un import compte au plus ${DATA_IMPORT_MAX_OPERATIONS} éléments.`);
    const created = new Map<string, string>();
    const journal = allOrNothing(() =>
        operations.map((operation, index) => {
            try {
                return apply(operation, created, request);
            } catch (error: unknown) {
                const { message, status, code } = AppError.fromUnknown(error);
                throw new AppError(message, status, code, { operation: index });
            }
        })
    );
    const item: DemoDataImport = {
        import: {
            publicId: createPublicId(),
            fileName: (body?.fileName ?? '').trim().slice(0, 255) || 'import',
            status: 'valide',
            elements: ELEMENT_TYPES.flatMap((type) => {
                const entries = journal.filter((entry) => entry.type === type);
                const added = entries.filter((entry) => entry.created).length;
                return entries.length ? [{ type, created: added, updated: entries.length - added }] : [];
            }),
            createdAt: new Date().toISOString(),
            revertedAt: null
        },
        journal
    };
    demoDb().dataImports.unshift(item);
    return { import: toResponse(item), created: [...created].map(([ref, publicId]) => ({ ref, publicId })) };
}

function statementsOf(publicId: string) {
    return demoDb()
        .imports.filter((job) => job.dataImportPublicId === publicId)
        .reverse();
}

function toResponse(item: DemoDataImport): DataImport {
    const until = new Date(item.import.createdAt);
    until.setUTCDate(until.getUTCDate() + REVERTABLE_DAYS);
    return {
        ...item.import,
        statements: statementsOf(item.import.publicId).map((job) => ({
            publicId: job.import.publicId,
            accountPublicId: job.import.accountPublicId,
            accountName: job.import.accountName,
            status: job.import.status,
            transactions: job.import.validatedAt ? job.import.counts.validated : 0
        })),
        revertableUntil: item.import.status === 'valide' && until.getTime() > Date.now() ? until.toISOString() : null
    };
}

function find(publicId: string): DemoDataImport {
    return demoDb().dataImports.find((item) => item.import.publicId === publicId) ?? refuse('Import introuvable.', 404);
}

/** Ce qui cite un élément sans le retenir : l'historique, et ce qui disparaît avec lui. */
const LOOSE = new Set([
    'imports',
    'importFiles',
    'importTemplates',
    'dataImports',
    'dataTemplates',
    'notifications',
    'expenseDues',
    'incomeDues',
    'aliases',
    'fileBlobs'
]);

/** Compte combien de fois chaque identifiant apparaît dans `value`, lui-même compris. */
function countIds(value: unknown, counts: Map<string, number>, step: 1 | -1): void {
    const add = (id: unknown) => {
        if (typeof id === 'string') counts.set(id, (counts.get(id) ?? 0) + step);
    };
    if (Array.isArray(value)) value.forEach((item) => countIds(item, counts, step));
    else if (value && typeof value === 'object') {
        for (const [key, item] of Object.entries(value)) {
            if (/publicid$/i.test(key)) add(item);
            else if (/publicids$/i.test(key) && Array.isArray(item)) item.forEach(add);
            else countIds(item, counts, step);
        }
    }
}

function revert(item: DemoDataImport, unlockPeriod: boolean, request: Request): RevertDataImportResult {
    if (item.import.status === 'annule') refuse('Cet import est déjà annulé.', 409);
    if (!toResponse(item).revertableUntil) refuse(`Un import s’annule dans les ${REVERTABLE_DAYS} jours.`, 409);
    return allOrNothing(() => {
        for (const job of statementsOf(item.import.publicId)) {
            const url = `/api/imports/${job.import.publicId}`;
            if (job.import.status === 'valide') request('POST', `${url}/revert${unlockPeriod ? '?unlockPeriod=true' : ''}`);
            else if (job.import.status !== 'annule') request('POST', `${url}/cancel`);
        }

        const db = demoDb();
        const ids = new Map<string, number>();
        for (const [key, value] of Object.entries(db)) if (!LOOSE.has(key)) countIds(value, ids, 1);
        const removed: RevertDataImportResult['removed'] = [];
        const restored: RevertDataImportResult['restored'] = [];
        const kept: RevertDataImportResult['kept'] = [];
        for (const { type, publicId, created, previous, updatedAt } of [...item.journal].reverse()) {
            const element = elementsOf(db, type).find((candidate) => candidate.publicId === publicId);
            if (!element) continue;
            const name = element.name ?? element.label ?? '';
            const url = `${ROUTES[type]}/${encodeURIComponent(publicId)}`;
            if ((element.updatedAt ?? null) !== updatedAt || (!created && !previous)) {
                kept.push({ type, publicId, name, reason: 'modified' });
            } else if (!created) {
                request('PUT', url, previous);
                restored.push({ type, publicId });
            } else if ((ids.get(publicId) ?? 0) > 1) {
                kept.push({ type, publicId, name, reason: 'used' });
            } else {
                request('DELETE', url);
                countIds(element, ids, -1);
                removed.push({ type, publicId });
            }
        }
        // La base a pu être remplacée par une route : l'historique est repris par son identifiant.
        const saved = find(item.import.publicId);
        saved.import.status = 'annule';
        saved.import.revertedAt = new Date().toISOString();
        return { import: toResponse(saved), removed, restored, kept };
    });
}

// ---- Modèles ----------------------------------------------------------------------------------

function templateName(raw: unknown, excluded: string | null = null): string {
    const name = typeof raw === 'string' ? raw.trim() : '';
    if (!name) refuse('Le nom du modèle est requis.');
    if (name.length > DATA_TEMPLATE_NAME_MAX) refuse(`Le nom du modèle ne peut pas dépasser ${DATA_TEMPLATE_NAME_MAX} caractères.`);
    const same = (item: DataImportTemplate) => item.publicId !== excluded && item.name.toLowerCase() === name.toLowerCase();
    if (demoDb().dataTemplates.some(same)) refuse('Un modèle porte déjà ce nom.', 409);
    return name;
}

/** Corps tel qu'une API le reçoit : détaché des objets de l'écran. */
function received(body: unknown): object {
    return JSON.parse(JSON.stringify(body ?? {}));
}

function routeTemplates(method: string, path: string, query: URLSearchParams, body: unknown): DemoResult {
    const db = demoDb();
    if (path === '/api/import-templates') {
        if (method === 'GET' && query.get('kind') === 'data') {
            const items = [...db.dataTemplates].sort((a, b) => a.name.localeCompare(b.name));
            return { status: 200, body: { items, totalCount: items.length } };
        }
        const request = received(body) as { kind?: string; name?: string; dataType?: unknown; dataMapping?: unknown };
        if (method !== 'POST' || request.kind !== 'data') return null;
        if (!isDataType(request.dataType)) refuse('Type de données inconnu.');
        const now = new Date().toISOString();
        const template: DataImportTemplate = {
            publicId: createPublicId(),
            name: templateName(request.name),
            isActive: true,
            dataType: request.dataType,
            dataMapping: request.dataMapping,
            createdAt: now,
            updatedAt: null
        };
        db.dataTemplates.push(template);
        return { status: 200, body: template };
    }
    const publicId = path.split('/')[3];
    const template = db.dataTemplates.find((item) => item.publicId === publicId);
    if (!template) return null;
    if (method === 'GET') return { status: 200, body: template };
    if (method === 'PUT') {
        const request = received(body) as Partial<DataImportTemplate>;
        Object.assign(template, {
            name: templateName(request.name, template.publicId),
            isActive: !!request.isActive,
            dataMapping: request.dataMapping,
            updatedAt: new Date().toISOString()
        });
        return { status: 200, body: template };
    }
    if (method !== 'DELETE') return null;
    db.dataTemplates = db.dataTemplates.filter((item) => item !== template);
    return { status: 204, body: undefined };
}

/** `null` si le chemin n'est pas concerné. */
export function routeDataImports(method: string, path: string, query: URLSearchParams, body: unknown, request: Request): DemoResult {
    if (path.startsWith('/api/import-templates')) return routeTemplates(method, path, query, body);
    if (path !== '/api/data-imports' && !path.startsWith('/api/data-imports/')) return null;
    const db = demoDb();
    if (path === '/api/data-imports') {
        if (method === 'POST') return { status: 200, body: create(body as Parameters<typeof create>[0], request) };
        if (method !== 'GET') return null;
        const page = Math.max(1, Number(query.get('page')) || 1);
        const pageSize = Math.min(100, Math.max(1, Number(query.get('pageSize')) || DATA_IMPORT_PAGE_SIZE));
        const items = db.dataImports.slice((page - 1) * pageSize, page * pageSize).map(toResponse);
        return { status: 200, body: { items, page, pageSize, totalCount: db.dataImports.length } };
    }
    const [, , , publicId, action] = path.split('/');
    const item = find(publicId);
    if (action === 'revert' && method === 'POST') {
        return { status: 200, body: revert(item, query.get('unlockPeriod') === 'true', request) };
    }
    if (action || method !== 'DELETE') return null;
    db.dataImports = db.dataImports.filter((candidate) => candidate !== item);
    return { status: 204, body: undefined };
}
