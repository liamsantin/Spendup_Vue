/**
 * Limites et validation des textes du dossier, en clair, avant chiffrement. Les bornes garantissent que le chiffré
 * tient toujours dans les limites du serveur (3 octets par unité UTF-16 au pire) : titre ≤ 512 caractères chiffrés,
 * introduction, texte et lieu ≤ 8192.
 */
import { isLegacyCipher } from '@/features/legacy/cipher';
import { isLegacySection } from '@/features/legacy/sections';
import type { LegacyItem, LegacySection } from '@/features/legacy/types';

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
    | 'itemsLimit';

/** Champs du formulaire d'un élément (un champ illisible garde sa valeur `enc:d1:`, renvoyée telle quelle). */
export type LegacyItemFields = {
    section: LegacySection;
    title: string;
    body: string;
    location: string;
};

/** Élément validé, encore en clair : textes vides ramenés à `null`. */
export type LegacyItemPlain = {
    section: LegacySection;
    title: string;
    body: string | null;
    location: string | null;
};

export type LegacyPayloadResult<T> =
    | { ok: true; value: T }
    | { ok: false; code: LegacyPayloadErrorCode; field?: 'section' | 'title' | 'body' | 'location' | 'intro' };

/** Messages de repli (le formulaire affiche les textes traduits `legacyPage.errors.*`). */
export const LEGACY_PAYLOAD_MESSAGES: Readonly<Record<LegacyPayloadErrorCode, string>> = {
    sectionInvalid: 'Partie inconnue.',
    titleRequired: 'Le titre est obligatoire.',
    titleTooLong: `Le titre dépasse ${LEGACY_TITLE_MAX} caractères.`,
    bodyTooLong: `Le texte dépasse ${LEGACY_BODY_MAX} caractères.`,
    locationTooLong: `Le lieu dépasse ${LEGACY_LOCATION_MAX} caractères.`,
    introTooLong: `L’introduction dépasse ${LEGACY_INTRO_MAX} caractères.`,
    itemsLimit: `Un dossier compte au plus ${LEGACY_ITEMS_MAX} éléments.`
};

export function emptyLegacyItemFields(section: LegacySection): LegacyItemFields {
    return { section, title: '', body: '', location: '' };
}

export function legacyItemToFields(item: Pick<LegacyItem, 'section' | 'title' | 'body' | 'location'>): LegacyItemFields {
    return { section: item.section, title: item.title, body: item.body ?? '', location: item.location ?? '' };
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
    return { ok: true, value: { section: fields.section, title, body, location } };
}

/** Valide l'introduction (vide → `null`, qui l'efface). */
export function buildLegacyIntro(text: string | null | undefined): LegacyPayloadResult<string | null> {
    const intro = optionalText(text);
    if (tooLong(intro, LEGACY_INTRO_MAX)) return { ok: false, code: 'introTooLong', field: 'intro' };
    return { ok: true, value: intro };
}

/** Vrai si le formulaire diffère de l'élément enregistré. */
export function isLegacyItemDirty(item: Pick<LegacyItem, 'section' | 'title' | 'body' | 'location'>, fields: LegacyItemFields): boolean {
    const saved = legacyItemToFields(item);
    return (
        saved.section !== fields.section ||
        saved.title.trim() !== fields.title.trim() ||
        saved.body.trim() !== fields.body.trim() ||
        saved.location.trim() !== fields.location.trim()
    );
}
