import { resolveFormatLocale } from '@/features/user-settings/display-preferences';
import { projectionEndDate } from './engine';
import {
    PROJECTION_AMOUNT_MAX,
    PROJECTION_HORIZON_MAX,
    PROJECTION_HORIZON_MIN,
    PROJECTION_INTERVAL_MAX,
    PROJECTION_LABEL_MAX,
    PROJECTION_NAME_MAX,
    type ImportProjectionLinesPayload,
    type ProjectionImportCandidate,
    type ProjectionLine,
    type ProjectionRecurrence,
    type SaveProjectionLinePayload
} from './types';

const YMD_RE = /^(\d{4})-(\d{2})-(\d{2})/;

/** Date `YYYY-MM-DD` au format de l'utilisateur (« 12 déc. 2026 »). */
export function formatProjectionDate(value: string | null | undefined, locale?: string): string {
    if (!value) return '';
    const match = YMD_RE.exec(value.trim());
    if (!match) return value;
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12);
    return new Intl.DateTimeFormat(resolveFormatLocale(locale), { dateStyle: 'medium' }).format(date);
}

/** Mois civil (« janv. 2027 »). */
export function formatProjectionMonth(year: number, month: number, locale?: string): string {
    return new Intl.DateTimeFormat(resolveFormatLocale(locale), { month: 'short', year: 'numeric' }).format(
        new Date(year, month - 1, 1, 12)
    );
}

