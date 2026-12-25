import { formatSwissNumber } from '@/features/accounts/format';
import type { ExchangeRate, ExchangeRates, Money } from '@/features/exchange-rates/types';

/** Arrondi au centime, la moitié s'éloignant de zéro (règle de l'API). */
export function roundCents(value: number): number {
    // 1e-7 : un demi-centime exact est rarement représentable (1.005 × 100 = 100.49999999999999)
    const cents = Math.round(Math.abs(value) * 100 + 1e-7) / 100;
    return value < 0 && cents !== 0 ? -cents : cents;
}

/** Montant converti, arrondi une seule fois. */
export function convertAmount(amount: number, rate: number): number {
    return roundCents(amount * rate);
}

/** Cours d'une devise vers la devise de base ; `null` sans cours connu. */
export function findRate(rates: ExchangeRates | null | undefined, currency: string): ExchangeRate | null {
    return rates?.rates.find((item) => item.currency === currency) ?? null;
}

/** Montant dans une devise ; `null` sans cours connu. */
export function amountIn(target: string, row: Money, rates: readonly ExchangeRate[]): number | null {
    if (row.currency === target) return row.amount;
    const rate = rates.find((item) => item.currency === row.currency);
    return rate ? convertAmount(row.amount, rate.rate) : null;
}

/**
 * Total de soldes dans une devise, comme l'API : chaque montant est converti puis additionné. Rend aussi les cours utilisés et,
 * par devise, les montants sans cours connu, absents du total.
 */
export function convertedTotal(target: string, rows: readonly Money[], rates: readonly ExchangeRate[]) {
    const missing = new Map<string, number>();
    let total = 0;
    for (const row of rows) {
        const amount = amountIn(target, row, rates);
        if (amount === null) missing.set(row.currency, roundCents((missing.get(row.currency) ?? 0) + row.amount));
        else total += amount;
    }
    return {
        total: roundCents(total),
        rates: rates.filter((rate) => rows.some((row) => row.currency === rate.currency)),
        missing: [...missing].map(([currency, amount]): Money => ({ currency, amount }))
    };
}

/**
 * Taux réellement obtenu sur un change, hors frais : `1 devise débitée = taux devise reçue`, 6 décimales.
 * `null` si un montant manque ou si les frais mangent tout le montant débité.
 */
export function obtainedRate(debited: number | null, fee: number | null, received: number | null): number | null {
    if (debited == null || received == null || received <= 0) return null;
    const exchanged = roundCents(debited - (fee ?? 0));
    if (exchanged <= 0) return null;
    return Math.round((received / exchanged) * 1_000_000) / 1_000_000;
}

/** Montant reçu proposé au cours donné ; `null` si rien n'est à changer. */
export function proposedReceived(debited: number | null, fee: number | null, rate: ExchangeRate | null): number | null {
    if (debited == null || !rate) return null;
    const exchanged = roundCents(debited - (fee ?? 0));
    return exchanged > 0 ? convertAmount(exchanged, rate.rate) : null;
}

/** Taux affiché : 4 décimales au moins, 6 au plus. */
export function formatRate(rate: number): string {
    return formatSwissNumber(rate, { minimumFractionDigits: 4, maximumFractionDigits: 6 });
}
