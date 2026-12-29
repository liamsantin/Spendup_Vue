import type { LinkHint, World } from '@/features/data-imports/definitions/world';
import type { DataField, ElementType, FieldValue, Message } from '@/features/data-imports/types';

/** `field` : champ du formulaire en cause, qui est aussi la clé de sa colonne. */
export type BuildResult = { ok: true; payload: object } | { ok: false; code: string; field?: string; message?: Message };

/**
 * Un type de donnée d'un import. Il remplit le formulaire de l'écran de ce type, puis laisse le constructeur de cet écran
 * contrôler et produire le corps à envoyer : une ligne de fichier obéit donc aux mêmes règles qu'une saisie.
 */
export interface TypeDefinition<Item extends { publicId: string }, Form> {
    type: ElementType;
    /** Où sont les textes d'erreur de l'écran de ce type. */
    errors: string;
    fields: readonly DataField<Form>[];
    /** Colonnes qui peuvent en remplacer une obligatoire. */
    instead?: Readonly<Record<string, readonly string[]>>;
    emptyForm(world: World): Form;
    toForm(item: Item, world: World): Form;
    /** Ce qui se déduit des autres colonnes. `given` : champs remplis par le fichier ou par une valeur par défaut. */
    complete?(form: Form, given: ReadonlySet<string>, world: World): void;
    /** Élément déjà présent que cette ligne désigne. */
    find(form: Form, given: ReadonlySet<string>, world: World): Item | null;
    /** Corps du POST (`item` absent) ou du PUT. */
    build(form: Form, item: Item | null, world: World): BuildResult;
    /** L'élément tel qu'il sera après l'import : la suite du fichier peut le citer. */
    result(form: Form, publicId: string, item: Item | null, world: World): Item;
    title(form: Form): string;
    /** Ce qui aide à retrouver un élément cité par cette ligne. */
    hint?(form: Form, field: string): LinkHint;
}

/** Définition manipulée sans connaître son type : le plan ne fait que passer formulaires et éléments. */
export type AnyDefinition = TypeDefinition<{ publicId: string }, unknown>;

/** Une définition reçoit toujours les formulaires et éléments qu'elle a elle-même produits. */
export function anyDefinition<Item extends { publicId: string }, Form>(definition: TypeDefinition<Item, Form>): AnyDefinition {
    return definition as unknown as AnyDefinition;
}

type KeysOf<Form, Value> = { [Key in keyof Form]-?: Form[Key] extends Value ? Key : never }[keyof Form];

/** Accès aux champs d'un formulaire : textes, dates et identifiants d'un côté, cases à cocher de l'autre. */
export function access<Form>() {
    return {
        text<Key extends KeysOf<Form, string | null | undefined>>(key: Key) {
            return {
                get: (form: Form): FieldValue => (form[key] as string | null | undefined) ?? '',
                set: (form: Form, value: FieldValue) => {
                    form[key] = value as Form[Key];
                }
            };
        },
        flag<Key extends KeysOf<Form, boolean>>(key: Key) {
            return {
                get: (form: Form): FieldValue => (form[key] ? 'true' : 'false'),
                set: (form: Form, value: FieldValue) => {
                    form[key] = (value === 'true') as Form[Key];
                }
            };
        }
    };
}
