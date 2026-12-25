<script setup lang="ts">
/**
 * Page Tarifs : même gabarit que Fonctionnalités et À propos (scss/frontpages/_page-blocks.scss).
 * Hero → 01 offres → 02 comparatif → 03 inclus pour tous → 04 questions → appel final.
 * Prix et quotas : catalogue décidé côté produit (le paiement n'est pas encore branché).
 * Textes sous `landing.pricing` ; les prix restent ici.
 */
import { computed, ref } from 'vue';
import { ArrowRightIcon, CheckIcon } from 'vue-tabler-icons';
import AnnounceBar from '@/components/frontpages/layout/AnnounceBar.vue';
import Header from '@/components/frontpages/layout/Header.vue';
import Footer from '@/components/frontpages/layout/Footer.vue';
import { APP_SCREENSHOTS_PATH } from '@/data/front-pages/spendup-additional-domains';
import { useLandingI18n } from '@/components/frontpages/i18n/landing-i18n';
import AppButton from '@/components/shared/button/AppButton.vue';

const { t } = useLandingI18n();

type BillingPeriod = 'monthly' | 'yearly';
type PlanCode = 'free' | 'student' | 'plus' | 'family';

interface PlanConfig {
    code: PlanCode;
    /** Prix TTC mensuel (CHF). 0 = gratuit. */
    priceMonthly: number;
    /** Prix TTC annuel (CHF) : jusqu'à 27 % de moins que 12 mensualités. */
    priceYearly: number;
    /** Points listés : `[offre dont vient le texte, clé]` (Jeunes reprend ceux de Plus). */
    features: Array<[PlanCode, string]>;
    lead?: boolean;
    popular?: boolean;
}

const billingPeriod = ref<BillingPeriod>('yearly');

const subscriptionShot = `${APP_SCREENSHOTS_PATH}/subscription.webp`;

const sectionIndex = computed(() =>
    [
        { id: 'offres', number: '01', key: 'plans' },
        { id: 'comparer', number: '02', key: 'compare' },
        { id: 'inclus', number: '03', key: 'included' },
        { id: 'questions', number: '04', key: 'questions' }
    ].map((item) => ({ ...item, label: t(`landing.pricing.index.${item.key}`) }))
);

const plusFeatures: Array<[PlanCode, string]> = ['accounts', 'imports', 'budgets', 'tax', 'wealth', 'tools', 'receipts'].map((key) => [
    'plus',
    key
]);

/** Grille du 2026-12-07 (`Spendup_Api/Docs/billing-plan.md`). */
const planConfigs: PlanConfig[] = [
    {
        code: 'free',
        priceMonthly: 0,
        priceYearly: 0,
        features: ['accounts', 'transactions', 'history', 'budgets', 'sharing', 'calendar', 'vault'].map((key) => ['free', key])
    },
    { code: 'student', priceMonthly: 2.9, priceYearly: 29, lead: true, features: plusFeatures },
    { code: 'plus', priceMonthly: 7.9, priceYearly: 69, lead: true, features: plusFeatures, popular: true },
    {
        code: 'family',
        priceMonthly: 14.9,
        priceYearly: 129,
        lead: true,
        features: ['household', 'members', 'shared', 'jointTax', 'calendars', 'storage', 'separate'].map((key) => ['family', key])
    }
];

const plans = computed(() =>
    planConfigs.map((plan) => {
        const base = `landing.pricing.planList.${plan.code}`;
        return {
            ...plan,
            name: t(`${base}.name`),
            description: t(`${base}.description`),
            lead: plan.lead ? t(`${base}.lead`) : undefined,
            cta: t(`${base}.cta`),
            features: plan.features.map(([code, key]) => t(`landing.pricing.planList.${code}.features.${key}`))
        };
    })
);

/** `limited` : inclus avec une limite ; `preview` : aperçu verrouillé (page visible, résultat réservé aux offres payantes). */
type CompareValue = boolean | 'limited' | 'preview';

const PAID: Record<PlanCode, CompareValue> = { free: false, student: true, plus: true, family: true };
const ALL: Record<PlanCode, CompareValue> = { free: true, student: true, plus: true, family: true };
const FAMILY_ONLY: Record<PlanCode, CompareValue> = { free: false, student: false, plus: false, family: true };
const LIMITED_FREE: Record<PlanCode, CompareValue> = { ...PAID, free: 'limited' };
const PREVIEW_FREE: Record<PlanCode, CompareValue> = { ...PAID, free: 'preview' };

