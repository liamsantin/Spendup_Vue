<script setup lang="ts">
/**
 * Page Fonctionnalités : un hero, puis dix sections bâties sur le même gabarit que l'accueil
 * (intitulé numéroté fixé à gauche, capture et liste à droite), puis l'appel final.
 * Chaque point décrit un écran qui existe dans l'application : rien d'annoncé à l'avance.
 * Textes sous `landing.features.sections.<clé>` (titre, intro, légende de la capture, points).
 */
import { computed } from 'vue';
import { ArrowRightIcon } from 'vue-tabler-icons';
import FeaturesHeroVisual from '@/components/frontpages/features/FeaturesHeroVisual.vue';
import { isPricingPageEnabled } from '@/utils/helpers/pricing-helpers';
import { APP_SCREENSHOTS_PATH as SHOTS } from '@/data/front-pages/spendup-additional-domains';
import { useLandingI18n } from '@/components/frontpages/i18n/landing-i18n';
import AppButton from '@/components/shared/button/AppButton.vue';

const { t } = useLandingI18n();
const showPricing = isPricingPageEnabled();

interface SectionConfig {
    /** Ancre de la section (inchangée d'une langue à l'autre). */
    id: string;
    /** Clé des textes sous `landing.features.sections`. */
    key: string;
    number: string;
    items: string[];
    /** Capture desktop, et sa version smartphone si elle existe (affichée sous 600 px). */
    shot?: { file: string; mobile?: string };
    link?: { label: string; to: string };
    /** Composition de la section (voir _page-blocks.scss) ; par défaut, intitulé fixé à gauche. */
    layout?: Array<'wide' | 'flip' | 'dark' | 'numbered'>;
}

const configs: SectionConfig[] = [
    {
        id: 'quotidien',
        key: 'daily',
        number: '01',
        layout: ['wide'],
        shot: { file: 'transactions.webp', mobile: 'mobile-transactions.webp' },
        items: ['accounts', 'imports', 'review', 'learning']
    },
    {
        id: 'organiser',
        key: 'organise',
        number: '02',
        layout: ['flip'],
        shot: { file: 'categories.webp' },
        items: ['categories', 'tags', 'tiers', 'receipts']
    },
    {
        id: 'documents',
        key: 'documents',
        number: '03',
        layout: ['wide', 'numbered'],
        items: ['qrBill', 'receipts', 'swiss', 'statements', 'capture', 'library']
    },
    {
        id: 'planifier',
        key: 'plan',
        number: '04',
        shot: { file: 'budgets.webp', mobile: 'mobile-budgets.webp' },
        items: ['budgets', 'goals', 'recurring', 'calendar']
    },
    {
        id: 'patrimoine',
        key: 'wealth',
        number: '05',
        layout: ['wide', 'numbered'],
        items: ['property', 'investments', 'valuables', 'debts']
    },
    { id: 'impots', key: 'tax', number: '06', items: ['yearly', 'guided', 'proposals', 'files'] },
    {
        id: 'calendrier',
        key: 'calendar',
        number: '07',
        layout: ['wide', 'numbered'],
        items: ['events', 'finances', 'reminders', 'budget', 'together', 'others']
    },
    { id: 'partager', key: 'share', number: '08', layout: ['flip'], items: ['friends', 'accounts', 'expenses', 'household'] },
    { id: 'proches', key: 'legacy', number: '09', items: ['prefill', 'encrypted', 'review', 'print'] },
    {
        id: 'securite',
        key: 'security',
        number: '10',
        layout: ['dark'],
        shot: { file: 'security.webp' },
        link: { label: 'landing.common.dataProtection', to: '/protection-des-donnees' },
        items: ['noCredentials', 'encrypted', 'twoFa', 'swiss']
    }
];

const sections = computed(() =>
    configs.map((config) => {
        const base = `landing.features.sections.${config.key}`;
        const lead = config.key === 'security' && showPricing ? `${base}.leadPricing` : `${base}.lead`;
        return {
            id: config.id,
            number: config.number,
            layout: config.layout,
            kicker: t(`${base}.kicker`),
            title: t(`${base}.title`),
            lead: t(lead),
            shot: config.shot ? { ...config.shot, alt: t(`${base}.alt`) } : undefined,
            link: config.link ? { label: t(config.link.label), to: config.link.to } : undefined,
            items: config.items.map((item) => ({
                key: item,
                title: t(`${base}.items.${item}.title`),
                text: t(`${base}.items.${item}.text`)
            }))
        };
    })
);
</script>

