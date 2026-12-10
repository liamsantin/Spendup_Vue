/**
 * Accès d'urgence de la démo (phase 5). L'état tient sur `latestRequest` du proche ou du dossier confié : pas de table
 * séparée. Le délai est raccourci (une minute) et `POST .../advance` l'écoule tout de suite. Aucun step-up en démo.
 * La lecture d'un accès ouvert renvoie un extrait en clair, filtré par les parties choisies — pas le dossier de Sacha.
 * Phase 7 : la liste « premiers jours » cochée est gardée en mémoire (`legacyTasks`), cochée par Sacha seule ; la date
 * d'effacement suit la règle du serveur (douze mois après l'ouverture pour décès).
 */
import { demoDb } from '@/features/demo/db';
import type { DemoLegacyContact } from '@/features/demo/legacy-contacts';
import type {
    LegacyEntrusted,
    LegacyOpenedContent,
    LegacyRequestReason,
    LegacyRequestSummary,
    LegacyTask
} from '@/features/legacy/contacts';
import type { LegacyFirstDayKey } from '@/features/legacy/print/first-days';
import type { LegacyItem, LegacySection } from '@/features/legacy/types';
import { AppError } from '@/utils/errors/app-error';

type Result = { status: number; body: unknown };
const ok = (body: unknown): Result => ({ status: 200, body });
const noContent = (): Result => ({ status: 204, body: undefined });
/** Déclaration de fonction (pas une flèche) : TypeScript ne restreint les types qu'après un appel `never` déclaré ainsi. */
function fail(message: string, status: number, code?: string): never {
    throw new AppError(message, status, code);
}

/** Délai d'attente simulé, quelle que soit la durée choisie par le propriétaire. */
export const DEMO_ACCESS_WAIT_MS = 60_000;
const COOLDOWN_MS = 30 * 86_400_000;
const REASONS = new Set<LegacyRequestReason>(['death', 'incapacity']);
/** Mêmes clés que `LegacyTaskKey` côté API. */
const TASK_KEYS = new Set<LegacyFirstDayKey>([
    'testament',
    'announce',
    'heirCertificate',
    'repudiation',
    'noDisposal',
    'banks',
    'avs',
    'pension',
    'insurance',
    'lease',
    'contracts',
    'forgottenAssets'
]);

function nowIso(): string {
    return new Date().toISOString();
}

function blocking(request: LegacyRequestSummary | null | undefined): boolean {
    return request?.status === 'pending' || request?.status === 'opened';
}

function cooledDown(request: LegacyRequestSummary | null | undefined): boolean {
    return request?.status === 'refused' && !!request.blockedUntil && new Date(request.blockedUntil).getTime() > Date.now();
}

function reasonOf(input: Record<string, unknown>): LegacyRequestReason {
    const reason = input.reason;
    if (reason !== 'death' && reason !== 'incapacity') fail('Motif de demande inconnu.', 400);
    return reason;
}

function allowed(entry: { mayRequestDeath: boolean; mayRequestIncapacity: boolean }, reason: LegacyRequestReason): boolean {
    return reason === 'death' ? entry.mayRequestDeath : entry.mayRequestIncapacity;
}

function summary(
    reason: LegacyRequestReason,
    status: LegacyRequestSummary['status'],
    extra: Partial<LegacyRequestSummary> = {}
): LegacyRequestSummary {
    const now = nowIso();
    return {
        publicId: globalThis.crypto.randomUUID(),
        reason,
        status,
        requestedAt: now,
        notifiedAt: now,
        opensAt: null,
        decidedAt: status === 'pending' ? null : now,
        openedAt: status === 'opened' ? now : null,
        blockedUntil: null,
        ...extra
    };
}

function findContact(publicId: string): DemoLegacyContact {
    return demoDb().legacyContacts.find((c) => c.publicId === publicId) ?? fail('Proche introuvable.', 404);
}

function findEntrusted(publicId: string): LegacyEntrusted {
    return demoDb().legacyEntrusted.find((e) => e.publicId === publicId) ?? fail('Dossier introuvable.', 404);
}

function findOwnerRequest(requestPublicId: string): DemoLegacyContact {
    return demoDb().legacyContacts.find((c) => c.latestRequest?.publicId === requestPublicId) ?? fail('Demande introuvable.', 404);
}