const comparisonRows = computed(() =>
    (
        [
            ['basics', ALL],
            ['history', LIMITED_FREE],
            ['imports', PAID],
            ['rules', PAID],
            ['budgets', LIMITED_FREE],
            ['subscriptions', LIMITED_FREE],
            ['wealth', PREVIEW_FREE],
            ['currencies', PAID],
            ['tax', PREVIEW_FREE],
            ['tools', PREVIEW_FREE],
            ['sharing', ALL],
            ['calendar', ALL],
            ['calendarSharing', LIMITED_FREE],
            ['vault', ALL],
            ['household', FAMILY_ONLY],
            ['familyShared', FAMILY_ONLY],
            ['jointTax', FAMILY_ONLY]
        ] as Array<[string, Record<PlanCode, CompareValue>]>
    ).map(([key, values]) => ({ key, label: t(`landing.pricing.compare.rows.${key}`), values }))
);

const quotaRows = computed(() => {
    const units = (key: string, params?: Record<string, number>) => t(`landing.pricing.compare.units.${key}`, params ?? {});
    const unlimited = units('unlimited');
    const paidUnlimited = { student: unlimited, plus: unlimited, family: unlimited };
    return (
        [
            ['accounts', { free: '2', ...paidUnlimited }],
            ['history', { free: units('months', { count: 6 }), ...paidUnlimited }],
            [
                'storage',
                {
                    free: `50 ${units('mb')}`,
                    student: `2 ${units('gb')}`,
                    plus: `2 ${units('gb')}`,
                    family: units('familyStorage', { shared: 10, member: 2 })
                }
            ],
            ['files', { free: '20', ...paidUnlimited }],
            ['members', { free: '–', student: '–', plus: '–', family: '5' }],
            ['uploads', { free: '10', student: '60', plus: '60', family: '120' }]
        ] as Array<[string, Record<PlanCode, string>]>
    ).map(([key, values]) => ({ key, label: t(`landing.pricing.compare.quotaRows.${key}`), values }));
});

const included = computed(() =>
    ['noCommitment', 'security', 'encrypted', 'swiss'].map((key) => ({
        key,
        title: t(`landing.pricing.included.items.${key}.title`),
        text: t(`landing.pricing.included.items.${key}.text`)
    }))
);

const questions = computed(() =>
    ['trial', 'household', 'student', 'vault', 'friends', 'cancel'].map((key) => ({
        key,
        title: t(`landing.pricing.questions.items.${key}.title`),
        text: t(`landing.pricing.questions.items.${key}.text`)
    }))
);

/** Montant à deux décimales, avec le séparateur de la langue (virgule en français, point ailleurs). */
function formatChf(value: number): string {
    return value.toFixed(2).replace('.', t('landing.pricing.plans.decimal'));
}

function displayedPrice(plan: Pick<PlanConfig, 'priceMonthly' | 'priceYearly'>): string {
    if (plan.priceMonthly === 0) return '0';
    const monthlyPrice = billingPeriod.value === 'yearly' ? plan.priceYearly / 12 : plan.priceMonthly;
    return formatChf(monthlyPrice);
}

function yearlyTotal(plan: Pick<PlanConfig, 'priceYearly'>): string {
    return formatChf(plan.priceYearly);
}
</script>

