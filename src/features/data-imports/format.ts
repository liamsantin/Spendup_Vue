/** Textes d'un import de données : noms des types et des champs, valeurs, messages. */
import { formatSwissNumber } from '@/features/accounts/format';
import { TYPE_NAMES, fieldsOf, type AnyField } from '@/features/data-imports/definitions';
import type { DataImport } from '@/features/data-imports/api';
import type { ImportPlan } from '@/features/data-imports/plan';
import { labelOf, type DataType, type FieldValue } from '@/features/data-imports/types';
import { formatOperationDate } from '@/features/transactions/format';
import { AppError } from '@/utils/errors/app-error';

export function typeName(type: DataType, locale: string): string {
    return labelOf(TYPE_NAMES[type].labels, locale);
}

export function fieldOf(type: DataType, key: string): AnyField | undefined {
    return fieldsOf(type).find((field) => field.key === key);
}

/** Valeur de référence d'un champ → texte à lire. Un lien est déjà donné par son nom. */
export function valueText(field: AnyField, value: FieldValue, locale: string): string {
    const one = (item: string): string => {
        const choice = field.choices?.find((candidate) => candidate.value === item);
        if (choice) return labelOf(choice.labels, locale);
        if (field.kind === 'date' || field.kind === 'expiry') return formatOperationDate(item, locale);
        // Montants en clair, centimes compris : c'est le fichier que l'on contrôle.
        if (field.kind === 'amount' && item !== '') return formatSwissNumber(Number(item));
        if (field.kind === 'number' && item !== '') {
            return formatSwissNumber(Number(item), { minimumFractionDigits: 0, maximumFractionDigits: 4 });
        }
        return item;
    };
    return typeof value === 'string' ? value && one(value) : value.map(one).join(', ');
}

/** « Catégories 4 · Tiers 12 · Transactions 30 » */
export function contentSummary(item: Pick<DataImport, 'elements' | 'statements'>, locale: string): string {
    const transactions = item.statements.reduce((sum, statement) => sum + statement.transactions, 0);
    return [
        ...item.elements.map(({ type, created, updated }) => `${typeName(type, locale)} ${created + updated}`),
        ...(transactions ? [`${typeName('transaction', locale)} ${transactions}`] : [])
    ].join(' · ');
}

/** Élément que l'API a refusé : elle en donne le rang. */
export function refusedElement(error: unknown, plan: ImportPlan | null, locale: string): string | null {
    const { details } = AppError.fromUnknown(error);
    const index = details && typeof details === 'object' && 'operation' in details ? Number(details.operation) : NaN;
    const operation = plan?.operations[index];
    if (!operation) return null;
    const payload = operation.payload as { name?: string; label?: string; labelContains?: string };
    const name = payload.name ?? payload.label ?? payload.labelContains ?? '';
    return `${typeName(operation.type, locale)} : ${name}`;
}
