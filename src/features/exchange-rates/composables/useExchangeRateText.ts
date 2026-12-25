import { useI18n } from 'vue-i18n';
import { isDemoSession } from '@/features/demo/session';
import { formatRate } from '@/features/exchange-rates/convert';
import type { ExchangeRate, ExchangeRateSource } from '@/features/exchange-rates/types';
import { resolveFormatLocale } from '@/features/user-settings/display-preferences';

/** Textes d'un cours : le taux, son jour et sa source (la BCE doit être citée partout où un de ses cours sert). */
export function useExchangeRateText() {
    const { t, locale } = useI18n();

    function dateText(ymd: string): string {
        const date = new Date(`${ymd.slice(0, 10)}T12:00:00Z`);
        if (Number.isNaN(date.getTime())) return ymd;
        return new Intl.DateTimeFormat(resolveFormatLocale(locale.value), { dateStyle: 'medium', timeZone: 'UTC' }).format(date);
    }

    /** « 1 EUR = 0.9281 CHF » */
    function quote(from: string, to: string, rate: number): string {
        return t('exchangeRates.quote', { from, to, rate: formatRate(rate) });
    }

    /** « Source : BCE » */
    function sourceText(source: ExchangeRateSource): string {
        return t(`exchangeRates.sources.${source}`);
    }

    /** « cours du 18 déc. 2026 · Source : BCE » */
    function origin(rateDate: string, source: ExchangeRateSource): string {
        return `${t('exchangeRates.dated', { date: dateText(rateDate) })} · ${sourceText(source)}`;
    }

    /** « Montants en EUR convertis : 1 EUR = 0.9281 CHF · cours du 18 déc. 2026 · Source : BCE. » */
    function converted(rate: ExchangeRate, total: string): string {
        return t('exchangeRates.convertedAt', {
            currency: rate.currency,
            quote: quote(rate.currency, total, rate.rate),
            origin: origin(rate.rateDate, rate.source)
        });
    }

    /**
     * Source des totaux convertis jour par jour, dont la réponse ne porte pas de cours (mois, budgets, prévisions).
     * Elle forme une phrase à elle seule, d'où la majuscule.
     */
    function defaultSource(): string {
        const text = sourceText(isDemoSession() ? 'demo' : 'ecb');
        return text.charAt(0).toLocaleUpperCase(locale.value) + text.slice(1);
    }

    return { quote, origin, converted, sourceText, defaultSource };
}
