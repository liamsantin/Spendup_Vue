import { isValidYmd } from '@/features/liabilities/format';
import { isContractNoticeTerm, isContractNoticeUnit, isContractType } from './format';
import {
    CONTRACT_DEFAULT_RENEWAL_MONTHS,
    CONTRACT_NAME_MAX,
    CONTRACT_NOTES_MAX,
    CONTRACT_NOTICE_DAYS_MAX,
    CONTRACT_NOTICE_MONTHS_MAX,
    CONTRACT_NUMBER_MAX,
    CONTRACT_REMINDER_DAYS_MAX,
    CONTRACT_RENEWAL_MONTHS_MAX,
    type Contract,
    type ContractCancellationPayload,
    type ContractNoticeTerm,
    type ContractNoticeUnit,
    type ContractPayload,
    type ContractType
} from './types';

export type ContractPayloadErrorCode =
    | 'nameRequired'
    | 'nameTooLong'
    | 'typeInvalid'
    | 'startDateInvalid'
    | 'endDateInvalid'
    | 'endDateBeforeStart'
    | 'renewalMonthsInvalid'
    | 'noticeInvalid'
    | 'noticeDaysOutOfRange'
    | 'noticeMonthsOutOfRange'
    | 'reminderInvalid'
    | 'numberTooLong'
    | 'notesTooLong'
    | 'sentOnInvalid'
    | 'effectiveOnInvalid';

export type ContractFormFields = {
    name: string;
    type: ContractType | '';
    startDate: string | null;
    endDate: string | null;
    renewalAuto: boolean;
    renewalMonths: string;
    noticeValue: string;
    noticeUnit: ContractNoticeUnit;
    /** Vide = déduit par l'API. */
    noticeTerm: ContractNoticeTerm | '';
    tierPublicId: string;
    contractNumber: string;
    reminderDaysBefore: string;
    notes: string;
    expensePublicIds: string[];
    incomePublicIds: string[];
    /** Création seulement. */
    family: boolean;
};

export type ContractCancellationFields = {
    sentOn: string | null;
    effectiveOn: string | null;
    endRecurring: boolean;
    endIncomes: boolean;
};

export type BuildContractResult<T> = { ok: true; payload: T } | { ok: false; code: ContractPayloadErrorCode; field?: string };

function fail(code: ContractPayloadErrorCode, field?: string): { ok: false; code: ContractPayloadErrorCode; field?: string } {
    return field ? { ok: false, code, field } : { ok: false, code };
}

const INT_RE = /^\d+$/;

/** Entier positif ou nul ; `undefined` si vide, `null` si illisible. */
function parseInt0(raw: string): number | null | undefined {
    const trimmed = raw.trim();
    if (!trimmed) return undefined;
    if (!INT_RE.test(trimmed)) return null;
    return Number(trimmed);
}

export function emptyContractFormFields(overrides: Partial<ContractFormFields> = {}): ContractFormFields {
    return {
        name: '',
        type: '',
        startDate: null,
        endDate: null,
        renewalAuto: false,
        renewalMonths: String(CONTRACT_DEFAULT_RENEWAL_MONTHS),
        noticeValue: '',
        noticeUnit: 'days',
        noticeTerm: '',
        tierPublicId: '',
        contractNumber: '',
        reminderDaysBefore: '',
        notes: '',
        expensePublicIds: [],
        incomePublicIds: [],
        family: false,
        ...overrides
    };
}

export function contractToFormFields(contract: Contract): ContractFormFields {
    return emptyContractFormFields({
        name: contract.name,
        type: contract.type,
        startDate: contract.startDate,
        endDate: contract.endDate,
        renewalAuto: contract.renewalAuto,
        renewalMonths: String(contract.renewalMonths ?? CONTRACT_DEFAULT_RENEWAL_MONTHS),
        noticeValue: contract.noticeValue === null ? '' : String(contract.noticeValue),
        noticeUnit: contract.noticeUnit,
        noticeTerm: contract.noticeTerm ?? '',
        tierPublicId: contract.tierPublicId ?? '',
        contractNumber: contract.contractNumber ?? '',
        reminderDaysBefore: contract.reminderDaysBefore === null ? '' : String(contract.reminderDaysBefore),
        notes: contract.notes ?? '',
        expensePublicIds: contract.expenses.map((e) => e.publicId),
        incomePublicIds: contract.incomes.map((i) => i.publicId),
        family: contract.isFamily
    });
}

