import type { Component } from 'vue';
import {
    BuildingBankIcon,
    DeviceLaptopIcon,
    DiamondIcon,
    FileCertificateIcon,
    FileTextIcon,
    FirstAidKitIcon,
    GiftIcon,
    HeartIcon,
    HomeIcon,
    PigIcon,
    ReceiptIcon,
    ShieldCheckIcon,
    StarIcon,
    UsersIcon
} from 'vue-tabler-icons';
import type { LegacyItem, LegacySection } from '@/features/legacy/types';

/** Les 14 parties, dans l'ordre d'affichage de l'API. */
export const LEGACY_SECTIONS: readonly LegacySection[] = [
    'essentials',
    'originals',
    'accounts',
    'pension',
    'insurance',
    'property',
    'debts',
    'contracts',
    'valuables',
    'digital',
    'people',
    'gifts',
    'wishes',
    'incapacity'
];

export const LEGACY_SECTION_ICONS: Readonly<Record<LegacySection, Component>> = {
    essentials: StarIcon,
    originals: FileCertificateIcon,
    accounts: BuildingBankIcon,
    pension: PigIcon,
    insurance: ShieldCheckIcon,
    property: HomeIcon,
    debts: ReceiptIcon,
    contracts: FileTextIcon,
    valuables: DiamondIcon,
    digital: DeviceLaptopIcon,
    people: UsersIcon,
    gifts: GiftIcon,
    wishes: HeartIcon,
    incapacity: FirstAidKitIcon
};

export function isLegacySection(value: unknown): value is LegacySection {
    return typeof value === 'string' && (LEGACY_SECTIONS as readonly string[]).includes(value);
}

/** Rang d'affichage d'une partie (inconnue : à la fin). */
export function legacySectionIndex(section: string): number {
    const index = (LEGACY_SECTIONS as readonly string[]).indexOf(section);
    return index < 0 ? LEGACY_SECTIONS.length : index;
}

/** Ordre de l'API : partie, puis `sortOrder`, puis date de création. */
export function sortLegacyItems<T extends Pick<LegacyItem, 'section' | 'sortOrder' | 'createdAt'>>(items: readonly T[]): T[] {
    return [...items].sort(
        (a, b) =>
            legacySectionIndex(a.section) - legacySectionIndex(b.section) ||
            a.sortOrder - b.sortOrder ||
            String(a.createdAt).localeCompare(String(b.createdAt))
    );
}

/** Éléments d'une partie, dans leur ordre. */
export function itemsOfSection<T extends Pick<LegacyItem, 'section' | 'sortOrder' | 'createdAt'>>(
    items: readonly T[],
    section: LegacySection
): T[] {
    return sortLegacyItems(items.filter((item) => item.section === section));
}

export type LegacySectionCompleteness = { section: LegacySection; count: number; filled: boolean };

/** Complétude par partie : nombre d'éléments, « remplie » dès un élément. */
export function sectionCompleteness(items: readonly Pick<LegacyItem, 'section'>[]): LegacySectionCompleteness[] {
    return LEGACY_SECTIONS.map((section) => {
        const count = items.filter((item) => item.section === section).length;
        return { section, count, filled: count > 0 };
    });
}

/** Parties remplies sur 14. */
export function filledSectionCount(items: readonly Pick<LegacyItem, 'section'>[]): number {
    return sectionCompleteness(items).filter((entry) => entry.filled).length;
}

/**
 * Ordre d'une partie après le déplacement d'un élément d'un cran (`-1` vers le haut, `1` vers le bas).
 * @returns Les `publicId` dans le nouvel ordre, ou `null` si le déplacement est impossible (bord, élément inconnu).
 */
export function movedOrder(sectionItems: readonly Pick<LegacyItem, 'publicId'>[], publicId: string, direction: -1 | 1): string[] | null {
    const ids = sectionItems.map((item) => item.publicId);
    const from = ids.indexOf(publicId);
    const to = from + direction;
    if (from < 0 || to < 0 || to >= ids.length) return null;
    [ids[from], ids[to]] = [ids[to], ids[from]];
    return ids;
}
