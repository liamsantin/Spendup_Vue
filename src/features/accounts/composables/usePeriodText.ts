import { useI18n } from 'vue-i18n';
import { formatYmd } from '@/features/accounts/format';

/** « Compte courant, du 1 nov. 2026 au 30 nov. 2026 » ; sans début, « Compte courant, jusqu’au 30 nov. 2026 ». */
export function usePeriodText() {
    const { t, locale } = useI18n();
    return (account: string, from: string | null, to: string): string =>
        from
            ? t('comptesPage.reconciliation.period', { account, from: formatYmd(from, locale.value), to: formatYmd(to, locale.value) })
            : t('comptesPage.reconciliation.periodFromStart', { account, to: formatYmd(to, locale.value) });
}
