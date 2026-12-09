/**
 * Dossier pour les proches de la démo : celui de Sacha, accordé au foyer de démo (Marc, Chloé). Toutes les routes de
 * `/api/legacy` sont simulées avec les mêmes règles que l'API (un dossier par compte, `publicId` GUID choisi par le
 * client, 409 si pris, parties connues, 500 éléments au plus, ordre exact d'une partie ; phase 2 : lien vers une entité,
 * copie datée par le serveur quand elle change, 409 si l'entité est déjà liée, revue et période du rappel). En démo, le
 * module passe par un codec identité : les textes sont en clair, donc les limites portent sur le texte et non sur un
 * chiffré `enc:d1:`.
 */
import { demoDb } from '@/features/demo/db';
import { routeLegacyAccess } from '@/features/demo/legacy-access';
import { clearDemoLegacyContacts, routeLegacyContacts } from '@/features/demo/legacy-contacts';
import {
    isLegacyEntityType,
    LEGACY_BODY_MAX,
    LEGACY_INTRO_MAX,
    LEGACY_ITEMS_MAX,
    LEGACY_LOCATION_MAX,
    LEGACY_TITLE_MAX
} from '@/features/legacy/payload';
import { isLegacySection, sortLegacyItems } from '@/features/legacy/sections';
import { LEGACY_SNAPSHOT_MAX } from '@/features/legacy/snapshot';
import {
    LEGACY_INACTIVITY_MONTHS,
    LEGACY_REVIEW_MONTHS,
    type LegacyDossier,
    type LegacyEntityType,
    type LegacyItem,
    type LegacySection
} from '@/features/legacy/types';
import { isValidPublicId } from '@/features/vault/public-id';
import { AppError } from '@/utils/errors/app-error';

export { seedDemoLegacyDossier } from '@/features/demo/legacy-seed';

type Result = { status: number; body: unknown };
const ok = (body: unknown): Result => ({ status: 200, body });
const noContent = (): Result => ({ status: 204, body: undefined });
const fail = (message: string, status: number, code?: string): never => {
    throw new AppError(message, status, code);
};

const WRAPPED_MAX = 512;
const BASE64URL = /^[A-Za-z0-9_-]+$/;
const ENTITY_PUBLIC_ID = /^[A-Za-z0-9-]{1,36}$/;
const DEFAULT_REVIEW_MONTHS = 12;

function db() {
    return demoDb();
}

function requireDossier(): LegacyDossier {
    return db().legacyDossier ?? fail('Dossier introuvable.', 404);
}

function stamp(): string {
    return new Date().toISOString();
}

/** (`reviewedAt` ?? `createdAt`) + `reviewMonths` mois, comme l'API ; `null` sans période. */
export function legacyReviewDueAt(dossier: Pick<LegacyDossier, 'createdAt' | 'reviewedAt' | 'reviewMonths'>): string | null {
    if (dossier.reviewMonths == null) return null;
    const from = new Date(dossier.reviewedAt ?? dossier.createdAt);
    if (Number.isNaN(from.getTime())) return null;
    const due = new Date(from);
    due.setUTCMonth(due.getUTCMonth() + dossier.reviewMonths);
    // Fin de mois : le 31 + 1 mois retombe sur le dernier jour du mois visé, pas sur le mois suivant.
    if (due.getUTCDate() !== from.getUTCDate()) due.setUTCDate(0);
    return due.toISOString();
}

function view(dossier: LegacyDossier): LegacyDossier {
    return {
        ...dossier,
        reviewedAt: dossier.reviewedAt ?? null,
        reviewMonths: dossier.reviewMonths ?? null,
        reviewDueAt: legacyReviewDueAt(dossier),
        inactivityMonths: dossier.inactivityMonths ?? null,
        items: sortLegacyItems(dossier.items).map(itemView)
    };
}

function itemView(item: LegacyItem): LegacyItem {
    return {
        ...item,
        entityType: item.entityType ?? null,
        entityPublicId: item.entityPublicId ?? null,
        snapshot: item.snapshot ?? null,
        snapshotAt: item.snapshotAt ?? null
    };
}

function text(value: unknown, field: string, max: number, required = false): string | null {
    if (value == null || value === '') {
        if (required) fail(`Le champ ${field} est obligatoire.`, 400);
        return null;
    }
    if (typeof value !== 'string') return fail(`Le champ ${field} est invalide.`, 400);
    if (required && !value.trim()) fail(`Le champ ${field} est obligatoire.`, 400);
    if (value.length > max) fail(`Le champ ${field} dépasse ${max} caractères.`, 400);
    return value;
}

function publicIdOf(value: unknown): string {
    if (typeof value !== 'string' || !isValidPublicId(value)) fail('Identifiant public invalide.', 400);
    return value as string;
}

