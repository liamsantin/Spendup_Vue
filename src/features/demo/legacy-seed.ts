/**
 * Dossier d'exemple de la démo (celui de Sacha, accordé au foyer de démo), en clair : la démo passe par un codec
 * identité. Fichier sans dépendance vers la base démo, pour qu'elle puisse l'importer à sa construction.
 */
import type { LegacyDossier, LegacyItem, LegacySection } from '@/features/legacy/types';

const SEED_CREATED_AT = '2026-11-02T18:30:00.000Z';

function seedItem(
    publicId: string,
    section: LegacySection,
    sortOrder: number,
    title: string,
    location: string | null,
    body: string | null
): LegacyItem {
    return {
        publicId,
        section,
        title,
        body,
        location,
        sortOrder,
        createdAt: SEED_CREATED_AT,
        updatedAt: null,
        entityType: null,
        entityPublicId: null,
        snapshot: null,
        snapshotAt: null
    };
}

/** Dossier d'exemple, cohérent avec la démo (banques, foyer de Sacha, Marc et Chloé). */
export function seedDemoLegacyDossier(): LegacyDossier {
    return {
        publicId: '5d1c0a52-7b0e-4c41-9a39-3f0d2b6c8e01',
        dkWrappedOwner: 'demo',
        intro: 'Marc, Chloé : tout est rangé dans le classeur bleu du bureau. Commencez par la partie « L’essentiel ».',
        createdAt: SEED_CREATED_AT,
        updatedAt: null,
        reviewedAt: null,
        reviewMonths: 12,
        items: [
            seedItem(
                '0b7f5f0e-1c55-4f7e-8a51-3a2e9d6b1f01',
                'essentials',
                1,
                'Appeler Marc en premier',
                null,
                'Il connaît notre conseiller et a la clé du coffre bancaire.'
            ),
            seedItem(
                '0b7f5f0e-1c55-4f7e-8a51-3a2e9d6b1f02',
                'essentials',
                2,
                'Prévenir mon employeur',
                null,
                'Service RH, le numéro est dans mes contacts sous « RH ».'
            ),
            seedItem(
                '0b7f5f0e-1c55-4f7e-8a51-3a2e9d6b1f03',
                'originals',
                1,
                'Testament olographe',
                'Classeur bleu, tiroir du haut du bureau',
                'Daté et signé à la main. Une copie est chez le notaire.'
            ),
            seedItem(
                '0b7f5f0e-1c55-4f7e-8a51-3a2e9d6b1f04',
                'accounts',
                1,
                'Compte courant PostFinance',
                'Relevés dans le classeur bleu',
                'Compte joint avec Marc, procuration à Chloé.'
            ),
            seedItem(
                '0b7f5f0e-1c55-4f7e-8a51-3a2e9d6b1f05',
                'accounts',
                2,
                'Compte épargne UBS',
                null,
                'Épargne pour les études de Chloé.'
            ),
            seedItem(
                '0b7f5f0e-1c55-4f7e-8a51-3a2e9d6b1f06',
                'pension',
                1,
                'Compte 3a Raiffeisen',
                'Clause bénéficiaire : classeur bleu, onglet « Prévoyance »',
                null
            ),
            seedItem(
                '0b7f5f0e-1c55-4f7e-8a51-3a2e9d6b1f07',
                'insurance',
                1,
                'Assurance ménage et RC',
                'Police dans le classeur bleu',
                null
            ),
            seedItem(
                '0b7f5f0e-1c55-4f7e-8a51-3a2e9d6b1f08',
                'people',
                1,
                'Notaire',
                null,
                'Étude du centre-ville, le dossier est à mon nom.'
            ),
            seedItem(
                '0b7f5f0e-1c55-4f7e-8a51-3a2e9d6b1f09',
                'digital',
                1,
                'Gestionnaire de mots de passe',
                'Accès d’urgence configuré pour Marc dans le gestionnaire',
                'Aucun mot de passe ici : passez par l’accès d’urgence du gestionnaire.'
            )
        ]
    };
}
