import type { LegalParameter, LegalParameters } from '@/features/aids/types';
import { AppError } from '@/utils/errors/app-error';
import catalogue from '@/features/demo/fixtures/legal-parameters.json';

/**
 * Paramètres légaux de la démo : catalogue de l’API (`LegalParameterCatalogue`), exporté tel quel par
 * `npm run sync:demo-fixtures` (commande API `export demo-fixtures`). Ne pas modifier le JSON à la main : le
 * régénérer après chaque mise à jour du catalogue de l’API (chaque novembre).
 */
const YEARS = new Map<number, LegalParameter[]>(
    Object.entries(catalogue as Record<string, LegalParameter[]>).map(([year, items]) => [Number(year), items])
);

const KNOWN_YEARS = [...YEARS.keys()].sort((a, b) => a - b);
const FIRST_YEAR = KNOWN_YEARS[0];

/** Même contrat que `GET /api/legal-parameters` : année demandée, année servie, repli explicite sur la dernière année connue. */
export function demoLegalParameters(year: number | null): LegalParameters {
    const requested = year ?? new Date().getFullYear();
    if (!Number.isInteger(requested) || requested < 1900 || requested > 2200) {
        throw new AppError('L’année doit être comprise entre 1900 et 2200.', 400);
    }
    if (requested < FIRST_YEAR) throw new AppError(`Aucun paramètre légal avant ${FIRST_YEAR}.`, 400);
    const served = KNOWN_YEARS.filter((y) => y <= requested).at(-1) ?? FIRST_YEAR;
    const isFallback = requested !== served;
    return {
        requestedYear: requested,
        year: served,
        isFallback,
        notice: isFallback ? `Les valeurs de ${requested} ne sont pas encore publiées : valeurs de l’année ${served}.` : null,
        items: YEARS.get(served) ?? []
    };
}