<template>
    <div class="front-wraper page pricing-page">
        <AnnounceBar />
        <Header />

        <div>
            <section class="page-hero">
                <div class="s-container">
                    <div class="s-grid page-hero__grid">
                        <div class="page-hero__copy">
                            <h1 class="s-display su-hero-in">
                                {{ t('landing.pricing.hero.title') }}
                                <span class="s-primary">{{ t('landing.pricing.hero.titleAccent') }}</span>
                            </h1>
                            <p class="s-lead su-hero-in" style="--su-in-delay: 120ms">
                                {{ t('landing.pricing.hero.lead') }}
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
                            </div>
                            <ol
                                class="page-hero__index su-hero-in"
                                style="--su-in-delay: 240ms"
                                :aria-label="t('landing.common.sectionsLabel')"
                            >
                                <li v-for="item in sectionIndex" :key="item.id">
                                    <a :href="`#${item.id}`"
                                        ><b>{{ item.number }}</b> {{ item.label }}</a
                                    >
                                </li>
                            </ol>
                        </div>

                        <figure class="s-figure page-hero__visual su-hero-visual-in" style="--su-in-delay: 160ms">
                            <img
                                :src="subscriptionShot"
                                :alt="t('landing.pricing.hero.alt')"
                                width="2160"
                                height="1350"
                                fetchpriority="high"
                            />
                            <figcaption>{{ t('landing.pricing.hero.caption') }}</figcaption>
                        </figure>
                    </div>
                </div>
            </section>

            <!-- 01 : les offres, sur toute la largeur -->
            <section id="offres" class="s-section page-block page-block--tint page-block--wide">
                <div class="s-container">
                    <div class="s-grid page-block__grid">
                        <div v-reveal class="page-block__intro">
                            <span class="s-kicker"><b>01</b> {{ t('landing.pricing.index.plans') }}</span>
                            <h2 class="s-h2">{{ t('landing.pricing.plans.title') }}</h2>
                            <p>{{ t('landing.pricing.plans.text') }}</p>
                            <div class="billing-switch" role="group" :aria-label="t('landing.pricing.plans.billingLabel')">
                                <button
                                    type="button"
                                    class="billing-switch__option"
                                    :class="{ 'billing-switch__option--active': billingPeriod === 'monthly' }"
                                    :aria-pressed="billingPeriod === 'monthly'"
                                    @click="billingPeriod = 'monthly'"
                                >
                                    {{ t('landing.pricing.plans.monthly') }}
                                </button>
                                <button
                                    type="button"
                                    class="billing-switch__option"
                                    :class="{ 'billing-switch__option--active': billingPeriod === 'yearly' }"
                                    :aria-pressed="billingPeriod === 'yearly'"
                                    @click="billingPeriod = 'yearly'"
                                >
                                    {{ t('landing.pricing.plans.yearly') }}
                                    <span class="billing-switch__saving">{{ t('landing.pricing.plans.saving') }}</span>
                                </button>
                            </div>
                        </div>

                        <div v-reveal class="page-block__body">
                            <ul class="plan-grid">
                                <li
                                    v-for="plan in plans"
                                    :key="plan.code"
                                    class="plan-card"
                                    :class="{ 'plan-card--popular': plan.popular }"
                                >
                                    <div class="plan-card__header">
                                        <h3 class="plan-card__name">{{ plan.name }}</h3>
                                        <span v-if="plan.popular" class="plan-card__badge">{{ t('landing.pricing.plans.popular') }}</span>
                                    </div>
                                    <p class="plan-card__description">{{ plan.description }}</p>

                                    <div class="plan-card__price">
                                        <template v-if="plan.priceMonthly === 0">
                                            <span class="plan-card__amount">{{ t('landing.pricing.plans.free') }}</span>
                                            <span class="plan-card__price-note">{{ t('landing.pricing.plans.forever') }}</span>
                                        </template>
                                        <template v-else>
                                            <div>
                                                <span class="plan-card__currency">{{ t('landing.pricing.plans.currency') }}</span>
                                                <span class="plan-card__amount">{{ displayedPrice(plan) }}</span>
                                                <span class="plan-card__period">{{ t('landing.pricing.plans.perMonth') }}</span>
                                            </div>
                                            <span class="plan-card__price-note">
                                                {{
                                                    billingPeriod === 'yearly'
                                                        ? t('landing.pricing.plans.billedYearly', { amount: yearlyTotal(plan) })
                                                        : t('landing.pricing.plans.billedMonthly')
                                                }}
                                            </span>
                                        </template>
                                    </div>

                                    <AppButton
                                        :color="plan.popular ? 'primary' : undefined"
                                        :variant="plan.popular ? 'flat' : 'outlined'"
                                        block
                                        class="plan-card__cta text-none"
                                        :href="$crossHref('app', '/auth?tab=register')"
                                    >
                                        {{ plan.cta }}
                                    </AppButton>

                                    <div class="plan-card__features">
                                        <p v-if="plan.lead" class="plan-card__lead">{{ plan.lead }}</p>
                                        <ul>
                                            <li v-for="feature in plan.features" :key="feature">
                                                <CheckIcon size="15" stroke-width="2.5" class="plan-card__check" />
                                                <span>{{ feature }}</span>
                                            </li>
                                        </ul>
                                    </div>
                                </li>
                            </ul>
                        </div>
                    </div>
                </div>
            </section>

            <!-- 02 : comparatif détaillé -->
            <section id="comparer" class="s-section page-block">
                <div class="s-container">
                    <div class="s-grid page-block__grid">
                        <div v-reveal class="page-block__intro">
                            <span class="s-kicker"><b>02</b> {{ t('landing.pricing.index.compare') }}</span>
                            <h2 class="s-h2">{{ t('landing.pricing.compare.title') }}</h2>
                            <p>{{ t('landing.pricing.compare.text') }}</p>
                        </div>

                        <div v-reveal class="page-block__body">
                            <div class="compare-scroll">
                                <table class="compare-table">
                                    <thead>
                                        <tr>
                                            <th scope="col" class="compare-table__feature-col">
                                                <span class="d-sr-only">{{ t('landing.pricing.compare.feature') }}</span>
                                            </th>
                                            <th
                                                v-for="plan in plans"
                                                :key="plan.code"
                                                scope="col"
                                                :class="{ 'compare-table__plan--popular': plan.popular }"
                                            >
                                                {{ plan.name }}
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        <tr class="compare-table__group">
                                            <th scope="colgroup" :colspan="plans.length + 1">
                                                {{ t('landing.pricing.compare.features') }}
                                            </th>
                                        </tr>
                                        <tr v-for="row in comparisonRows" :key="row.key">
                                            <th scope="row">{{ row.label }}</th>
                                            <td
                                                v-for="plan in plans"
                                                :key="`${row.key}-${plan.code}`"
                                                :class="{ 'compare-table__plan--popular': plan.popular }"
                                            >
                                                <template v-if="row.values[plan.code] === true">
                                                    <CheckIcon size="17" stroke-width="2.6" aria-hidden="true" />
                                                    <span class="d-sr-only">{{ t('landing.pricing.compare.included') }}</span>
                                                </template>
                                                <span v-else-if="row.values[plan.code] === 'limited'" class="compare-table__limited">
                                                    {{ t('landing.pricing.compare.limited') }}
                                                </span>
                                                <span v-else-if="row.values[plan.code] === 'preview'" class="compare-table__limited">
                                                    {{ t('landing.pricing.compare.preview') }}
                                                </span>
                                                <span v-else class="compare-table__no"
                                                    >–<span class="d-sr-only"> {{ t('landing.pricing.compare.notIncluded') }}</span></span
                                                >
                                            </td>
                                        </tr>
                                        <tr class="compare-table__group">
                                            <th scope="colgroup" :colspan="plans.length + 1">{{ t('landing.pricing.compare.quotas') }}</th>
                                        </tr>
                                        <tr v-for="row in quotaRows" :key="row.key">
                                            <th scope="row">{{ row.label }}</th>
                                            <td
                                                v-for="plan in plans"
                                                :key="`${row.key}-${plan.code}`"
                                                class="compare-table__quota"
                                                :class="{ 'compare-table__plan--popular': plan.popular }"
                                            >
                                                {{ row.values[plan.code] }}
                                            </td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            <!-- 03 : ce qui ne dépend pas de l'offre -->
            <section id="inclus" class="s-section page-block page-block--dark">
                <div class="s-container">
                    <div class="s-grid page-block__grid">
                        <div v-reveal class="page-block__intro">
                            <span class="s-kicker"><b>03</b> {{ t('landing.pricing.index.included') }}</span>
                            <h2 class="s-h2">{{ t('landing.pricing.included.title') }}</h2>
                            <p>{{ t('landing.pricing.included.text') }}</p>
                            <RouterLink to="/protection-des-donnees" class="page-block__link">
                                {{ t('landing.common.dataProtection') }} <ArrowRightIcon size="14" />
                            </RouterLink>
                        </div>

                        <div v-reveal class="page-block__body">
                            <ul class="page-block__list">
                                <li v-for="item in included" :key="item.key">
                                    <h3>{{ item.title }}</h3>
                                    <p>{{ item.text }}</p>
                                </li>
                            </ul>
                        </div>
                    </div>
                </div>
            </section>

            <!-- 04 : les questions qui reviennent avant de choisir -->
            <section id="questions" class="s-section page-block page-block--tint page-block--flip">
                <div class="s-container">
                    <div class="s-grid page-block__grid">
                        <div v-reveal class="page-block__intro">
                            <span class="s-kicker"><b>04</b> {{ t('landing.pricing.index.questions') }}</span>
                            <h2 class="s-h2">{{ t('landing.pricing.questions.title') }}</h2>
                            <p>{{ t('landing.pricing.questions.text') }}</p>
                            <RouterLink to="/contact" class="page-block__link"
                                >{{ t('landing.pricing.questions.contact') }} <ArrowRightIcon size="14"
                            /></RouterLink>
                        </div>

                        <div v-reveal class="page-block__body">
                            <ul class="page-block__list page-block__list--single">
                                <li v-for="question in questions" :key="question.key">
                                    <h3>{{ question.title }}</h3>
                                    <p>{{ question.text }}</p>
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
                            {{ t('landing.pricing.final.title') }} <span>{{ t('landing.pricing.final.titleAccent') }}</span>
                        </h2>
                        <div class="page-final__side">
                            <p>{{ t('landing.pricing.final.text') }}</p>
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
@use '@/scss/frontpages/pages/pricing';

.plan-card__cta :deep(.app-button__content) {
    flex-wrap: nowrap;
    white-space: nowrap;
}
</style>
