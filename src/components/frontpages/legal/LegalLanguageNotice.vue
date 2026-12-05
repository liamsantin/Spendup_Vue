<script setup lang="ts">
/**
 * Les textes juridiques n'existent qu'en français : en allemand, en italien ou en anglais, la page le dit en tête,
 * dans la langue choisie, et le texte reste celui qui fait foi.
 */
import { LanguageIcon } from 'vue-tabler-icons';
import { useLandingI18n } from '@/components/frontpages/i18n/landing-i18n';

const { t, locale } = useLandingI18n();
</script>

<template>
    <p v-if="locale !== 'fr'" class="legal-language-notice" data-test="legal-language-notice">
        <LanguageIcon size="16" aria-hidden="true" />
        {{ t('landing.languages.legalNotice') }}
    </p>
</template>

<style scoped>
.legal-language-notice {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    margin: 0 0 16px;
    padding: 6px 12px;
    border: 1px solid currentColor;
    font-size: 14px;
}
</style>
