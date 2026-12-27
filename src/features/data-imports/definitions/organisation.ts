/** Ce qui sert à ranger : catégories, tags et règles de catégorisation. */
import { hasSpendingKind, type Category } from '@/features/categories/types';
import { buildCreateCategoryPayload, buildUpdateCategoryPayload, type CategoryFormFields } from '@/features/categories/payload';
import { taxNatureCodesForType, type TaxNatureCode } from '@/features/categories/tax-natures';
import { buildRulePayload, emptyRuleFormFields, ruleToFormFields, type RuleFormFields } from '@/features/categorization-rules/payload';
import { RULE_NAME_MAX, type CategorizationRule } from '@/features/categorization-rules/types';
import { BOOLEANS, CATEGORY_TYPES, RULE_SENS, SPENDING_KINDS, TAX_NATURES } from '@/features/data-imports/definitions/choices';
import { access, type TypeDefinition } from '@/features/data-imports/definitions/definition';
import { matchKey } from '@/features/data-imports/definitions/world';
import type { DataField } from '@/features/data-imports/types';
import { buildCreateTagPayload, buildUpdateTagPayload, tagToFormFields, type TagFormFields } from '@/features/tags/payload';
import type { Tag } from '@/features/tags/types';

/** Pour un élément qui n'existe pas encore. */
export const NOT_SAVED = { createdAt: '', updatedAt: null };

const category = access<CategoryFormFields>();

function categoryToForm(item: Category): CategoryFormFields {
    return {
        name: item.name,
        type: item.type,
        color: item.color,
        icone: item.icone ?? '',
        parentPublicId: item.parentPublicId ?? '',
        taxNature: item.taxNature ?? '',
        spendingKind: item.spendingKind ?? '',
        family: false
    };
}

export const categoryDefinition: TypeDefinition<Category, CategoryFormFields> = {
    type: 'category',
    errors: 'categoriesPage.form.errors',
    fields: [
        {
            key: 'name',
            labels: ['Nom', 'Name', 'Name', 'Nome'],
            also: ['catégorie', 'category', 'category name', 'kategorie', 'categoria', 'libellé', 'sous-catégorie', 'subcategory'],
            kind: 'text',
            required: true,
            example: ['Loyer', 'Rent', 'Miete', 'Affitto'],
            ...category.text('name')
        },
        {
            key: 'parentPublicId',
            labels: ['Catégorie parente', 'Parent category', 'Übergeordnete Kategorie', 'Categoria superiore'],
            also: [
                'parent',
                'catégorie principale',
                'groupe',
                'group',
                'category group',
                'hauptkategorie',
                'gruppe',
                'categoria principale',
                'gruppo'
            ],
            kind: 'link',
            strict: true,
            link: 'category',
            example: ['Logement', 'Housing', 'Wohnen', 'Abitazione'],
            ...category.text('parentPublicId')
        },
        {
            key: 'type',
            labels: ['Type', 'Type', 'Typ', 'Tipo'],
            also: ['sens', 'art'],
            kind: 'choice',
            choices: CATEGORY_TYPES,
            ...category.text('type')
        },
        {
            key: 'spendingKind',
            labels: ['Type de dépense', 'Spending type', 'Ausgabenart', 'Tipo di spesa'],
            also: ['50 30 20'],
            kind: 'choice',
            choices: SPENDING_KINDS,
            ...category.text('spendingKind')
        },
        {
            key: 'taxNature',
            labels: ['Nature fiscale', 'Tax nature', 'Steuerliche Art', 'Natura fiscale'],
            kind: 'choice',
            choices: TAX_NATURES,
            ...category.text('taxNature')
        },
        {
            key: 'color',
            labels: ['Couleur', 'Color', 'Farbe', 'Colore'],
            also: ['colour'],
            kind: 'color',
            example: '#4F46E5',
            ...category.text('color')
        },
        { key: 'icone', labels: ['Icône', 'Icon', 'Symbol', 'Icona'], kind: 'text', ...category.text('icone') }
    ],
    emptyForm: () => ({
        name: '',
        type: 'depense',
        color: null,
        icone: '',
        parentPublicId: '',
        taxNature: '',
        spendingKind: '',
        family: false
    }),
    toForm: categoryToForm,
    complete(form, given, world) {
        const parent = form.parentPublicId ? world.categoryById(form.parentPublicId) : null;
        if (parent && !given.has('type')) form.type = parent.type;
    },
    find(form, given, world) {
        const key = matchKey(form.name);
        const among = (items: readonly Category[]) =>
            items.filter((item) => matchKey(item.name) === key && (!given.has('type') || item.type === form.type));
        const parent = form.parentPublicId ? world.categoryById(form.parentPublicId) : null;
        const [match] = among(parent ? parent.children : world.data.category);
        if (match || parent) return match ?? null;
        // Sans catégorie parente dans le fichier, une sous-catégorie est reconnue par son seul nom.
        const children = world.data.category.flatMap((root) => among(root.children));
        return children.length === 1 ? children[0] : null;
    },
    build(form, item, world) {
        if (form.taxNature && !taxNatureCodesForType(form.type).includes(form.taxNature as TaxNatureCode)) {
            return { ok: false, code: 'taxNatureInvalid', field: 'taxNature', message: { key: 'dataImport.issues.taxNatureInvalid' } };
        }
        const roots = world.data.category;
        return item ? buildUpdateCategoryPayload(form, roots, item.publicId) : buildCreateCategoryPayload(form, roots);
    },
    result: (form, publicId, item) => ({
        ...(item ?? { ...NOT_SAVED, children: [] }),
        publicId,
        name: form.name.trim(),
        type: form.type,
        color: form.color,
        icone: form.icone || null,
        parentPublicId: form.parentPublicId || null,
        taxNature: form.taxNature || null,
        spendingKind: hasSpendingKind(form.type) ? form.spendingKind || null : null
    }),
    title: (form) => form.name
};

