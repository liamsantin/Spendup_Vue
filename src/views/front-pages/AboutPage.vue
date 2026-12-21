<script setup lang="ts">
/**
 * Page À propos : même gabarit que Fonctionnalités et Tarifs (scss/frontpages/_page-blocks.scss).
 * Hero avec le portrait et le nom du fondateur → 01 pourquoi → 02 principes
 * → 03 ancré en Suisse → 04 transparence → appel final. Textes sous `landing.about`.
 */
import { computed } from 'vue';
import { ArrowRightIcon } from 'vue-tabler-icons';
import { isPricingPageEnabled } from '@/utils/helpers/pricing-helpers';
import AnnounceBar from '@/components/frontpages/layout/AnnounceBar.vue';
import Header from '@/components/frontpages/layout/Header.vue';
import Footer from '@/components/frontpages/layout/Footer.vue';
import founderPhoto from '@/assets/images/profile/avatar/user-26.jpg';
import { useLandingI18n } from '@/components/frontpages/i18n/landing-i18n';
import AppButton from '@/components/shared/button/AppButton.vue';

const { t } = useLandingI18n();
const showPricing = isPricingPageEnabled();

interface SectionConfig {
    id: string;
    /** Clé des textes sous `landing.about.sections`. */
    key: string;
    number: string;
    items: string[];
    /** Une colonne pour les textes longs, deux sinon. */
    single?: boolean;
    link?: { label: string; to: string };
    /** Composition de la section (voir _page-blocks.scss) ; par défaut, intitulé fixé à gauche. */
    layout?: Array<'wide' | 'flip' | 'dark' | 'numbered'>;
}

const configs: SectionConfig[] = [
    { id: 'pourquoi', key: 'why', number: '01', layout: ['wide', 'numbered'], items: ['finding', 'idea', 'ambition'] },
    { id: 'principes', key: 'principles', number: '02', items: ['simple', 'control', 'protect', 'grow'] },
    {
        id: 'suisse',
        key: 'swiss',
        number: '03',
        layout: ['dark'],
        link: { label: 'landing.common.dataProtection', to: '/protection-des-donnees' },
        items: ['developed', 'hosted', 'law', 'encrypted']
    },
    {
        id: 'transparence',
        key: 'transparency',
        number: '04',
        layout: ['flip'],
        items: ['noBank', 'noResale', ...(showPricing ? ['pricing'] : []), 'yours', 'beta']
    }
];

const sections = computed(() =>
    configs.map((config) => {
        const base = `landing.about.sections.${config.key}`;
        return {
            id: config.id,
            number: config.number,
            layout: config.layout,
            single: config.single,
            kicker: t(`${base}.kicker`),
            title: t(`${base}.title`),
            lead: t(`${base}.lead`),
            link: config.link ? { label: t(config.link.label), to: config.link.to } : undefined,
            items: config.items.map((item) => ({
                key: item,
                title: t(`${base}.items.${item}.title`),
                // « Protéger par défaut » parle des offres quand la page Tarifs est en ligne
                text: t(`${base}.items.${item}.${item === 'protect' && showPricing ? 'textPricing' : 'text'}`)
            }))
        };
    })
);
</script>

<template>
    <div class="front-wraper page about-page">
        <AnnounceBar />
        <Header />

        <div>
            <section class="page-hero">
                <div class="s-container">
                    <div class="s-grid page-hero__grid">
                        <div class="page-hero__copy">
                            <h1 class="s-display su-hero-in">
                                {{ t('landing.about.hero.title') }} <span class="s-primary">{{ t('landing.about.hero.titleAccent') }}</span>
                            </h1>
                            <p class="s-lead su-hero-in" style="--su-in-delay: 120ms">
                                {{ t('landing.about.hero.lead') }}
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
                                <RouterLink to="/fonctionnalites" class="page-block__link">{{
                                    t('landing.common.seeFeatures')
                                }}</RouterLink>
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

                        <figure class="page-hero__visual about-poster su-hero-visual-in" style="--su-in-delay: 160ms">
                            <div class="about-poster__card">
                                <img :src="founderPhoto" :alt="t('landing.about.hero.photoAlt')" class="about-poster__photo" />
                                <div class="about-poster__plate">
                                    <span class="about-poster__kicker">{{ t('landing.about.hero.by') }}</span>
                                    <p class="about-poster__role">Liam Santin</p>
                                    <span class="about-poster__note">{{ t('landing.about.hero.role') }}</span>
                                </div>
                            </div>
                        </figure>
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
                            <ul class="page-block__list" :class="{ 'page-block__list--single': section.single }">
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
                            {{ t('landing.about.final.title') }} <span>{{ t('landing.about.final.titleAccent') }}</span>
                        </h2>
                        <div class="page-final__side">
                            <p>{{ t(showPricing ? 'landing.about.final.textPricing' : 'landing.about.final.text') }}</p>
                            <div class="s-actions">
                                <AppButton
                                    color="white"
                                    size="x-large"
                                    flat
                                    class="text-none"
                                    :href="$crossHref('app', '/auth?tab=register')"
                                >
                                    {{ t('landing.common.createSpace') }}
                                    <ArrowRightIcon size="18" class="ms-3" />
                                </AppButton>
                                <RouterLink v-if="showPricing" to="/tarifs" class="page-final__link">{{
                                    t('landing.about.final.offers')
                                }}</RouterLink>
                            </div>
                        </div>
                    </div>
                </div>
            </section>
        </div>

        <Footer />
    </div>
</template>

<style scoped lang="scss">
@use '@/scss/frontpages/page-blocks';
@use '@/scss/frontpages/pages/about';
</style>
