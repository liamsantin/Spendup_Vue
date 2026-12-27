import type { CategoryFormFields } from '@/features/categories/payload';
import type { CategoryType } from '@/features/categories/types';
import { categoryDefinition } from '@/features/data-imports/definitions/organisation';
import type { World } from '@/features/data-imports/definitions/world';

interface Flexible {
    form: CategoryFormFields;
    /** Reçoit le nouveau corps à envoyer. */
    onChange(payload: object): void;
    uses: Set<CategoryType>;
}

/**
 * Catégories à créer dont le fichier ne dit pas le type : il se déduit de ce qui les cite. « Salaire », citée par des
 * revenus seulement, est une catégorie de revenu ; citée dans les deux sens, elle est mixte.
 */
export class FlexibleCategories {
    private readonly known = new Map<string, Flexible>();

    constructor(private readonly world: World) {}

    add(publicId: string, form: CategoryFormFields, onChange: (payload: object) => void): void {
        this.known.set(publicId, { form, onChange, uses: new Set() });
    }

    /** `type` : sens de ce qui cite la catégorie, ou type d'une sous-catégorie. */
    use(publicId: string, type: CategoryType): void {
        const category = this.world.categoryById(publicId);
        const flexible = this.known.get(publicId);
        if (!category || !flexible || flexible.uses.has(type)) return;
        flexible.uses.add(type);
        if (category.parentPublicId) this.use(category.parentPublicId, type);
        this.settle(publicId, flexible.uses.size === 1 ? type : 'mixte');
    }

    private settle(publicId: string, type: CategoryType): void {
        const category = this.world.categoryById(publicId);
        const flexible = this.known.get(publicId);
        if (!category || !flexible) return;
        const parent = category.parentPublicId ? this.world.categoryById(category.parentPublicId) : null;
        // Une catégorie parente au type déjà choisi l'impose à ses sous-catégories.
        if (parent && parent.type !== 'mixte' && parent.type !== type) return;
        flexible.form.type = type;
        const built = categoryDefinition.build(flexible.form, null, this.world);
        if (!built.ok) return;
        flexible.onChange(built.payload);
        const children = category.children;
        this.world.put('category', { ...category, type, children });
        if (type === 'mixte') return;
        for (const child of [...children]) {
            if (this.known.get(child.publicId)?.uses.size === 0) this.settle(child.publicId, type);
        }
    }
}
