/** Types de données d'un import, dans l'ordre où ils sont montrés. Noms partagés avec l'API (`operations[].type`). */
export const ELEMENT_TYPES = [
    'category',
    'tag',
    'account',
    'tier',
    'paymentMethod',
    'rule',
    'recurringExpense',
    'recurringIncome',
    'budget',
    'goal'
] as const;
export type ElementType = (typeof ELEMENT_TYPES)[number];

/** Les transactions d'un import passent par l'import de relevés, un par compte. */
export const DATA_TYPES = [...ELEMENT_TYPES, 'transaction'] as const;
export type DataType = (typeof DATA_TYPES)[number];

export function isDataType(value: unknown): value is DataType {
    return typeof value === 'string' && (DATA_TYPES as readonly string[]).includes(value);
}

/**
 * Le même mot dans les quatre langues de l'app. Un fichier peut avoir été fait dans une autre langue que celle de
 * l'écran : ces libellés sont donc tous connus d'avance, pas seulement ceux de la langue choisie.
 */
export type Labels = readonly [fr: string, en: string, de: string, it: string];

export function labelOf(labels: Labels, locale: string): string {
    const index = ['fr', 'en', 'de', 'it'].indexOf(locale.slice(0, 2).toLowerCase());
    return labels[index < 0 ? 0 : index];
}

/** Valeur lue dans une cellule, sous sa forme de référence : `1234.5`, `2026-12-25`, `true`, `#AABBCC`… Vide : `''`. */
export type FieldValue = string | string[];

export type FieldKind =
    | 'text'
    | 'amount'
    | 'number'
    | 'date'
    /** Fin de validité d'une carte : `08/27` vaut le dernier jour du mois. */
    | 'expiry'
    | 'boolean'
    | 'choice'
    | 'choices'
    | 'color'
    | 'iban'
    /** Quatre derniers chiffres d'une carte : Excel retire les zéros de tête. */
    | 'lastFour'
    | 'link'
    | 'links'
    | 'bank';

export interface Choice {
    value: string;
    labels: Labels;
    /** Autres écritures reconnues. */
    also?: readonly string[];
}

/** Une colonne possible d'un type. `Form` : le formulaire de l'écran de ce type, rempli à partir du fichier. */
export interface DataField<Form> {
    key: string;
    labels: Labels;
    /** Autres en-têtes reconnus, toutes langues confondues. */
    also?: readonly string[];
    kind: FieldKind;
    choices?: readonly Choice[];
    /** Type cité par le nom (`link`, `links`). */
    link?: ElementType;
    required?: boolean;
    /** Lien introuvable : la ligne est refusée. Sans cela, le champ reste vide et la ligne passe avec un avertissement. */
    strict?: boolean;
    /** Choisi à la création, ne se modifie plus ensuite. */
    fixed?: boolean;
    /** Montant sans signe : beaucoup d'exports écrivent une charge ou un budget en négatif. */
    unsigned?: boolean;
    /** Exemple montré dans le fichier à remplir. */
    example?: Labels | string;
    get(form: Form): FieldValue;
    set(form: Form, value: FieldValue): void;
}

/** Texte à afficher : clé de traduction et ses valeurs. */
export interface Message {
    key: string;
    params?: Record<string, string | number>;
}

export interface PlanIssue {
    level: 'error' | 'warning';
    field: string | null;
    message: Message;
}

/** Que faire d'un élément déjà présent. */
export const EXISTING_POLICIES = ['ignore', 'fill', 'overwrite'] as const;
export type ExistingPolicy = (typeof EXISTING_POLICIES)[number];
