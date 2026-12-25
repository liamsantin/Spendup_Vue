import type { Account, Currency } from '@/features/accounts/types';
import { obtainedRate, roundCents } from '@/features/exchange-rates/convert';
import type { ExchangeRate, ExchangeRates } from '@/features/exchange-rates/types';
import type { Transaction, TransactionExchange } from '@/features/transactions/types';
import { AppError } from '@/utils/errors/app-error';

/**
 * Cours figés du mode démo, pour un euro : la démo n'appelle aucun service. Ce ne sont pas des cours de la BCE, donc ils ne
 * la citent pas (`source: 'demo'`).
 */
const PER_EURO: Record<Currency, number> = { CHF: 0.93, EUR: 1, GBP: 0.87, USD: 1.17 };

function perEuro(currency: string): number | null {
    return PER_EURO[currency as Currency] ?? null;
}

/** Montant converti, arrondi une fois ; `null` pour une devise sans cours. */
export function demoConvert(amount: number, from: string, to: string): number | null {
    if (from === to) return amount;
    const [source, target] = [perEuro(from), perEuro(to)];
    return source == null || target == null ? null : roundCents((amount * target) / source);
}

/** Dernier jour ouvré, comme les cours de référence : un samedi ou un dimanche lit le vendredi. */
function lastRateDay(ymd: string): string {
    const date = new Date(`${ymd}T12:00:00Z`);
    const weekday = date.getUTCDay();
    date.setUTCDate(date.getUTCDate() - (weekday === 0 ? 2 : weekday === 6 ? 1 : 0));
    return date.toISOString().slice(0, 10);
}

/** Cours d'une devise vers une autre (10 décimales) et son jour ; `null` pour une devise sans cours. */
export function demoRate(currency: string, base: string, date: string): ExchangeRate | null {
    const [source, target] = [perEuro(currency), perEuro(base)];
    if (source == null || target == null) return null;
    return { currency, rate: Number((target / source).toFixed(10)), rateDate: lastRateDay(date), source: 'demo' };
}

/** Total de soldes et cours des autres devises qu'il comprend, comme `ConvertedTotals` de l'API : chacun converti puis additionné. */
export function demoConvertedTotals<T extends { currency: string }>(rows: readonly T[], base: string, today: string) {
    const others = [...new Set(rows.map((row) => row.currency))].filter((currency) => currency !== base).sort();
    return {
        sum: (part: readonly T[], amountOf: (row: T) => number) =>
            roundCents(part.reduce((total, row) => total + (demoConvert(amountOf(row), row.currency, base) ?? 0), 0)),
        converted: others.flatMap((currency) => demoRate(currency, base, today) ?? [])
    };
}

/** `GET /api/exchange-rates` */
export function demoExchangeRates(base: string, date: string | null, today: string): ExchangeRates {
    if (perEuro(base) == null) throw new AppError('Devise non prise en charge (CHF, EUR, USD, GBP).', 400);
    const day = date || today;
    if (day > today) throw new AppError('La date ne peut pas être dans le futur.', 400);
    const rates = (Object.keys(PER_EURO) as Currency[])
        .filter((currency) => currency !== base)
        .sort()
        .flatMap((currency) => demoRate(currency, base, day) ?? []);
    return { base, date: day, rates };
}

/** Change d'un transfert, contrôlé comme par l'API : obligatoire entre deux devises, refusé partout ailleurs. */
export function resolveDemoExchange(
    source: Pick<Account, 'currency'>,
    target: Pick<Account, 'currency'> | null,
    amount: number,
    body: { counterpartyAmount?: number | null; feeAmount?: number | null }
): TransactionExchange | null {
    if (!target || target.currency === source.currency) {
        if (body.counterpartyAmount == null && body.feeAmount == null) return null;
        throw new AppError('Le montant reçu et les frais de change ne sont acceptés que pour un transfert entre devises.', 400);
    }
    if (body.counterpartyAmount == null) {
        throw new AppError(
            'Un transfert entre devises différentes exige le montant reçu (counterpartyAmount), dans la devise du compte cible.',
            400
        );
    }
    const counterpartyAmount = roundCents(body.counterpartyAmount);
    if (counterpartyAmount <= 0) throw new AppError('Le montant de la transaction doit être strictement positif.', 400);
    const feeAmount = roundCents(body.feeAmount ?? 0);
    if (feeAmount < 0) throw new AppError('Les frais de change ne peuvent pas être négatifs.', 400);
    if (feeAmount >= amount) throw new AppError('Les frais de change doivent être inférieurs au montant débité.', 400);
    return {
        counterpartyAmount,
        counterpartyCurrency: target.currency,
        feeAmount,
        rate: obtainedRate(amount, feeAmount, counterpartyAmount)
    };
}

/** Épargne d'un transfert, dans la devise voulue : ce qui est arrivé, sinon le montant débité sans les frais. */
export function savedByTransfer(tx: Pick<Transaction, 'amount' | 'currency' | 'exchange'>, currency: string): number {
    const { exchange } = tx;
    if (exchange?.counterpartyCurrency === currency && exchange.counterpartyAmount != null) return exchange.counterpartyAmount;
    return demoConvert(Math.abs(tx.amount ?? 0) - (exchange?.feeAmount ?? 0), tx.currency, currency) ?? 0;
}
