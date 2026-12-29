/**
 * Ce que l'import connaît : les données déjà dans le compte, puis, au fil de la lecture, celles qu'il va créer.
 * Un élément à créer y porte l'identifiant provisoire `ref:<n>`, que l'API remplace par le vrai.
 */
import type { Account, Currency } from '@/features/accounts/types';
import { normalizeIban } from '@/features/accounts/format';
import type { BankChoice } from '@/features/banks/types';
import type { Budget } from '@/features/budgets/types';
import type { Category, CategoryType } from '@/features/categories/types';
import type { CategorizationRule } from '@/features/categorization-rules/types';
import type { ElementType } from '@/features/data-imports/types';
import { normalizeText } from '@/features/imports/reading/text';
import type { PaymentMethod } from '@/features/payment-methods/types';
import type { RecurringExpense, RecurringIncome } from '@/features/recurring-payments/types';
import type { SavingsGoal } from '@/features/savings-goals/types';
import type { Tag } from '@/features/tags/types';
import type { Tier } from '@/features/tiers/types';

export interface ElementOf {
    /** Catégories principales, avec leurs sous-catégories. */
    category: Category;
    tag: Tag;
    account: Account;
    tier: Tier;
    paymentMethod: PaymentMethod;
    rule: CategorizationRule;
    recurringExpense: RecurringExpense;
    recurringIncome: RecurringIncome;
    budget: Budget;
    goal: SavingsGoal;
}

export type KnownElements = { [Type in ElementType]: ElementOf[Type][] };

export interface KnownData extends KnownElements {
    /** Banques reconnues pour les noms, BIC et IID du fichier, par `matchKey`. */
    banks: ReadonlyMap<string, BankChoice>;
    /** Comptes et tiers tels que l'API les a rendus, champs du Coffre encore chiffrés, par identifiant. */
    stored?: ReadonlyMap<string, Account | Tier>;
    currency: Currency;
    /** Aujourd'hui, `AAAA-MM-JJ`. */
    today: string;
}

export type LinkResult = { id: string } | { problem: 'missing' | 'ambiguous' };

/** Ce qui départage deux éléments de même nom. */
export interface LinkHint {
    accountPublicId?: string;
    categoryType?: CategoryType;
}

const KEYS_KEPT = 20_000;
const keys = new Map<string, string>();

/**
 * Deux écritures du même nom : casse, accents et ponctuation ignorés, comme dans l'import de relevés. Les clés sont
 * gardées en mémoire : le plan compare chaque ligne aux éléments déjà connus.
 */
export function matchKey(text: string): string {
    let key = keys.get(text);
    if (key === undefined) {
        key = normalizeText(text) || text.trim().toLowerCase();
        if (keys.size >= KEYS_KEPT) keys.clear();
        keys.set(text, key);
    }
    return key;
}

/** « Logement > Loyer » : une sous-catégorie citée avec sa catégorie. */
export function splitCategoryPath(text: string): { parent: string; name: string } | null {
    const at = text.indexOf('>');
    if (at < 0) return null;
    const parent = text.slice(0, at).trim();
    const name = text.slice(at + 1).trim();
    return parent && name ? { parent, name } : null;
}

export function categoryPath(category: Category, world: World): string {
    const parent = category.parentPublicId ? world.categoryById(category.parentPublicId) : null;
    return parent ? `${parent.name} > ${category.name}` : category.name;
}

function isUsableAccount(account: Account): boolean {
    return account.isActive && account.isFamily !== true && account.myRole !== 'viewer';
}

export class World {
    readonly data: KnownData;
    private readonly names = new Map<string, string[]>();
    private readonly categories = new Map<string, Category>();

    constructor(source: KnownData) {
        this.data = {
            ...source,
            category: [],
            tag: [],
            account: [],
            tier: [],
            paymentMethod: [],
            rule: [...source.rule],
            recurringExpense: [...source.recurringExpense],
            recurringIncome: [...source.recurringIncome],
            budget: [...source.budget],
            goal: [...source.goal],
            // Une banque reconnue sous le nom du fichier l'est aussi sous son nom officiel.
            banks: new Map([...source.banks, ...[...source.banks.values()].map((bank) => [matchKey(bank.name), bank] as const)])
        };
        for (const root of source.category) {
            this.add('category', { ...root, children: [] });
            for (const child of root.children ?? []) this.add('category', { ...child, parentPublicId: root.publicId, children: [] });
        }
        for (const tag of source.tag) this.add('tag', tag);
        for (const account of source.account) this.add('account', account);
        for (const tier of source.tier) this.add('tier', tier);
        for (const method of source.paymentMethod) this.add('paymentMethod', method);
    }

    /** Ajoute un élément, ou remplace celui qui porte le même identifiant. */
    put<Type extends ElementType>(type: Type, item: ElementOf[Type]): void {
        if (type === 'category') this.removeCategory(item.publicId);
        else {
            const list = this.data[type] as ElementOf[Type][];
            const at = list.findIndex((known) => known.publicId === item.publicId);
            if (at >= 0) {
                list[at] = item;
                this.index(type, item);
                return;
            }
        }
        this.add(type, item);
    }

