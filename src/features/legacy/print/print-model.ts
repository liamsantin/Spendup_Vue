/**
 * Contenu de la vue d'impression du dossier (roadmap phase 3), construit sur l'appareil à partir du dossier déchiffré :
 * jamais de données vivantes du compte, seulement les éléments et leurs copies datées. Un texte resté chiffré (`enc:d1:`)
 * n'est jamais imprimé : il est marqué illisible.
 *
 * Phase 7 : la liste « premiers jours » peut porter l'état partagé entre les proches (coché, par qui, quand), et l'export
 * pour le notaire ajoute la liste des pièces de la bibliothèque citées par le dossier (le fichier lui-même reste dans la
 * bibliothèque du propriétaire : seuls son nom, sa date et « où trouver l'original » sont repris).
 */
import { isLegacyCipher } from '@/features/legacy/cipher';
import type { LegacyTask } from '@/features/legacy/contacts';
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

/** Ligne « premiers jours » imprimée, avec son état partagé si la liste est connue. */
export type LegacyPrintFirstDay = LegacyFirstDay & {
    done: { at: string; by: string | null; byMe: boolean } | null;
};

/** Pièce de la bibliothèque citée par un élément (export pour le notaire). */
export type LegacyPrintCitedFile = {
    itemPublicId: string;
    section: LegacySection;
    /** Titre de l'élément qui la cite. */
    title: LegacyPrintText;
    /** Nom du fichier tel que copié dans le dossier, ou `null` si la copie manque ou est illisible. */
    fileName: string | null;
    /** Date du document (copie datée), ou `null`. */
    documentDate: string | null;
    location: LegacyPrintText;
};

export type LegacyPrintOptions = {
    /** Liste partagée des proches : l'état de chaque ligne est imprimé. */
    tasks?: readonly LegacyTask[] | null;
};

export type LegacyPrintModel = {
    /** Date de l'impression (« état au … »). */
    printedAt: string;
    reviewedAt: string | null;
    intro: LegacyPrintText;
    firstDays: LegacyPrintFirstDay[];
    /** Vrai si l'état partagé de la liste est imprimé. */
    tracked: boolean;
    /** Pièces de la bibliothèque citées, dans l'ordre des parties. */
    citedFiles: LegacyPrintCitedFile[];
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

function citedFile(item: LegacyItem): LegacyPrintCitedFile | null {
    if (item.entityType !== 'file' || !item.entityPublicId) return null;
    const snapshot = item.snapshot && !isLegacyCipher(item.snapshot) ? parseLegacySnapshot(item.snapshot) : null;
    return {
        itemPublicId: item.publicId,
        section: item.section,
        title: printText(item.title),
        fileName: snapshot?.name ?? null,
        documentDate: snapshot?.details?.documentDate ?? null,
        location: printText(item.location)
    };
}

/**
 * Modèle d'impression du dossier.
 * @param dossier Dossier déchiffré (store, ou lecture d'un proche).
 * @param now Date de l'impression.
 * @param options État partagé de la liste « premiers jours ».
 */
export function buildLegacyPrintModel(
    dossier: Pick<LegacyDossier, 'intro' | 'items' | 'reviewedAt'>,
    now: Date = new Date(),
    options: LegacyPrintOptions = {}
): LegacyPrintModel {
    const sections: LegacyPrintSection[] = [];
    const emptySections: LegacySection[] = [];
    const citedFiles: LegacyPrintCitedFile[] = [];
    for (const section of LEGACY_SECTIONS) {
        const items = itemsOfSection(dossier.items, section);
        if (items.length) sections.push({ section, items: items.map(printItem) });
        else emptySections.push(section);
        for (const item of items) {
            const cited = citedFile(item);
            if (cited) citedFiles.push(cited);
        }
    }
    const tasks = options.tasks ?? null;
    const byKey = new Map((tasks ?? []).map((task) => [task.task, task]));
    return {
        printedAt: now.toISOString(),
        reviewedAt: dossier.reviewedAt ?? null,
        intro: printText(dossier.intro),
        firstDays: buildLegacyFirstDays(dossier.items).map((day) => {
            const task = byKey.get(day.key);
            return { ...day, done: task ? { at: task.doneAt, by: task.doneBy, byMe: task.doneByMe } : null };
        }),
        tracked: tasks != null,
        citedFiles,
        sections,
        emptySections
    };
}
