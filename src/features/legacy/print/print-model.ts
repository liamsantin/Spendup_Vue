/**
 * Contenu de la vue d'impression du dossier (roadmap phase 3), construit sur l'appareil à partir du dossier déchiffré :
 * jamais de données vivantes du compte, seulement les éléments et leurs copies datées. Un texte resté chiffré (`enc:d1:`)
 * n'est jamais imprimé : il est marqué illisible.
 */
import { isLegacyCipher } from '@/features/legacy/cipher';
import { buildLegacyFirstDays, type LegacyFirstDay } from '@/features/legacy/print/first-days';
import { itemsOfSection, LEGACY_SECTIONS } from '@/features/legacy/sections';
import { parseLegacySnapshot, type LegacySnapshot } from '@/features/legacy/snapshot';
import type { LegacyDossier, LegacyItem, LegacySection } from '@/features/legacy/types';

/** Texte imprimable : `null` si absent, `locked` s'il est resté chiffré. */
export type LegacyPrintText = { kind: 'text'; value: string } | { kind: 'locked' } | null;

export type LegacyPrintItem = {
    publicId: string;
    title: LegacyPrintText;
    body: LegacyPrintText;
    location: LegacyPrintText;
    /** Copie datée lisible, `null` sans lien ; `locked` si elle n'a pas pu être déchiffrée. */
    snapshot: LegacySnapshot | 'locked' | null;
    snapshotAt: string | null;
};

export type LegacyPrintSection = { section: LegacySection; items: LegacyPrintItem[] };

export type LegacyPrintModel = {
    /** Date de l'impression (« état au … »). */
    printedAt: string;
    reviewedAt: string | null;
    intro: LegacyPrintText;
    firstDays: LegacyFirstDay[];
    /** Parties qui contiennent au moins un élément, dans l'ordre. */
    sections: LegacyPrintSection[];
    /** Parties vides, citées en fin de document pour que les proches sachent qu'il n'y a rien à chercher là. */
    emptySections: LegacySection[];
};

export function printText(value: string | null | undefined): LegacyPrintText {
    if (value == null) return null;
    if (isLegacyCipher(value)) return { kind: 'locked' };
    const trimmed = value.trim();
    return trimmed ? { kind: 'text', value: trimmed } : null;
}

function printItem(item: LegacyItem): LegacyPrintItem {
    const linked = !!item.entityType && !!item.entityPublicId;
    let snapshot: LegacyPrintItem['snapshot'] = null;
    if (linked && item.snapshot) snapshot = isLegacyCipher(item.snapshot) ? 'locked' : parseLegacySnapshot(item.snapshot);
    return {
        publicId: item.publicId,
        title: printText(item.title),
        body: printText(item.body),
        location: printText(item.location),
        snapshot,
        snapshotAt: snapshot ? (item.snapshotAt ?? null) : null
    };
}

/**
 * Modèle d'impression du dossier.
 * @param dossier Dossier déchiffré (store).
 * @param now Date de l'impression.
 */
export function buildLegacyPrintModel(
    dossier: Pick<LegacyDossier, 'intro' | 'items' | 'reviewedAt'>,
    now: Date = new Date()
): LegacyPrintModel {
    const sections: LegacyPrintSection[] = [];
    const emptySections: LegacySection[] = [];
    for (const section of LEGACY_SECTIONS) {
        const items = itemsOfSection(dossier.items, section);
        if (items.length) sections.push({ section, items: items.map(printItem) });
        else emptySections.push(section);
    }
    return {
        printedAt: now.toISOString(),
        reviewedAt: dossier.reviewedAt ?? null,
        intro: printText(dossier.intro),
        firstDays: buildLegacyFirstDays(dossier.items),
        sections,
        emptySections
    };
}