function sampleItems(stamp: string): LegacyItem[] {
    return [
        {
            publicId: 'demo-access-essentiel',
            section: 'essentials',
            title: 'Classeur bleu',
            body: 'Dans le bureau, tiroir du haut.',
            location: 'Bureau',
            sortOrder: 0,
            createdAt: stamp,
            updatedAt: null
        },
        {
            publicId: 'demo-access-testament',
            section: 'originals',
            title: 'Testament',
            body: 'Copie scannée dans la bibliothèque.',
            location: 'Étude du notaire, à Lausanne',
            entityType: 'file',
            entityPublicId: 'demo-file-testament',
            snapshot: JSON.stringify({ v: 1, name: 'testament-copie.pdf', details: { documentDate: '2024-03-12' } }),
            snapshotAt: stamp,
            sortOrder: 0,
            createdAt: stamp,
            updatedAt: null
        },
        {
            publicId: 'demo-access-dette',
            section: 'debts',
            title: 'Prêt immobilier',
            body: null,
            location: 'Dossier de la banque',
            sortOrder: 0,
            createdAt: stamp,
            updatedAt: null
        }
    ];
}

function requestAccess(publicId: string, input: Record<string, unknown>): Result {
    const entry = findEntrusted(publicId);
    if (entry.status !== 'accepted' || !entry.sealed) fail('La clé du dossier n’est pas encore scellée pour ce proche.', 400);
    const reason = reasonOf(input);
    if (!allowed(entry, reason)) fail('Ce proche ne peut pas demander l’accès pour ce motif.', 400);
    if (blocking(entry.latestRequest)) fail('Une demande ou un accès est déjà en cours pour ce proche.', 409, 'CONFLICT');
    if (cooledDown(entry.latestRequest)) fail('Une nouvelle demande n’est pas encore possible.', 400);
    const opensAt = new Date(Date.now() + DEMO_ACCESS_WAIT_MS).toISOString();
    entry.latestRequest = summary(reason, 'pending', { opensAt, decidedAt: null, openedAt: null });
    return ok(entry.latestRequest);
}

function cancelAccess(publicId: string): Result {
    const entry = findEntrusted(publicId);
    if (entry.latestRequest?.status !== 'pending') fail('Aucune demande en cours.', 404);
    entry.latestRequest = { ...entry.latestRequest, status: 'cancelled', decidedAt: nowIso() };
    return noContent();
}

function advance(publicId: string): Result {
    const entry = findEntrusted(publicId);
    const request = entry.latestRequest;
    if (request?.status !== 'pending' || !request.opensAt) fail('Aucune demande en cours.', 404);
    const now = nowIso();
    entry.latestRequest = { ...request, status: 'opened', opensAt: now, decidedAt: now, openedAt: request.openedAt ?? now };
    return ok(entry.latestRequest);
}

function content(publicId: string): Result {
    const entry = findEntrusted(publicId);
    const request = entry.latestRequest;
    if (request?.status !== 'opened') fail('Cet accès n’est pas ouvert.', 404);
    if (!entry.sealed) fail('La clé n’est plus scellée : le propriétaire doit rouvrir son dossier pour la préparer.', 409, 'CONFLICT');
    const stamp = request.openedAt ?? nowIso();
    const sections = entry.sections;
    const body: LegacyOpenedContent = {
        requestPublicId: request.publicId,
        contactPublicId: entry.publicId,
        dossierPublicId: 'demo-entrusted-dossier',
        ownerName: entry.ownerName,
        reason: request.reason,
        openedAt: stamp,
        sections: [...sections],
        dkWrappedContact: 'demo',
        intro: sections.includes('essentials') ? 'Le classeur bleu est dans le bureau.' : null,
        items: sampleItems(stamp).filter((item) => sections.includes(item.section as LegacySection)),
        erasesAt: request.reason === 'death' ? erasesAt(stamp) : null
    };
    return ok(body);
}

/** Douze mois après la première ouverture (règle D9 du serveur). */
function erasesAt(openedAt: string): string {
    const date = new Date(openedAt);
    date.setUTCMonth(date.getUTCMonth() + 12);
    return date.toISOString();
}

function openedForDeath(publicId: string): LegacyEntrusted {
    const entry = findEntrusted(publicId);
    if (entry.latestRequest?.status !== 'opened') fail('Cet accès n’est pas ouvert.', 404);
    if (entry.latestRequest.reason !== 'death') fail('La liste « premiers jours » n’existe que pour un dossier ouvert pour décès.', 400);
    return entry;
}

function taskStore(): Record<string, LegacyTask[]> {
    const db = demoDb();
    db.legacyTasks ??= {};
    return db.legacyTasks;
}

function tasksOf(publicId: string): LegacyTask[] {
    return [...(taskStore()[publicId] ?? [])];
}

function setTask(publicId: string, task: string, input: Record<string, unknown>): Result {
    openedForDeath(publicId);
    if (!TASK_KEYS.has(task as LegacyFirstDayKey)) fail('Ligne de la liste « premiers jours » inconnue.', 400);
    const key = task as LegacyFirstDayKey;
    const current = tasksOf(publicId);
    const done = input.done === true;
    const exists = current.some((t) => t.task === key);
    let next = current;
    if (done && !exists) next = [...current, { task: key, doneAt: nowIso(), doneBy: 'Sacha', doneByMe: true }];
    if (!done && exists) next = current.filter((t) => t.task !== key);
    taskStore()[publicId] = next;
    return ok(next);
}

