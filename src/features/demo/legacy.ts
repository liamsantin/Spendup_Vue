/**
 * Dossier pour les proches de la démo : celui de Sacha, accordé au foyer de démo (Marc, Chloé). Toutes les routes de
 * `/api/legacy` sont simulées avec les mêmes règles que l'API (un dossier par compte, `publicId` GUID choisi par le
 * client, 409 si pris, parties connues, 500 éléments au plus, ordre exact d'une partie). En démo, le module passe par un
 * codec identité : les textes sont en clair, donc les limites portent sur le texte et non sur un chiffré `enc:d1:`.
 */
import { demoDb } from '@/features/demo/db';
import { LEGACY_BODY_MAX, LEGACY_INTRO_MAX, LEGACY_ITEMS_MAX, LEGACY_LOCATION_MAX, LEGACY_TITLE_MAX } from '@/features/legacy/payload';
import { isLegacySection, sortLegacyItems } from '@/features/legacy/sections';
import type { LegacyDossier, LegacyItem, LegacySection } from '@/features/legacy/types';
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

function db() {
    return demoDb();
}

function requireDossier(): LegacyDossier {
    return db().legacyDossier ?? fail('Dossier introuvable.', 404);
}

function stamp(): string {
    return new Date().toISOString();
}

function view(dossier: LegacyDossier): LegacyDossier {
    return { ...dossier, items: sortLegacyItems(dossier.items).map((item) => ({ ...item })) };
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
    const dossier: LegacyDossier = { publicId, dkWrappedOwner: wrapped as string, intro, items: [], createdAt: stamp(), updatedAt: null };
    db().legacyDossier = dossier;
    return ok(view(dossier));
}

function updateDossier(input: Record<string, unknown>): Result {
    const dossier = requireDossier();
    dossier.intro = text(input.intro, 'intro', LEGACY_INTRO_MAX);
    dossier.updatedAt = stamp();
    return ok(view(dossier));
}

function itemFields(input: Record<string, unknown>) {
    return {
        section: sectionOf(input.section),
        title: text(input.title, 'title', LEGACY_TITLE_MAX, true) as string,
        body: text(input.body, 'body', LEGACY_BODY_MAX),
        location: text(input.location, 'location', LEGACY_LOCATION_MAX)
    };
}

function createItem(input: Record<string, unknown>): Result {
    const dossier = requireDossier();
    const publicId = publicIdOf(input.publicId);
    const fields = itemFields(input);
    if (dossier.items.length >= LEGACY_ITEMS_MAX) fail(`Un dossier compte au plus ${LEGACY_ITEMS_MAX} éléments.`, 400);
    if (publicIdTaken(publicId)) fail('Identifiant déjà utilisé.', 409, 'CONFLICT');
    const item: LegacyItem = {
        publicId,
        ...fields,
        sortOrder: nextSortOrder(dossier, fields.section),
        createdAt: stamp(),
        updatedAt: null
    };
    dossier.items.push(item);
    return ok({ ...item });
}

function findItem(dossier: LegacyDossier, publicId: string): LegacyItem {
    return dossier.items.find((item) => item.publicId === publicId) ?? fail('Élément introuvable.', 404);
}

function updateItem(publicId: string, input: Record<string, unknown>): Result {
    const dossier = requireDossier();
    const item = findItem(dossier, publicId);
    const fields = itemFields(input);
    if (fields.section !== item.section) item.sortOrder = nextSortOrder(dossier, fields.section);
    Object.assign(item, fields, { updatedAt: stamp() });
    return ok({ ...item });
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
    return ok(sortLegacyItems(current).map((item) => ({ ...item })));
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
            return noContent();
        }
    }
    if (rest[0] === 'items') {
        if (rest.length === 1 && method === 'POST') return createItem(input);
        if (rest.length === 2 && rest[1] === 'order' && method === 'PUT') return reorder(input);
        if (rest.length === 2 && method === 'PUT') return updateItem(rest[1], input);
        if (rest.length === 2 && method === 'DELETE') return deleteItem(rest[1]);
    }
    return fail('Introuvable.', 404);
}