function sectionOf(value: unknown): LegacySection {
    if (!isLegacySection(value)) fail('Partie inconnue.', 400);
    return value as LegacySection;
}

function publicIdTaken(publicId: string): boolean {
    const current = db().legacyDossier;
    return current != null && (current.publicId === publicId || current.items.some((item) => item.publicId === publicId));
}

function nextSortOrder(dossier: LegacyDossier, section: LegacySection): number {
    return dossier.items.filter((item) => item.section === section).reduce((max, item) => Math.max(max, item.sortOrder), 0) + 1;
}

function createDossier(input: Record<string, unknown>): Result {
    const publicId = publicIdOf(input.publicId);
    const wrapped = input.dkWrappedOwner;
    if (typeof wrapped !== 'string' || !wrapped || wrapped.length > WRAPPED_MAX || !BASE64URL.test(wrapped)) {
        fail('Clé du dossier invalide.', 400);
    }
    if (db().legacyDossier) fail('Un dossier existe déjà.', 409, 'CONFLICT');
    const intro = text(input.intro, 'intro', LEGACY_INTRO_MAX);
    const dossier: LegacyDossier = {
        publicId,
        dkWrappedOwner: wrapped as string,
        intro,
        items: [],
        createdAt: stamp(),
        updatedAt: null,
        reviewedAt: null,
        reviewMonths: DEFAULT_REVIEW_MONTHS
    };
    db().legacyDossier = dossier;
    return ok(view(dossier));
}

function updateDossier(input: Record<string, unknown>): Result {
    const dossier = requireDossier();
    dossier.intro = text(input.intro, 'intro', LEGACY_INTRO_MAX);
    dossier.updatedAt = stamp();
    return ok(view(dossier));
}

/** Lien vers une entité : les deux champs ensemble, nature connue, identifiant conforme ; copie seulement avec un lien. */
function linkFields(input: Record<string, unknown>): {
    entityType: LegacyEntityType | null;
    entityPublicId: string | null;
    snapshot: string | null;
} {
    const type = input.entityType ?? null;
    const rawId = typeof input.entityPublicId === 'string' ? input.entityPublicId.trim() : input.entityPublicId;
    const id = rawId === '' ? null : (rawId ?? null);
    if ((type == null) !== (id == null)) fail('Le lien demande une nature et un identifiant.', 400);
    const snapshot = text(input.snapshot, 'snapshot', LEGACY_SNAPSHOT_MAX);
    if (type == null) {
        if (snapshot != null) fail('Une copie demande une entité liée.', 400);
        return { entityType: null, entityPublicId: null, snapshot: null };
    }
    if (!isLegacyEntityType(type)) fail('Nature d’entité inconnue.', 400);
    if (typeof id !== 'string' || !ENTITY_PUBLIC_ID.test(id)) fail('Identifiant d’entité invalide.', 400);
    return { entityType: type as LegacyEntityType, entityPublicId: id as string, snapshot };
}

function itemFields(input: Record<string, unknown>) {
    return {
        section: sectionOf(input.section),
        title: text(input.title, 'title', LEGACY_TITLE_MAX, true) as string,
        body: text(input.body, 'body', LEGACY_BODY_MAX),
        location: text(input.location, 'location', LEGACY_LOCATION_MAX),
        ...linkFields(input)
    };
}

/** 409 si un autre élément du dossier lie déjà cette entité. */
function assertLinkFree(dossier: LegacyDossier, fields: ReturnType<typeof itemFields>, exceptPublicId?: string): void {
    if (!fields.entityType) return;
    const taken = dossier.items.some(
        (item) => item.publicId !== exceptPublicId && item.entityType === fields.entityType && item.entityPublicId === fields.entityPublicId
    );
    if (taken) fail('Cette entité est déjà liée à un autre élément du dossier.', 409, 'CONFLICT');
}

/** Date de la copie : maintenant si elle change, inchangée sinon, `null` sans copie. */
function snapshotAtOf(previous: Pick<LegacyItem, 'snapshot' | 'snapshotAt'> | null, snapshot: string | null): string | null {
    if (snapshot == null) return null;
    if (previous && previous.snapshot === snapshot && previous.snapshotAt) return previous.snapshotAt;
    return stamp();
}

function createItem(input: Record<string, unknown>): Result {
    const dossier = requireDossier();
    const publicId = publicIdOf(input.publicId);
    const fields = itemFields(input);
    if (dossier.items.length >= LEGACY_ITEMS_MAX) fail(`Un dossier compte au plus ${LEGACY_ITEMS_MAX} éléments.`, 400);
    if (publicIdTaken(publicId)) fail('Identifiant déjà utilisé.', 409, 'CONFLICT');
    assertLinkFree(dossier, fields);
    const item: LegacyItem = {
        publicId,
        ...fields,
        snapshotAt: snapshotAtOf(null, fields.snapshot),
        sortOrder: nextSortOrder(dossier, fields.section),
        createdAt: stamp(),
        updatedAt: null
    };
    dossier.items.push(item);
    return ok(itemView(item));
}

