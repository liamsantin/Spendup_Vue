/**
 * Plan d'une écriture de la démo, comme `CategoryRules.InPlan` et `TierRules.InDirectory` de l'API : sur un compte commun,
 * seuls les catégories et tiers du foyer ; ailleurs, seulement les siens.
 */
import { findCategoryInTree } from '@/features/categories/format';
import type { Category } from '@/features/categories/types';
import { demoDb } from '@/features/demo/db';
import { inScope } from '@/features/family/scope';
import type { Tier } from '@/features/tiers/types';
import { AppError } from '@/utils/errors/app-error';

export function categoryInPlan(publicId: string | null | undefined, family: boolean): Category | null {
    const id = publicId?.trim();
    if (!id) return null;
    const category = findCategoryInTree(demoDb().categories, id);
    if (category && inScope(category, family)) return category;
    throw new AppError(family ? "Une écriture du foyer n'accepte qu'une catégorie du foyer." : 'Catégorie introuvable.', 400);
}

export function tierInPlan(publicId: string | null | undefined, family: boolean): Tier | null {
    const id = publicId?.trim();
    if (!id) return null;
    const tier = demoDb().tiers.find((item) => item.publicId === id);
    if (tier && inScope(tier, family)) return tier;
    throw new AppError(family ? "Une écriture du foyer n'accepte qu'un tier du foyer." : 'Tier introuvable.', 400);
}