    categoryById(publicId: string): Category | null {
        return this.categories.get(publicId) ?? null;
    }

    find(type: ElementType, text: string, hint: LinkHint = {}): LinkResult {
        const key = matchKey(text);
        switch (type) {
            case 'category':
                return this.findCategory(text, hint.categoryType);
            case 'account':
            case 'tier':
                return this.single([...this.ids(type, key), ...this.ids(type, `iban ${normalizeIban(text)}`)]);
            case 'paymentMethod':
                return this.single(this.ids(type, `${hint.accountPublicId ?? ''} ${key}`));
            default:
                return this.single(this.ids(type, key));
        }
    }

    /** Autre nom d'un élément : le fichier le désigne par son IBAN ou son numéro, puis le cite sous le nom qu'il lui donne. */
    alias(type: ElementType, name: string, item: ElementOf[ElementType]): void {
        const owner = type === 'paymentMethod' ? `${(item as PaymentMethod).accountPublicId} ` : '';
        this.name(type, owner + matchKey(name), item.publicId);
    }

    /** Nom à écrire dans un fichier pour citer cet élément. */
    nameOf(type: ElementType, publicId: string): string {
        if (type === 'category') {
            const category = this.categoryById(publicId);
            return category ? categoryPath(category, this) : '';
        }
        const item = (this.data[type] as { publicId: string; name?: string; label?: string }[]).find(
            (known) => known.publicId === publicId
        );
        return item?.name ?? item?.label ?? '';
    }

    private add<Type extends ElementType>(type: Type, item: ElementOf[Type]): void {
        if (type === 'category') {
            const category = item as Category;
            const parent = category.parentPublicId ? this.categories.get(category.parentPublicId) : null;
            (parent ? parent.children : this.data.category).push(category);
            this.categories.set(category.publicId, category);
        } else {
            (this.data[type] as ElementOf[Type][]).push(item);
        }
        this.index(type, item);
    }

    private removeCategory(publicId: string): void {
        const known = this.categories.get(publicId);
        if (!known) return;
        const parent = known.parentPublicId ? this.categories.get(known.parentPublicId) : null;
        const siblings = parent ? parent.children : this.data.category;
        siblings.splice(siblings.indexOf(known), 1);
    }

    private index(type: ElementType, item: ElementOf[ElementType]): void {
        switch (type) {
            case 'category': {
                const category = item as Category;
                const parent = category.parentPublicId ? this.categories.get(category.parentPublicId) : null;
                this.name(type, matchKey(category.name), category.publicId);
                if (parent) this.name(type, `${matchKey(parent.name)} > ${matchKey(category.name)}`, category.publicId);
                break;
            }
            case 'account': {
                const account = item as Account;
                if (!isUsableAccount(account)) break;
                this.name(type, matchKey(account.name), account.publicId);
                if (account.iban) this.name(type, `iban ${normalizeIban(account.iban)}`, account.publicId);
                break;
            }
            case 'tier': {
                const tier = item as Tier;
                this.name(type, matchKey(tier.name), tier.publicId);
                if (tier.iban) this.name(type, `iban ${normalizeIban(tier.iban)}`, tier.publicId);
                break;
            }
            case 'paymentMethod': {
                const method = item as PaymentMethod;
                this.name(type, `${method.accountPublicId} ${matchKey(method.label)}`, method.publicId);
                if (method.lastFourDigits) this.name(type, `${method.accountPublicId} ${method.lastFourDigits}`, method.publicId);
                break;
            }
            case 'tag':
                this.name(type, matchKey((item as Tag).name), item.publicId);
                break;
            default:
                // Les autres types ne sont cités par aucune colonne.
                break;
        }
    }

    private name(type: ElementType, key: string, publicId: string): void {
        const full = `${type}|${key}`;
        const known = this.names.get(full);
        if (!known) this.names.set(full, [publicId]);
        else if (!known.includes(publicId)) known.push(publicId);
    }

    private ids(type: ElementType, key: string): string[] {
        return this.names.get(`${type}|${key}`) ?? [];
    }

    private single(ids: readonly string[]): LinkResult {
        const unique = [...new Set(ids)];
        if (!unique.length) return { problem: 'missing' };
        return unique.length === 1 ? { id: unique[0] } : { problem: 'ambiguous' };
    }

    /** Une catégorie principale passe avant une sous-catégorie de même nom ; le sens départage les autres. */
    private findCategory(text: string, type?: CategoryType): LinkResult {
        const path = splitCategoryPath(text);
        const key = path ? `${matchKey(path.parent)} > ${matchKey(path.name)}` : matchKey(text);
        const found = this.ids('category', key).map((id) => this.categories.get(id) as Category);
        const fitting = type ? found.filter((item) => item.type === type || item.type === 'mixte' || type === 'mixte') : found;
        const usable = fitting.length ? fitting : found;
        const roots = usable.filter((item) => !item.parentPublicId);
        return this.single((roots.length === 1 ? roots : usable).map((item) => item.publicId));
    }
}
