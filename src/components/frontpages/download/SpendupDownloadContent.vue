<script setup lang="ts">
/**
 * Page Téléchargements : même gabarit que Fonctionnalités et À propos (scss/frontpages/_page-blocks.scss).
 * Hero avec l'installeur Windows → 01 installation → 02 bon à savoir → 03 l'application → 04 mises à jour
 * → appel final pour les autres appareils (navigateur). Textes sous `landing.download`.
 * Chaque point décrit le MSI publié ou le code de l'app de bureau : à relire si l'un des deux change
 * (signature, mise à jour automatique, langue de l'assistant).
 */
import { computed } from 'vue';
import { ArrowRightIcon, BrandWindowsIcon } from 'vue-tabler-icons';
import { APP_SCREENSHOTS_PATH as SHOTS } from '@/data/front-pages/spendup-additional-domains';
import { getWindowsDownloadUrl, WINDOWS_INSTALLER_SIZE_MB } from '@/utils/helpers/windows-installer-helpers';
import { useLandingI18n } from '@/components/frontpages/i18n/landing-i18n';
import AppButton from '@/components/shared/button/AppButton.vue';

const { t } = useLandingI18n();
const windowsDownloadUrl = getWindowsDownloadUrl();

interface SectionConfig {
    /** Ancre de la section (inchangée d'une langue à l'autre). */
    id: string;
    /** Clé des textes sous `landing.download.sections`. */
    key: string;
    number: string;
    items: string[];
    /** Étapes à suivre dans l'ordre : liste ordonnée. */
    ordered?: boolean;
    /** Composition de la section (voir _page-blocks.scss) ; par défaut, intitulé fixé à gauche. */
    layout?: Array<'wide' | 'flip' | 'numbered'>;
}

const configs: SectionConfig[] = [
    {
        id: 'installation',
        key: 'install',
        number: '01',
        layout: ['wide', 'numbered'],
        ordered: true,
        items: ['download', 'open', 'wizard', 'signIn']
    },
    { id: 'bon-a-savoir', key: 'notes', number: '02', items: ['warning', 'admin', 'english', 'webview'] },
    { id: 'application', key: 'app', number: '03', layout: ['flip'], items: ['window', 'notifications', 'documents', 'google'] },
    { id: 'mises-a-jour', key: 'updates', number: '04', layout: ['wide'], items: ['download', 'replace', 'data'] }
];

const sections = computed(() =>
    configs.map(({ key, items, ...config }) => {
        const base = `landing.download.sections.${key}`;
        return {
            ...config,
            kicker: t(`${base}.kicker`),
            title: t(`${base}.title`),
            lead: t(`${base}.lead`),
            items: items.map((item) => ({
                key: item,
                title: t(`${base}.items.${item}.title`),
                text: t(`${base}.items.${item}.text`)
            }))
        };
    })
);

const requirements = computed(() =>
    ['system', 'file', 'rights', 'internet'].map((key) => ({
        key,
        text: t(`landing.download.hero.requirements.${key}`, { size: WINDOWS_INSTALLER_SIZE_MB })
    }))
);
</script>

<template>
    <div class="page download-page">
        <section class="page-hero">
            <div class="s-container">
                <div class="s-grid page-hero__grid">
                    <div class="page-hero__copy">
                        <h1 class="s-display su-hero-in">{{ t('landing.download.hero.title') }}</h1>
                        <p class="s-lead su-hero-in" style="--su-in-delay: 120ms">
                            {{ t('landing.download.hero.lead') }}
                        </p>
                        <div class="s-actions su-hero-in" style="--su-in-delay: 180ms">
                            <AppButton
                                color="primary"
                                size="x-large"
                                flat
                                class="text-none"
                                :href="windowsDownloadUrl"
                                download
                                data-test="download-windows"
                            >
                                <BrandWindowsIcon size="18" class="me-2" />
                                {{ t('landing.download.hero.button') }}
                            </AppButton>
                            <a href="#autres-appareils" class="page-block__link">{{ t('landing.download.hero.otherDevices') }}</a>
                        </div>
                        <ul
                            class="s-rules w-100 su-hero-in"
                            style="--su-in-delay: 210ms"
                            :aria-label="t('landing.download.hero.requirementsLabel')"
                        >
                            <li v-for="requirement in requirements" :key="requirement.key">{{ requirement.text }}</li>
                        </ul>
                        <ol
                            class="page-hero__index su-hero-in"
                            style="--su-in-delay: 240ms"
                            :aria-label="t('landing.common.sectionsLabel')"
                        >
                            <li v-for="section in sections" :key="section.id">
                                <a :href="`#${section.id}`"
                                    ><b>{{ section.number }}</b> {{ section.kicker }}</a
                                >
                            </li>
                        </ol>
                    </div>

                    <figure class="s-figure page-hero__visual page-hero__visual--wide su-hero-visual-in" style="--su-in-delay: 160ms">
                        <img :src="`${SHOTS}/dashboard.webp`" :alt="t('landing.home.hero.desktopAlt')" width="2160" height="1350" />
                    </figure>
                </div>
            </div>
        </section>

        <section
            v-for="(section, index) in sections"
            :id="section.id"
            :key="section.id"
            class="s-section page-block"
            :class="[{ 'page-block--tint': index % 2 === 0 }, ...(section.layout ?? []).map((variant) => `page-block--${variant}`)]"
        >
            <div class="s-container">
                <div class="s-grid page-block__grid">
                    <div v-reveal class="page-block__intro">
                        <span class="s-kicker"
                            ><b>{{ section.number }}</b> {{ section.kicker }}</span
                        >
                        <h2 class="s-h2">{{ section.title }}</h2>
                        <p>{{ section.lead }}</p>
                    </div>

                    <div v-reveal class="page-block__body">
                        <component :is="section.ordered ? 'ol' : 'ul'" class="page-block__list">
                            <li v-for="item in section.items" :key="item.key">
                                <h3>{{ item.title }}</h3>
                                <p>{{ item.text }}</p>
                            </li>
                        </component>
                    </div>
                </div>
            </div>
        </section>

        <section id="autres-appareils" class="page-final">
            <div class="s-container">
                <div v-reveal class="s-grid page-final__grid">
                    <h2 class="page-final__title s-display">
                        {{ t('landing.download.final.title') }} <span>{{ t('landing.download.final.titleAccent') }}</span>
                    </h2>
                    <div class="page-final__side">
                        <p>{{ t('landing.download.final.text') }}</p>
                        <div class="s-actions">
                            <AppButton color="white" size="x-large" flat class="text-none" :href="$crossHref('app', '/auth?tab=register')">
                                {{ t('landing.common.createSpace') }}
                                <ArrowRightIcon size="18" class="ms-3" />
                            </AppButton>
                            <a :href="$crossHref('app', '/auth?tab=login')" class="page-final__link">{{
                                t('landing.download.final.logIn')
                            }}</a>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    </div>
</template>

<style scoped lang="scss">
@use '@/scss/frontpages/page-blocks';

/* « Téléchargements », un seul mot : à la taille du gabarit, il dépasse dans la marge des plus petits téléphones. */
@media (max-width: 339px) {
    .page-hero .s-display {
        font-size: 36px;
    }
}
</style>
