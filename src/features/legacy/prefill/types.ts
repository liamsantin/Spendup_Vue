import type { LegacySnapshot } from '@/features/legacy/snapshot';
import type { LegacyEntityType, LegacySection } from '@/features/legacy/types';

/**
 * Proposition tirée d'une entité du compte (roadmap principe 6 : validée une par une). `title` = nom de l'entité,
 * `snapshot` = copie de ses champs utiles.
 */
export type LegacyProposal = {
    section: LegacySection;
    entityType: LegacyEntityType;
    entityPublicId: string;
    title: string;
    snapshot: LegacySnapshot;
    /**
     * Faux : entité connue (lien depuis l'éditeur, calcul des écarts) mais pas proposée d'office (fichier sans type
     * reconnu). Absent : proposée.
     */
    suggested?: boolean;
};

/** Entités du compte lues pour le dossier, et les natures effectivement lues (une source en échec n'est pas comptée). */
export type LegacyEntityCatalog = {
    proposals: LegacyProposal[];
    loadedTypes: LegacyEntityType[];
};

/** Libellés fixes fournis par l'écran (une entité sans nom propre, comme le profil de prévoyance). */
export type LegacyPrefillLabels = {
    retirementProfile: string;
};

/** Clé d'une entité : `nature:identifiant`. */
export function legacyEntityKey(entityType: string, entityPublicId: string): string {
    return `${entityType}:${entityPublicId}`;
}