const tag = access<TagFormFields>();

export const tagDefinition: TypeDefinition<Tag, TagFormFields> = {
    type: 'tag',
    errors: 'tagsPage.form.errors',
    fields: [
        {
            key: 'name',
            labels: ['Nom', 'Name', 'Name', 'Nome'],
            also: ['tag', 'étiquette', 'label', 'etikett', 'etichetta', 'libellé'],
            kind: 'text',
            required: true,
            example: ['Vacances', 'Holidays', 'Ferien', 'Vacanze'],
            ...tag.text('name')
        },
        {
            key: 'color',
            labels: ['Couleur', 'Color', 'Farbe', 'Colore'],
            also: ['colour'],
            kind: 'color',
            example: '#10B981',
            ...tag.text('color')
        }
    ],
    emptyForm: () => ({ name: '', color: null }),
    toForm: tagToFormFields,
    find: (form, _given, world) => world.data.tag.find((item) => matchKey(item.name) === matchKey(form.name)) ?? null,
    build: (form, item, world) =>
        item ? buildUpdateTagPayload(form, world.data.tag, item.publicId) : buildCreateTagPayload(form, world.data.tag),
    result: (form, publicId, item) => ({
        ...(item ?? { ...NOT_SAVED, transactionCount: 0, recurringExpenseCount: 0 }),
        publicId,
        name: form.name.trim(),
        color: form.color
    }),
    title: (form) => form.name
};

const rule = access<RuleFormFields>();