<template>
    <div class="page features-page">
        <section class="page-hero">
            <div class="s-container">
                <div class="s-grid page-hero__grid">
                    <div class="page-hero__copy">
                        <h1 class="s-display su-hero-in">
                            {{ t('landing.features.hero.title') }}
                            <span class="s-primary">{{ t('landing.features.hero.titleAccent') }}</span>
                        </h1>
                        <p class="s-lead su-hero-in" style="--su-in-delay: 120ms">
                            {{ t('landing.features.hero.lead') }}
                        </p>
                        <div class="s-actions su-hero-in" style="--su-in-delay: 180ms">
                            <AppButton
                                color="primary"
                                size="x-large"
                                flat
                                class="text-none"
                                :href="$crossHref('app', '/auth?tab=register')"
                            >
                                {{ t('landing.common.startFree') }}
                                <ArrowRightIcon size="18" class="ms-3" />
                            </AppButton>
                            <AppButton v-if="showPricing" size="x-large" variant="outlined" class="text-none" to="/tarifs">{{
                                t('landing.common.seePricing')
                            }}</AppButton>
                        </div>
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

                    <div class="page-hero__visual page-hero__visual--wide su-hero-visual-in" style="--su-in-delay: 160ms">
                        <FeaturesHeroVisual />
                    </div>
                </div>
            </div>
        </section>

        <section
            v-for="(section, index) in sections"
            :id="section.id"
            :key="section.id"
            class="s-section page-block"
            :class="[
                { 'page-block--tint': index % 2 === 0 && !section.layout?.includes('dark') },
                ...(section.layout ?? []).map((variant) => `page-block--${variant}`)
            ]"
        >
            <div class="s-container">
                <div class="s-grid page-block__grid">
                    <div v-reveal class="page-block__intro">
                        <span class="s-kicker"
                            ><b>{{ section.number }}</b> {{ section.kicker }}</span
                        >
                        <h2 class="s-h2">{{ section.title }}</h2>
                        <p>{{ section.lead }}</p>
                        <RouterLink v-if="section.link" :to="section.link.to" class="page-block__link">
                            {{ section.link.label }} <ArrowRightIcon size="14" />
                        </RouterLink>
                    </div>

                    <div v-reveal class="page-block__body">
                        <figure
                            v-if="section.shot"
                            class="s-figure page-block__figure"
                            :class="{ 'page-block__figure--phone': section.shot.mobile }"
                        >
                            <picture>
                                <source
                                    v-if="section.shot.mobile"
                                    media="(max-width: 599px)"
                                    :srcset="`${SHOTS}/${section.shot.mobile}`"
                                    width="780"
                                    height="1688"
                                />
                                <img
                                    :src="`${SHOTS}/${section.shot.file}`"
                                    :alt="section.shot.alt"
                                    width="2160"
                                    height="1350"
                                    loading="lazy"
                                />
                            </picture>
                        </figure>

                        <ul class="page-block__list">
                            <li v-for="item in section.items" :key="item.key">
                                <h3>{{ item.title }}</h3>
                                <p>{{ item.text }}</p>
                            </li>
                        </ul>
                    </div>
                </div>
            </div>
        </section>

        <section class="page-final">
            <div class="s-container">
                <div v-reveal class="s-grid page-final__grid">
                    <h2 class="page-final__title s-display">
                        {{ t('landing.features.final.title') }} <span>{{ t('landing.features.final.titleAccent') }}</span>
                    </h2>
                    <div class="page-final__side">
                        <p>{{ t(showPricing ? 'landing.common.startFreeNoCommitment' : 'landing.common.onlyEmail') }}</p>
                        <div class="s-actions">
                            <AppButton color="white" size="x-large" flat class="text-none" :href="$crossHref('app', '/auth?tab=register')">
                                {{ t('landing.common.createSpace') }}
                                <ArrowRightIcon size="18" class="ms-3" />
                            </AppButton>
                            <RouterLink v-if="showPricing" to="/tarifs" class="page-final__link">{{
                                t('landing.features.final.compare')
                            }}</RouterLink>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    </div>
</template>

<style scoped lang="scss">
@use '@/scss/frontpages/page-blocks';
</style>
