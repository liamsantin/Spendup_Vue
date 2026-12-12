/**
 * Lignes lisibles d'une copie datée (établissement, référence, montant, détails), partagées par l'écran du dossier et sa
 * vue d'impression.
 */
import { formatLegacyAmount, formatLegacyDate } from '@/features/legacy/format';
import type { LegacySnapshot } from '@/features/legacy/snapshot';

export type LegacySnapshotRow = { key: string; label: string; value: string };

type Translate = (key: string) => string;

/** Détails connus (libellé traduit) ; une clé inconnue s'affiche telle quelle. */
const DETAIL_KEYS = new Set([
    'account',
    'symbol',
    'quantity',
    'pillar',
    'model',
    'endDate',
    'renewalDate',
    'dueDate',
    'documentDate',
    'direction',
    'phone',
    'email',
    'avsMonthlyPension',
    'lppCapital',
    'lppAnnualPension',
    'pillar3aCapital',
    'cancellationDeadline',
    'nextPossibleEnd'
]);
const DATE_KEYS = new Set(['endDate', 'renewalDate', 'dueDate', 'documentDate', 'cancellationDeadline', 'nextPossibleEnd']);
const AMOUNT_KEYS = new Set(['avsMonthlyPension', 'lppCapital', 'lppAnnualPension', 'pillar3aCapital']);

function detailValue(key: string, value: string, t: Translate, locale: string): string {
    if (DATE_KEYS.has(key)) return formatLegacyDate(value, locale);
    if (AMOUNT_KEYS.has(key) && Number.isFinite(Number(value))) return formatLegacyAmount(Number(value), 'CHF', locale);
    if (key === 'direction' && (value === 'lent' || value === 'borrowed')) return t(`legacyPage.snapshot.direction.${value}`);
    return value;
}

/** Lignes d'une copie, dans l'ordre : établissement, référence, montant indicatif, puis détails. */
export function legacySnapshotRows(snapshot: LegacySnapshot | null, t: Translate, locale: string): LegacySnapshotRow[] {
    if (!snapshot) return [];
    const rows: LegacySnapshotRow[] = [];
    if (snapshot.institution) rows.push({ key: 'institution', label: t('legacyPage.snapshot.institution'), value: snapshot.institution });
    if (snapshot.reference) rows.push({ key: 'reference', label: t('legacyPage.snapshot.reference'), value: snapshot.reference });
    if (snapshot.amount != null) {
        rows.push({
            key: 'amount',
            label: t('legacyPage.snapshot.amount'),
            value: formatLegacyAmount(snapshot.amount, snapshot.currency, locale)
        });
    }
    for (const [key, value] of Object.entries(snapshot.details ?? {})) {
        rows.push({
            key,
            label: DETAIL_KEYS.has(key) ? t(`legacyPage.snapshot.details.${key}`) : key,
            value: detailValue(key, value, t, locale)
        });
    }
    return rows;
}