function openAccess(publicId: string, input: Record<string, unknown>): Result {
    const contact = findContact(publicId);
    if (contact.status !== 'accepted' || !contact.sealed) fail('La clé du dossier n’est pas encore scellée pour ce proche.', 400);
    const reason = reasonOf(input);
    if (!REASONS.has(reason) || !allowed(contact, reason)) fail('Ce proche ne peut pas demander l’accès pour ce motif.', 400);
    if (contact.latestRequest?.status === 'opened') fail('Une demande ou un accès est déjà en cours pour ce proche.', 409, 'CONFLICT');
    const now = nowIso();
    if (contact.latestRequest?.status === 'pending') {
        contact.latestRequest = {
            ...contact.latestRequest,
            status: 'opened',
            reason,
            decidedAt: now,
            openedAt: contact.latestRequest.openedAt ?? now
        };
    } else {
        contact.latestRequest = summary(reason, 'opened', { opensAt: now });
    }
    return ok(contact.latestRequest);
}

function refuse(requestPublicId: string): Result {
    const contact = findOwnerRequest(requestPublicId);
    const request = contact.latestRequest!;
    if (request.status !== 'pending') fail('Cette demande ne peut pas être refusée.', 400);
    const now = nowIso();
    contact.latestRequest = {
        ...request,
        status: 'refused',
        decidedAt: now,
        blockedUntil: new Date(Date.now() + COOLDOWN_MS).toISOString()
    };
    return ok(contact.latestRequest);
}

function revoke(requestPublicId: string): Result {
    const contact = findOwnerRequest(requestPublicId);
    const request = contact.latestRequest!;
    if (request.status !== 'opened') fail('Cet accès ne peut pas être retiré.', 400);
    contact.latestRequest = { ...request, status: 'revoked', decidedAt: nowIso() };
    return ok(contact.latestRequest);
}

function close(requestPublicId: string): Result {
    const contact = findOwnerRequest(requestPublicId);
    const request = contact.latestRequest!;
    if (request.status !== 'opened' || request.reason !== 'incapacity')
        fail('Seul un accès ouvert pour incapacité peut être refermé.', 400);
    contact.latestRequest = { ...request, status: 'closed', decidedAt: nowIso() };
    return ok(contact.latestRequest);
}

function reopen(requestPublicId: string): Result {
    const contact = findOwnerRequest(requestPublicId);
    const request = contact.latestRequest!;
    if (request.status !== 'closed' || request.reason !== 'incapacity')
        fail('Seul un accès refermé pour incapacité peut être rouvert.', 400);
    if (
        demoDb().legacyContacts.some(
            (c) => c.publicId === contact.publicId && blocking(c.latestRequest) && c.latestRequest?.publicId !== request.publicId
        )
    ) {
        fail('Une demande ou un accès est déjà en cours pour ce proche.', 409, 'CONFLICT');
    }
    contact.latestRequest = { ...request, status: 'opened', decidedAt: nowIso() };
    return ok(contact.latestRequest);
}

/**
 * Routes d'accès d'urgence. `null` si le chemin n'est pas le sien (le routeur du dossier répond alors 404).
 * `advance` n'existe que dans la démo.
 */
export function routeLegacyAccess(method: string, rest: string[], input: Record<string, unknown>): Result | null {
    if (rest[0] === 'contacts' && rest.length === 3 && rest[2] === 'open' && method === 'POST') return openAccess(rest[1], input);
    if (rest[0] === 'requests' && rest.length === 3 && method === 'POST') {
        if (rest[2] === 'refuse') return refuse(rest[1]);
        if (rest[2] === 'revoke') return revoke(rest[1]);
        if (rest[2] === 'close') return close(rest[1]);
        if (rest[2] === 'reopen') return reopen(rest[1]);
    }
    if (rest[0] === 'entrusted' && rest.length === 3 && method === 'POST') {
        if (rest[2] === 'request') return requestAccess(rest[1], input);
        if (rest[2] === 'cancel') return cancelAccess(rest[1]);
        if (rest[2] === 'advance') return advance(rest[1]);
    }
    if (rest[0] === 'entrusted' && rest.length === 3 && rest[2] === 'content' && method === 'GET') return content(rest[1]);
    if (rest[0] === 'entrusted' && rest[2] === 'tasks') {
        if (rest.length === 3 && method === 'GET') {
            openedForDeath(rest[1]);
            return ok(tasksOf(rest[1]));
        }
        if (rest.length === 4 && method === 'PUT') return setTask(rest[1], rest[3], input);
    }
    return null;
}
