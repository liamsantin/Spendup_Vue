/**
 * Limites et validation des textes du dossier, en clair, avant chiffrement. Les bornes garantissent que le chiffré
 * tient toujours dans les limites du serveur (3 octets par unité UTF-16 au pire) : titre ≤ 512 caractères chiffrés,
 * introduction, texte et lieu ≤ 8192.
 */
import { isLegacyCipher } from '@/features/legacy/cipher';
import { isLegacySection } from '@/features/legacy/sections';
import { LEGACY_SNAPSHOT_MAX } from '@/features/legacy/snapshot';
import { LEGACY_ENTITY_TYPES, type LegacyEntityType, type LegacyItem, type LegacySection } from '@/features/legacy/types';

export const LEGACY_TITLE_MAX = 100;
export const LEGACY_LOCATION_MAX = 500;
export const LEGACY_BODY_MAX = 2000;
export const LEGACY_INTRO_MAX = 2000;
/** Éléments au plus par dossier (400 au-delà côté serveur). */
export const LEGACY_ITEMS_MAX = 500;

export type LegacyPayloadErrorCode =
    | 'sectionInvalid'
    | 'titleRequired'
    | 'titleTooLong'
    | 'bodyTooLong'
    | 'locationTooLong'
    | 'introTooLong'
    | 'itemsLimit'
    | 'linkInvalid'
    | 'snapshotTooLong';

/** Identifiant public d'une entité liée : 1 à 36 caractères `[A-Za-z0-9-]` (règle du serveur). */
const ENTITY_PUBLIC_ID = /^[A-Za-z0-9-]{1,36}$/;

/** Lien d'un élément vers une entité du compte ; `snapshot` est le JSON en clair de la copie (ou sa valeur illisible). */
export type LegacyItemLink = {
    entityType: LegacyEntityType;
    entityPublicId: string;
    snapshot: string | null;
};

/** Champs du formulaire d'un élément (un champ illisible garde sa valeur `enc:d1:`, renvoyée telle quelle). */
export type LegacyItemFields = {
    section: LegacySection;
    title: string;
    body: string;
    location: string;
    /** Entité liée ; absent ou `null` : aucun lien (l'état complet part au serveur, donc délié). */
    link?: LegacyItemLink | null;
};

/** Élément validé, encore en clair : textes vides ramenés à `null`. */
export type LegacyItemPlain = {
    section: LegacySection;
    title: string;
    body: string | null;
    location: string | null;
    link: LegacyItemLink | null;
};

export type LegacyPayloadResult<T> =
    | { ok: true; value: T }
    | { ok: false; code: LegacyPayloadErrorCode; field?: 'section' | 'title' | 'body' | 'location' | 'intro' | 'link' };

/** Messages de repli (le formulaire affiche les textes traduits `legacyPage.errors.*`). */
export const LEGACY_PAYLOAD_MESSAGES: Readonly<Record<LegacyPayloadErrorCode, string>> = {
    sectionInvalid: 'Partie inconnue.',
    titleRequired: 'Le titre est obligatoire.',
    titleTooLong: `Le titre dépasse ${LEGACY_TITLE_MAX} caractères.`,
    bodyTooLong: `Le texte dépasse ${LEGACY_BODY_MAX} caractères.`,
    locationTooLong: `Le lieu dépasse ${LEGACY_LOCATION_MAX} caractères.`,
    introTooLong: `L’introduction dépasse ${LEGACY_INTRO_MAX} caractères.`,
    itemsLimit: `Un dossier compte au plus ${LEGACY_ITEMS_MAX} éléments.`,
    linkInvalid: 'Lien vers une entité invalide.',
    snapshotTooLong: `La copie de l’entité dépasse ${LEGACY_SNAPSHOT_MAX} caractères.`
};

type LegacyItemState = Pick<LegacyItem, 'section' | 'title' | 'body' | 'location' | 'entityType' | 'entityPublicId' | 'snapshot'>;

export function emptyLegacyItemFields(section: LegacySection): LegacyItemFields {
    return { section, title: '', body: '', location: '', link: null };
}