function findItem(dossier: LegacyDossier, publicId: string): LegacyItem {
    return dossier.items.find((item) => item.publicId === publicId) ?? fail('Élément introuvable.', 404);
}

function updateItem(publicId: string, input: Record<string, unknown>): Result {
    const dossier = requireDossier();
    const item = findItem(dossier, publicId);
    const fields = itemFields(input);
    assertLinkFree(dossier, fields, publicId);
    if (fields.section !== item.section) item.sortOrder = nextSortOrder(dossier, fields.section);
    Object.assign(item, fields, { snapshotAt: snapshotAtOf(item, fields.snapshot), updatedAt: stamp() });
    return ok(itemView(item));
}

function deleteItem(publicId: string): Result {
    const dossier = requireDossier();
    findItem(dossier, publicId);
    dossier.items = dossier.items.filter((item) => item.publicId !== publicId);
    return noContent();
}

function reorder(input: Record<string, unknown>): Result {
    const dossier = requireDossier();
    const section = sectionOf(input.section);
    const ids = Array.isArray(input.publicIds) ? input.publicIds : fail('Ordre invalide.', 400);
    const current = dossier.items.filter((item) => item.section === section);
    const unique = new Set(ids);
    const sameSet = unique.size === ids.length && ids.length === current.length && current.every((item) => unique.has(item.publicId));
    if (!sameSet) fail('L’ordre doit reprendre exactement les éléments de la partie.', 400);
    ids.forEach((id, index) => {
        const item = current.find((entry) => entry.publicId === id)!;
        item.sortOrder = index + 1;
        item.updatedAt = stamp();
    });
    return ok(sortLegacyItems(current).map(itemView));
}

/** Revue : marquée maintenant, période 6, 12, 24 mois ou `null`. Jamais soumise à l'offre. */
function review(input: Record<string, unknown>): Result {
    const dossier = requireDossier();
    const months = input.reviewMonths ?? null;
    if (months !== null && !(LEGACY_REVIEW_MONTHS as readonly unknown[]).includes(months)) fail('Période de revue invalide.', 400);
    dossier.reviewedAt = stamp();
    dossier.reviewMonths = months as number | null;
    return ok(view(dossier));
}

/** Inactivité : 6, 12 mois ou `null`. En démo, rien ne part : seul le réglage est gardé. */
function setInactivity(input: Record<string, unknown>): Result {
    const dossier = requireDossier();
    const months = input.months ?? null;
    if (months !== null && !(LEGACY_INACTIVITY_MONTHS as readonly unknown[]).includes(months)) fail('Durée d’inactivité invalide.', 400);
    dossier.inactivityMonths = months as number | null;
    return ok(view(dossier));
}

/** Sous-routeur `/api/legacy` ; `null` hors de ce préfixe. */
export function routeLegacy(method: string, path: string, body: unknown): Result | null {
    if (path !== '/api/legacy' && !path.startsWith('/api/legacy/')) return null;
    const rest = path.slice('/api/legacy'.length).split('/').filter(Boolean).map(decodeURIComponent);
    const input = (body ?? {}) as Record<string, unknown>;

    if (rest.length === 1 && rest[0] === 'dossier') {
        if (method === 'GET') {
            const current = db().legacyDossier;
            return ok({ exists: current != null, dossier: current ? view(current) : null });
        }
        if (method === 'POST') return createDossier(input);
        if (method === 'PUT') return updateDossier(input);
        if (method === 'DELETE') {
            requireDossier();
            db().legacyDossier = null;
            clearDemoLegacyContacts();
            return noContent();
        }
    }
    if (rest.length === 2 && rest[0] === 'dossier' && rest[1] === 'review' && method === 'POST') return review(input);
    if (rest.length === 2 && rest[0] === 'dossier' && rest[1] === 'inactivity' && method === 'PUT') return setInactivity(input);
    if (rest[0] === 'items') {
        if (rest.length === 1 && method === 'POST') return createItem(input);
        if (rest.length === 2 && rest[1] === 'order' && method === 'PUT') return reorder(input);
        if (rest.length === 2 && method === 'PUT') return updateItem(rest[1], input);
        if (rest.length === 2 && method === 'DELETE') return deleteItem(rest[1]);
    }
    const contacts = routeLegacyContacts(method, rest, input);
    if (contacts) return contacts;
    const access = routeLegacyAccess(method, rest, input);
    if (access) return access;
    return fail('Introuvable.', 404);
}