export function buildContractPayload(fields: ContractFormFields, options: { create: boolean }): BuildContractResult<ContractPayload> {
    const name = fields.name.trim();
    if (!name) return fail('nameRequired', 'name');
    if (name.length > CONTRACT_NAME_MAX) return fail('nameTooLong', 'name');
    if (!isContractType(fields.type)) return fail('typeInvalid', 'type');
    if (!fields.startDate || !isValidYmd(fields.startDate)) return fail('startDateInvalid', 'startDate');
    if (fields.endDate && !isValidYmd(fields.endDate)) return fail('endDateInvalid', 'endDate');
    if (fields.endDate && fields.endDate < fields.startDate) return fail('endDateBeforeStart', 'endDate');

    let renewalMonths: number | null = null;
    if (fields.renewalAuto) {
        const parsed = parseInt0(fields.renewalMonths);
        renewalMonths = parsed === undefined ? CONTRACT_DEFAULT_RENEWAL_MONTHS : parsed;
        if (renewalMonths === null || renewalMonths < 1 || renewalMonths > CONTRACT_RENEWAL_MONTHS_MAX) {
            return fail('renewalMonthsInvalid', 'renewalMonths');
        }
    }

    const unit = isContractNoticeUnit(fields.noticeUnit) ? fields.noticeUnit : 'days';
    const notice = parseInt0(fields.noticeValue);
    if (notice === null) return fail('noticeInvalid', 'noticeValue');
    if (notice !== undefined && unit === 'days' && notice > CONTRACT_NOTICE_DAYS_MAX) return fail('noticeDaysOutOfRange', 'noticeValue');
    if (notice !== undefined && unit === 'months' && notice > CONTRACT_NOTICE_MONTHS_MAX) {
        return fail('noticeMonthsOutOfRange', 'noticeValue');
    }

    const reminder = parseInt0(fields.reminderDaysBefore);
    if (reminder === null || (reminder !== undefined && reminder > CONTRACT_REMINDER_DAYS_MAX)) {
        return fail('reminderInvalid', 'reminderDaysBefore');
    }

    const number = fields.contractNumber.trim();
    if (number.length > CONTRACT_NUMBER_MAX) return fail('numberTooLong', 'contractNumber');
    const notes = fields.notes.trim();
    if (notes.length > CONTRACT_NOTES_MAX) return fail('notesTooLong', 'notes');

    const payload: ContractPayload = {
        name,
        type: fields.type,
        startDate: fields.startDate,
        endDate: fields.endDate || null,
        renewalAuto: fields.renewalAuto,
        renewalMonths,
        noticeValue: notice ?? null,
        noticeUnit: unit,
        noticeTerm: isContractNoticeTerm(fields.noticeTerm) ? fields.noticeTerm : null,
        tierPublicId: fields.tierPublicId.trim() || null,
        contractNumber: number || null,
        reminderDaysBefore: reminder ?? null,
        notes: notes || null,
        recurringExpensePublicIds: [...new Set(fields.expensePublicIds.filter(Boolean))],
        recurringIncomePublicIds: [...new Set(fields.incomePublicIds.filter(Boolean))]
    };
    if (options.create) payload.family = fields.family;
    return { ok: true, payload };
}

export function isContractFormDirty(contract: Contract, fields: ContractFormFields): boolean {
    const a = contractToFormFields(contract);
    const keys = Object.keys(a) as (keyof ContractFormFields)[];
    return keys.some((key) => {
        if (key === 'family') return false;
        if (key === 'expensePublicIds' || key === 'incomePublicIds')
            return [...a[key]].sort().join(',') !== [...fields[key]].sort().join(',');
        if (key === 'renewalMonths' && !fields.renewalAuto && !a.renewalAuto) return false;
        return String(a[key] ?? '') !== String(fields[key] ?? '');
    });
}

export function buildCancellationPayload(
    fields: ContractCancellationFields,
    today: string
): BuildContractResult<ContractCancellationPayload> {
    if (fields.sentOn && (!isValidYmd(fields.sentOn) || fields.sentOn > today)) return fail('sentOnInvalid', 'sentOn');
    if (fields.effectiveOn && !isValidYmd(fields.effectiveOn)) return fail('effectiveOnInvalid', 'effectiveOn');
    if (fields.effectiveOn && fields.effectiveOn < (fields.sentOn || today)) return fail('effectiveOnInvalid', 'effectiveOn');
    return {
        ok: true,
        payload: {
            sentOn: fields.sentOn || null,
            effectiveOn: fields.effectiveOn || null,
            endRecurring: fields.endRecurring,
            endIncomes: fields.endIncomes
        }
    };
}
