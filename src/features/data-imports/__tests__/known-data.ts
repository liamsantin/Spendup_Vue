/** Un compte Spendup minimal, et la lecture d'un fichier écrit dans le test. */
import type { KnownData } from '@/features/data-imports/definitions/world';
import { detectMapping, type TableMapping } from '@/features/data-imports/mapping';
import { buildPlan, type ImportPlan, type PlanChoices, type PlanLine } from '@/features/data-imports/plan';
import { readCsvTable } from '@/features/data-imports/reading/read-file';
import type { SourceTable } from '@/features/data-imports/reading/table';

const saved = { createdAt: '2026-01-01T00:00:00Z', updatedAt: null };

export function knownData(overrides: Partial<KnownData> = {}): KnownData {
    const child = { icone: null, color: null, type: 'depense' as const, children: [], ...saved };
    return {
        category: [
            {
                ...child,
                publicId: 'cat-housing',
                name: 'Logement',
                parentPublicId: null,
                color: '#336699',
                children: [{ ...child, publicId: 'cat-rent', name: 'Loyer', parentPublicId: 'cat-housing' }]
            },
            { ...child, publicId: 'cat-salary', name: 'Salaire', type: 'revenu', parentPublicId: null }
        ],
        tag: [{ ...saved, publicId: 'tag-1', name: 'Vacances', color: null, transactionCount: 0, recurringExpenseCount: 0 }],
        account: [
            {
                ...saved,
                publicId: 'acc-main',
                name: 'Compte privé',
                institutionTierPublicId: null,
                institutionName: null,
                bank: null,
                type: 'courant',
                currency: 'CHF',
                initialBalance: 100,
                iban: 'CH9300762011623852957',
                accountNumber: null,
                color: null,
                isPrimary: true,
                isActive: true,
                isOwned: true,
                myRole: 'owner',
                hiddenFields: [],
                currentBalance: 100
            }
        ],
        tier: [],
        paymentMethod: [
            {
                ...saved,
                publicId: 'pm-visa',
                accountPublicId: 'acc-main',
                type: 'carte',
                label: 'Visa',
                reference: null,
                lastFourDigits: '4242',
                expirationDate: null,
                isActive: true
            }
        ],
        rule: [],
        recurringExpense: [],
        recurringIncome: [],
        budget: [],
        goal: [],
        banks: new Map([['postfinance', { bankPublicId: 'bank-pf', name: 'PostFinance AG' } as never]]),
        currency: 'CHF',
        today: '2026-06-15',
        ...overrides
    };
}

let nextTable = 0;

export function table(name: string, ...lines: string[]): SourceTable {
    return { id: nextTable++, ...readCsvTable(new TextEncoder().encode(lines.join('\n')), name) };
}

export const NO_CHOICES: PlanChoices = { policy: 'ignore', policies: {}, excluded: new Set(), edits: {} };

export function planOf(
    tables: SourceTable | SourceTable[],
    options: { known?: KnownData; choices?: Partial<PlanChoices>; mapping?: Partial<TableMapping> } = {}
): ImportPlan {
    const sources = [tables].flat().map((item) => ({ table: item, mapping: { ...detectMapping(item), ...options.mapping } }));
    return buildPlan(sources, options.known ?? knownData(), { ...NO_CHOICES, ...options.choices });
}

export function line(plan: ImportPlan, title: string): PlanLine {
    const found = plan.lines.filter((item) => item.title === title);
    if (found.length !== 1) throw new Error(`${found.length} lignes « ${title} » : ${plan.lines.map((item) => item.title).join(', ')}`);
    return found[0];
}

export function messages(item: PlanLine): string[] {
    return item.issues.map((entry) => `${entry.level} ${entry.field ?? '-'} ${entry.message.key.split('.').pop()}`);
}