const ruleFields: readonly DataField<RuleFormFields>[] = [
    {
        key: 'labelContains',
        labels: ['Le libellé contient', 'Label contains', 'Buchungstext enthält', 'La descrizione contiene'],
        also: [
            'texte',
            'contient',
            'mot clé',
            'motif',
            'text',
            'contains',
            'keyword',
            'pattern',
            'match',
            'enthält',
            'stichwort',
            'testo',
            'contiene'
        ],
        kind: 'text',
        required: true,
        example: 'MIGROS',
        ...rule.text('labelContains')
    },
    {
        key: 'name',
        labels: ['Nom de la règle', 'Rule name', 'Name der Regel', 'Nome della regola'],
        also: ['nom', 'règle', 'name', 'rule', 'regel', 'nome', 'regola'],
        kind: 'text',
        ...rule.text('name')
    },
    {
        key: 'sens',
        labels: ['S’applique aux', 'Applies to', 'Gilt für', 'Si applica a'],
        also: ['sens', 'type', 'direction', 'typ', 'tipo'],
        kind: 'choice',
        choices: RULE_SENS,
        ...rule.text('sens')
    },
    {
        key: 'categoryPublicId',
        labels: ['Catégorie', 'Category', 'Kategorie', 'Categoria'],
        kind: 'link',
        strict: true,
        link: 'category',
        example: ['Alimentation > Courses', 'Food > Groceries', 'Essen > Lebensmittel', 'Cibo > Spesa'],
        ...rule.text('categoryPublicId')
    },
    {
        key: 'tierPublicId',
        labels: ['Tiers', 'Counterparty', 'Kontakt', 'Controparte'],
        also: ['tier', 'bénéficiaire', 'payee', 'gegenpartei', 'empfänger', 'beneficiario'],
        kind: 'link',
        strict: true,
        link: 'tier',
        ...rule.text('tierPublicId')
    },
    {
        key: 'taxNature',
        labels: ['Nature fiscale', 'Tax nature', 'Steuerliche Art', 'Natura fiscale'],
        kind: 'choice',
        choices: TAX_NATURES,
        ...rule.text('taxNature')
    },
    {
        key: 'minAmount',
        labels: ['Montant minimal', 'Minimum amount', 'Mindestbetrag', 'Importo minimo'],
        also: ['minimum', 'min'],
        kind: 'amount',
        unsigned: true,
        ...rule.text('minAmount')
    },
    {
        key: 'maxAmount',
        labels: ['Montant maximal', 'Maximum amount', 'Höchstbetrag', 'Importo massimo'],
        also: ['maximum', 'max'],
        kind: 'amount',
        unsigned: true,
        ...rule.text('maxAmount')
    },
    {
        key: 'priority',
        labels: ['Priorité', 'Priority', 'Priorität', 'Priorità'],
        also: ['ordre', 'order', 'reihenfolge', 'ordine'],
        kind: 'number',
        ...rule.text('priority')
    },
    {
        key: 'isActive',
        labels: ['Active', 'Active', 'Aktiv', 'Attiva'],
        also: ['actif', 'activée', 'enabled', 'attivo'],
        kind: 'boolean',
        choices: BOOLEANS,
        ...rule.flag('isActive')
    }
];

export const ruleDefinition: TypeDefinition<CategorizationRule, RuleFormFields> = {
    type: 'rule',
    errors: 'rulesPage.form.errors',
    fields: ruleFields,
    emptyForm: emptyRuleFormFields,
    toForm: ruleToFormFields,
    complete(form, given) {
        if (!given.has('name')) form.name = form.labelContains.trim().slice(0, RULE_NAME_MAX);
    },
    find: (form, given, world) =>
        world.data.rule.find(
            (item) => matchKey(item.labelContains) === matchKey(form.labelContains) && (!given.has('sens') || item.sens === form.sens)
        ) ?? null,
    build: (form) => buildRulePayload(form),
    result: (form, publicId, item) => ({
        ...(item ?? { createdAt: '', updatedAt: '' }),
        publicId,
        name: form.name,
        labelContains: form.labelContains,
        minAmount: form.minAmount ? Number(form.minAmount) : null,
        maxAmount: form.maxAmount ? Number(form.maxAmount) : null,
        sens: form.sens,
        categoryPublicId: form.categoryPublicId || null,
        tierPublicId: form.tierPublicId || null,
        taxNature: form.taxNature || null,
        priority: Number(form.priority) || 0,
        isActive: form.isActive
    }),
    title: (form) => form.labelContains,
    hint: (form) => ({ categoryType: form.sens === 'debit' ? 'depense' : form.sens === 'credit' ? 'revenu' : 'mixte' })
};
