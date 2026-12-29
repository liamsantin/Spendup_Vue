/** Thèmes du glossaire, dans l'ordre d'affichage. */
export const GLOSSARY_TOPICS = ['health', 'retirement', 'tax', 'work', 'housing', 'banking'] as const;
export type GlossaryTopic = (typeof GLOSSARY_TOPICS)[number];

/** Langues des fiches (sans région). */
export type GlossaryLanguage = 'fr' | 'en' | 'de' | 'it';

/** Page officielle dont la définition est tirée, dans chaque langue où elle existe (repli : le français). */
export type GlossarySource = {
    /** Organisme, clé de `glossary.organizations.*`. */
    organization: string;
    urls: { fr: string } & Partial<Record<Exclude<GlossaryLanguage, 'fr'>, string>>;
    /** Date de relecture de la page (AAAA-MM-JJ). */
    verifiedAt: string;
};

/** Terme du glossaire ; ses textes sont dans `data/<langue>.ts`. */
export type GlossaryEntry = {
    /** Identifiant stable en camelCase, sert aussi d'ancre dans la page. */
    id: string;
    topic: GlossaryTopic;
    /** Identifiants des termes voisins. */
    related: readonly string[];
    source: GlossarySource;
};

export type GlossaryText = {
    /** Terme tel qu'affiché dans l'application. */
    name: string;
    /** Sigles et synonymes, pour la recherche. */
    aliases: readonly string[];
    /** Une phrase, 160 caractères au plus : l'infobulle. */
    short: string;
    /** Deux à quatre phrases, 600 caractères au plus : la page. */
    long: string;
};

export type GlossaryTexts = Readonly<Record<string, GlossaryText>>;
