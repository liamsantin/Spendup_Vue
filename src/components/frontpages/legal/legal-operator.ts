/**
 * Éditeur de Spend.Up et responsable du traitement (roadmap Conformité, décision P1 du 2026-12-02 :
 * personne physique, sans numéro IDE). Repris par les mentions légales, la page Protection des données
 * et les conditions d'utilisation : une seule source pour les trois pages.
 * Sans adresse postale : retirée à la demande de l'éditeur le 2026-12-24, ne pas la remettre sans son accord.
 */
export const LEGAL_OPERATOR = {
    name: 'Liam Santin',
    country: 'Suisse',
    /** Adresse de contact, y compris pour la protection des données (décision P8). */
    email: 'contact@spendup.ch'
} as const;

/** Hébergeur de l'application, de la base, des fichiers, des sauvegardes et du site (P2). */
export const LEGAL_HOST = {
    name: 'Infomaniak Network SA',
    street: 'Rue Eugène-Marziano 25',
    postalCode: '1227',
    city: 'Les Acacias (Genève)',
    country: 'Suisse',
    website: 'https://www.infomaniak.com'
} as const;

/** Date de dernière mise à jour des trois pages légales, à changer à chaque modification de l'une d'elles. */
export const LEGAL_LAST_UPDATE = '24 décembre 2026';
