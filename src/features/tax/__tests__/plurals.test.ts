import { shallowMount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { createI18n } from 'vue-i18n';
import TaxImportReview from '@/features/tax/components/TaxImportReview.vue';
import type { ReadLine } from '@/features/tax/reader/types';
import de from '@/utils/locales/de.json';
import en from '@/utils/locales/en.json';
import fr from '@/utils/locales/fr.json';
import it_ from '@/utils/locales/it.json';
import AppHelpPage from '@/views/app/aide/AppHelpPage.vue';

const doneCount = ref(1);
vi.mock('@/features/onboarding/composables/useOnboarding', () => ({
    useOnboarding: () => ({ ready: ref(true), doneCount, load: vi.fn() })
}));
vi.mock('vue-router', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-router')>()),
    useRoute: () => ({ query: {} })
}));

const plugin = (locale: string) =>
    createI18n({ legacy: false, locale, messages: { de, en, fr, it: it_ } as never, missingWarn: false, fallbackWarn: false });

function unmapped(locale: string, count: number) {
    const lines = Array.from(
        { length: count },
        (_, i) => ({ code: String(i), person: '1', label: 'Ligne', amount: 1, page: 1 }) as unknown as ReadLine
    );
    return shallowMount(TaxImportReview, {
        props: { profileLabel: 'VD', canton: 'VD', year: 2025, items: [], totals: [], unmapped: lines },
        global: { plugins: [plugin(locale)] }
    })
        .find('summary')
        .text();
}

function progress(locale: string, count: number) {
    doneCount.value = count;
    const stubs = { AppPageShell: { template: '<div><slot /></div>' }, RouterLink: true };
    return shallowMount(AppHelpPage, { global: { plugins: [plugin(locale)], stubs } })
        .find('header p')
        .text();
}

describe('accords au pluriel', () => {
    it('lignes du PDF sans équivalent, dans les quatre langues', () => {
        expect(unmapped('fr', 1)).toMatch(/^1 ligne lue /);
        expect(unmapped('fr', 3)).toMatch(/^3 lignes lues /);
        expect(unmapped('de', 3)).toMatch(/^3 gelesene Zeilen /);
        expect(unmapped('it', 3)).toMatch(/^3 righe lette /);
        expect(unmapped('en', 3)).toMatch(/^3 lines /);
    });

    it('étapes faites sur la page Aide', () => {
        expect(progress('fr', 1)).toMatch(/^1 étape faite /);
        expect(progress('fr', 3)).toMatch(/^3 étapes faites /);
        expect(progress('it', 3)).toMatch(/^3 passi .* completati$/);
    });
});