/** Montant saisi : apostrophes et espaces ignorés, virgule décimale permise. Vide = `null`, illisible = `NaN`. */
export function parseProjectionAmount(raw: string): number | null {
    const text = raw.replace(/[’'`\s]/g, '').replace(',', '.');
    if (!text) return null;
    if (!/^-?\d+(\.\d+)?$/.test(text)) return Number.NaN;
    return Number(text);
}

/** Montant pour un champ (`1234.5`), vide pour 0 si demandé. */
export function amountToText(value: number, emptyWhenZero = false): string {
    if (emptyWhenZero && value === 0) return '';
    return String(value);
}

export function isMonthlyRecurrence(recurrence: ProjectionRecurrence): boolean {
    return recurrence !== 'aucun' && recurrence !== 'hebdomadaire';
}

/** Lignes dans l'ordre d'affichage, groupées Entrées / Sorties. */
export function splitLines(lines: ProjectionLine[]): { inflows: ProjectionLine[]; outflows: ProjectionLine[] } {
    const ordered = [...lines].sort((a, b) => a.sortOrder - b.sortOrder);
    return { inflows: ordered.filter((l) => l.isInflow), outflows: ordered.filter((l) => !l.isInflow) };
}

export interface ProjectionFormFields {
    name: string;
    horizonText: string;
    startDate: string;
}

export type ProjectionFormIssue = 'nameRequired' | 'nameTooLong' | 'horizonInvalid' | 'startDateRequired';

export function horizonOf(text: string): number | null {
    const value = Number(text.trim());
    return Number.isInteger(value) && value >= PROJECTION_HORIZON_MIN && value <= PROJECTION_HORIZON_MAX ? value : null;
}

export function projectionFormIssue(fields: ProjectionFormFields): ProjectionFormIssue | null {
    const name = fields.name.trim();
    if (!name) return 'nameRequired';
    if (name.length > PROJECTION_NAME_MAX) return 'nameTooLong';
    if (horizonOf(fields.horizonText) === null) return 'horizonInvalid';
    if (!YMD_RE.test(fields.startDate)) return 'startDateRequired';
    return null;
}

/** Fin affichée pendant la saisie (« jusqu'au … »), `null` si l'horizon est illisible. */
export function previewEndDate(startDate: string, horizonText: string): string | null {
    const horizon = horizonOf(horizonText);
    return horizon !== null && YMD_RE.test(startDate) ? projectionEndDate(startDate, horizon) : null;
}

export interface ProjectionLineFields {
    label: string;
    amountText: string;
    isInflow: boolean;
    firstDate: string;
    recurrence: ProjectionRecurrence;
    intervalText: string;
    endDate: string | null;
    isEnabled: boolean;
}

export type ProjectionLineIssue =
    | 'labelRequired'
    | 'labelTooLong'
    | 'amountInvalid'
    | 'amountTooLarge'
    | 'firstDateRequired'
    | 'intervalInvalid'
    | 'endBeforeFirst';

/** Contrôle du formulaire d'une ligne (mêmes règles que l'API). */
export function projectionLineIssue(fields: ProjectionLineFields): ProjectionLineIssue | null {
    const label = fields.label.trim();
    if (!label) return 'labelRequired';
    if (label.length > PROJECTION_LABEL_MAX) return 'labelTooLong';
    const amount = parseProjectionAmount(fields.amountText);
    if (amount === null || Number.isNaN(amount) || amount <= 0) return 'amountInvalid';
    if (amount > PROJECTION_AMOUNT_MAX) return 'amountTooLarge';
    if (!YMD_RE.test(fields.firstDate)) return 'firstDateRequired';
    if (fields.recurrence === 'moisPersonnalise') {
        const interval = Number(fields.intervalText.trim());
        if (!Number.isInteger(interval) || interval < 1 || interval > PROJECTION_INTERVAL_MAX) return 'intervalInvalid';
    }
    if (fields.recurrence !== 'aucun' && fields.endDate && fields.endDate < fields.firstDate) return 'endBeforeFirst';
    return null;
}

/** Corps envoyé à l'API ; à appeler après `projectionLineIssue`. */
export function lineFieldsToPayload(fields: ProjectionLineFields): SaveProjectionLinePayload {
    const recurring = fields.recurrence !== 'aucun';
    return {
        label: fields.label.trim(),
        amount: parseProjectionAmount(fields.amountText) ?? 0,
        isInflow: fields.isInflow,
        firstDate: fields.firstDate,
        recurrence: fields.recurrence,
        intervalMonths: fields.recurrence === 'moisPersonnalise' ? Number(fields.intervalText.trim()) : null,
        endDate: recurring && fields.endDate ? fields.endDate : null,
        isEnabled: fields.isEnabled
    };
}

export function lineToFields(line: ProjectionLine): ProjectionLineFields {
    return {
        label: line.label,
        amountText: amountToText(line.amount),
        isInflow: line.isInflow,
        firstDate: line.firstDate,
        recurrence: line.recurrence,
        intervalText: line.intervalMonths ? String(line.intervalMonths) : '2',
        endDate: line.endDate,
        isEnabled: line.isEnabled
    };
}

/** Ligne enregistrée → corps d'écriture, champs repris tels quels (interrupteur, duplication). */
export function lineToPayload(line: ProjectionLine): SaveProjectionLinePayload {
    const recurring = line.recurrence !== 'aucun';
    return {
        label: line.label,
        amount: line.amount,
        isInflow: line.isInflow,
        firstDate: line.firstDate,
        recurrence: line.recurrence,
        intervalMonths: line.recurrence === 'moisPersonnalise' ? line.intervalMonths : null,
        endDate: recurring ? line.endDate : null,
        isEnabled: line.isEnabled
    };
}

/** Libellé d'une copie : « Loyer (copie) », raccourci pour rester sous la limite. */
export function copyLabel(label: string, suffix: string): string {
    const base = label.trim();
    if (base.length + suffix.length <= PROJECTION_LABEL_MAX) return base + suffix;
    return base.slice(0, Math.max(0, PROJECTION_LABEL_MAX - suffix.length)).trimEnd() + suffix;
}

/** Clé d'un candidat (un revenu et une charge peuvent partager un `publicId` dans deux tables). */
export const importKey = (candidate: Pick<ProjectionImportCandidate, 'kind' | 'publicId'>) => `${candidate.kind}:${candidate.publicId}`;

/** Candidats cochés et importables. */
function chosenCandidates(candidates: ProjectionImportCandidate[], selected: Iterable<string>): ProjectionImportCandidate[] {
    const keys = new Set(selected);
    return candidates.filter((c) => c.importable && keys.has(importKey(c)));
}

/** Lignes créées par l'import : une par récurrence, une de plus par hausse datée dans l'horizon. */
export function importLineCount(candidates: ProjectionImportCandidate[], selected: Iterable<string>): number {
    return chosenCandidates(candidates, selected).reduce((sum, c) => sum + 1 + c.priceChanges.length, 0);
}

/** Corps de l'import : identifiants séparés par type. */
export function importPayload(candidates: ProjectionImportCandidate[], selected: Iterable<string>): ImportProjectionLinesPayload {
    const chosen = chosenCandidates(candidates, selected);
    return {
        recurringExpensePublicIds: chosen.filter((c) => c.kind === 'recurringExpense').map((c) => c.publicId),
        recurringIncomePublicIds: chosen.filter((c) => c.kind === 'recurringIncome').map((c) => c.publicId)
    };
}

type Translate = (key: string, values?: Record<string, unknown>) => string;

/** Cadence lisible (« Mensuel dès le 25 janv. 2027, jusqu'au 30 juin 2027 ») d'une ligne ou d'un candidat à l'import. */
export function cadenceText(
    t: Translate,
    formatDate: (value: string) => string,
    item: { recurrence: ProjectionRecurrence; intervalMonths: number | null; firstDate: string; endDate: string | null }
): string {
    const first = formatDate(item.firstDate);
    let text =
        item.recurrence === 'aucun'
            ? t('projections.cadence.once', { date: first })
            : item.recurrence === 'moisPersonnalise'
              ? t('projections.cadence.everyN', { n: item.intervalMonths ?? 1, date: first })
              : t(`projections.cadence.${item.recurrence}`, { date: first });
    if (item.recurrence !== 'aucun' && item.endDate) text += `, ${t('projections.cadence.until', { date: formatDate(item.endDate) })}`;
    return text;
}
