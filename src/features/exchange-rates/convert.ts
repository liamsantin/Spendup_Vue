import { formatSwissNumber } from '@/features/accounts/format';
import type { ExchangeRate, ExchangeRates } from '@/features/exchange-rates/types';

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