/** Lien d'un élément enregistré, ou `null`. */
export function legacyItemLink(item: Pick<LegacyItem, 'entityType' | 'entityPublicId' | 'snapshot'>): LegacyItemLink | null {
    if (!item.entityType || !item.entityPublicId) return null;
    return { entityType: item.entityType, entityPublicId: item.entityPublicId, snapshot: item.snapshot ?? null };
}

export function legacyItemToFields(item: LegacyItemState): LegacyItemFields {
    return {
        section: item.section,
        title: item.title,
        body: item.body ?? '',
        location: item.location ?? '',
        link: legacyItemLink(item)
    };
}

export function isLegacyEntityType(value: unknown): value is LegacyEntityType {
    return typeof value === 'string' && (LEGACY_ENTITY_TYPES as readonly string[]).includes(value);
}

/** Lien validé : nature connue, identifiant conforme, copie bornée (une copie illisible passe telle quelle). */
function buildLink(link: LegacyItemLink | null | undefined): LegacyPayloadResult<LegacyItemLink | null> {
    if (!link) return { ok: true, value: null };
    const entityPublicId = String(link.entityPublicId ?? '').trim();
    if (!isLegacyEntityType(link.entityType) || !ENTITY_PUBLIC_ID.test(entityPublicId)) {
        return { ok: false, code: 'linkInvalid', field: 'link' };
    }
    const snapshot = link.snapshot ? link.snapshot : null;
    if (tooLong(snapshot, LEGACY_SNAPSHOT_MAX)) return { ok: false, code: 'snapshotTooLong', field: 'link' };
    return { ok: true, value: { entityType: link.entityType, entityPublicId, snapshot } };
}

/** Texte facultatif : espaces de bord retirés, vide → `null`. Une valeur chiffrée illisible passe telle quelle. */
function optionalText(value: string | null | undefined): string | null {
    if (isLegacyCipher(value)) return value;
    const trimmed = String(value ?? '').trim();
    return trimmed ? trimmed : null;
}

function tooLong(value: string | null, max: number): boolean {
    return value != null && !isLegacyCipher(value) && value.length > max;
}

/**
 * Valide les champs d'un élément avant chiffrement.
 * @returns Les valeurs à chiffrer, ou le premier problème trouvé.
 */
export function buildLegacyItemPlain(fields: LegacyItemFields): LegacyPayloadResult<LegacyItemPlain> {
    if (!isLegacySection(fields.section)) return { ok: false, code: 'sectionInvalid', field: 'section' };
    const title = isLegacyCipher(fields.title) ? fields.title : String(fields.title ?? '').trim();
    if (!title) return { ok: false, code: 'titleRequired', field: 'title' };
    if (tooLong(title, LEGACY_TITLE_MAX)) return { ok: false, code: 'titleTooLong', field: 'title' };
    const location = optionalText(fields.location);
    if (tooLong(location, LEGACY_LOCATION_MAX)) return { ok: false, code: 'locationTooLong', field: 'location' };
    const body = optionalText(fields.body);
    if (tooLong(body, LEGACY_BODY_MAX)) return { ok: false, code: 'bodyTooLong', field: 'body' };
    const link = buildLink(fields.link);
    if (!link.ok) return link;
    return { ok: true, value: { section: fields.section, title, body, location, link: link.value } };
}

/** Valide l'introduction (vide → `null`, qui l'efface). */
export function buildLegacyIntro(text: string | null | undefined): LegacyPayloadResult<string | null> {
    const intro = optionalText(text);
    if (tooLong(intro, LEGACY_INTRO_MAX)) return { ok: false, code: 'introTooLong', field: 'intro' };
    return { ok: true, value: intro };
}

function sameLink(a: LegacyItemLink | null | undefined, b: LegacyItemLink | null | undefined): boolean {
    if (!a || !b) return !a && !b;
    return a.entityType === b.entityType && a.entityPublicId === b.entityPublicId && (a.snapshot ?? null) === (b.snapshot ?? null);
}

/** Vrai si le formulaire diffère de l'élément enregistré. */
export function isLegacyItemDirty(item: LegacyItemState, fields: LegacyItemFields): boolean {
    const saved = legacyItemToFields(item);
    return (
        saved.section !== fields.section ||
        saved.title.trim() !== fields.title.trim() ||
        saved.body.trim() !== fields.body.trim() ||
        saved.location.trim() !== fields.location.trim() ||
        !sameLink(saved.link, fields.link)
    );
}
