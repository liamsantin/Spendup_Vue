/**
 * Règle de priorité (module Impôts, phase 5) : pour une même case (ligne et ressort), une source structurée (relevé
 * fiscal eCH-0196) prime sur une lecture de PDF ou d'image. La lecture n'est pas effacée : elle est mise de côté tant
 * que la proposition structurée est là, et revient si celle-ci disparaît (acceptée ailleurs, relevé retiré).
 */
import type { TaxSuggestion } from '@/features/tax/types';

/** Sources dont les chiffres viennent d'un fichier structuré de l'établissement, pas d'une lecture. */
export const STRUCTURED_SOURCES: ReadonlySet<string> = new Set(['statement']);

export function isStructuredSuggestion(item: Pick<TaxSuggestion, 'source'>): boolean {
    return !!item.source && STRUCTURED_SOURCES.has(item.source);
}

const cellOf = (item: Pick<TaxSuggestion, 'code' | 'competence'>) => `${item.code}|${item.competence}`;

/** Lectures gardées : celles dont aucune proposition structurée ne vise la même case. */
export function readWithoutStructuredOverlap(read: readonly TaxSuggestion[], suggestions: readonly TaxSuggestion[]): TaxSuggestion[] {
    const structured = new Set(suggestions.filter(isStructuredSuggestion).map(cellOf));
    return read.filter((item) => !structured.has(cellOf(item)));
}
