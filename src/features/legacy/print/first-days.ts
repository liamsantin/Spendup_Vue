/**
 * Liste « premiers jours » pour les proches (roadmap 5.3) : générée, non modifiable, filtrée selon le contenu du dossier.
 * Chaque ligne cite sa source (texte traduit `legacyPage.firstDays.items.<clé>.source`) et les parties du dossier qui
 * la concernent. Textes à relire par un juriste avant la livraison (D1).
 */
import { LEGACY_SECTIONS } from '@/features/legacy/sections';
import type { LegacyItem, LegacySection } from '@/features/legacy/types';

export type LegacyFirstDayKey =
    | 'testament'
    | 'announce'
    | 'heirCertificate'
    | 'repudiation'
    | 'noDisposal'
    | 'banks'
    | 'avs'
    | 'pension'
    | 'insurance'
    | 'lease'
    | 'contracts'
    | 'forgottenAssets';

export type LegacyFirstDay = {
    key: LegacyFirstDayKey;
    /** Parties du dossier concernées qui contiennent au moins un élément, dans l'ordre d'affichage. */
    sections: LegacySection[];
};

type Rule = {
    key: LegacyFirstDayKey;
    /** Parties citées par la ligne. */
    sections: readonly LegacySection[];
    /** Ligne toujours présente ; sinon, seulement si une des parties citées contient un élément. */
    always: boolean;
};

/** Ordre de la liste : d'abord ce qui presse, puis les démarches par domaine, enfin la recherche des avoirs oubliés. */
const RULES: readonly Rule[] = [
    { key: 'testament', sections: ['originals'], always: true },
    { key: 'announce', sections: ['people'], always: true },
    { key: 'heirCertificate', sections: [], always: true },
    { key: 'repudiation', sections: ['debts'], always: true },
    { key: 'noDisposal', sections: [], always: true },
    { key: 'banks', sections: ['accounts'], always: false },
    { key: 'avs', sections: ['pension'], always: true },
    { key: 'pension', sections: ['pension'], always: false },
    { key: 'insurance', sections: ['insurance'], always: false },
    { key: 'lease', sections: ['property'], always: false },
    { key: 'contracts', sections: ['contracts'], always: false },
    { key: 'forgottenAssets', sections: ['accounts', 'pension'], always: true }
];

/**
 * Lignes de la liste pour les éléments du dossier.
 * @param items Éléments du dossier (seule leur partie compte : aucun texte n'est lu).
 */
export function buildLegacyFirstDays(items: readonly Pick<LegacyItem, 'section'>[]): LegacyFirstDay[] {
    const filled = new Set(items.map((item) => item.section));
    const ordered = (sections: readonly LegacySection[]) =>
        LEGACY_SECTIONS.filter((section) => sections.includes(section) && filled.has(section));
    return RULES.filter((rule) => rule.always || rule.sections.some((section) => filled.has(section))).map((rule) => ({
        key: rule.key,
        sections: ordered(rule.sections)
    }));
}
