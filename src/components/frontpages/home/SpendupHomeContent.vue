<script setup lang="ts">
import { computed } from 'vue';
import { isPricingPageEnabled } from '@/utils/helpers/pricing-helpers';
import { ArrowRightIcon, BrandWindowsIcon, ExternalLinkIcon, LockIcon } from 'vue-tabler-icons';
import SwissFlag from '@/components/frontpages/shared/SwissFlag.vue';
import infomaniakLogo from '@/assets/images/front-pages/infomaniak-logo.svg';
import { APP_SCREENSHOTS_PATH as SHOTS } from '@/data/front-pages/spendup-additional-domains';
import { useLandingI18n } from '@/components/frontpages/i18n/landing-i18n';
import AppButton from '@/components/shared/button/AppButton.vue';

const { t } = useLandingI18n();
const showPricing = isPricingPageEnabled();

const INSTALLER_PATH = '/downloads/SpendUp-Setup-x64.msi';
const windowsDownloadUrl = (import.meta.env.VITE_WINDOWS_APP_DOWNLOAD_URL as string | undefined)?.trim() || INSTALLER_PATH;

/** Textes d'une liste : `title` et `text` (et `alt` s'il y a une capture) sous `landing.<base>.<clé>`. */
function entries(base: string, keys: readonly string[]) {
    return keys.map((key) => ({ key, title: t(`landing.${base}.${key}.title`), text: t(`landing.${base}.${key}.text`) }));
}

/** Les trois bénéfices : une capture smartphone réelle, un titre, une ligne. */
const benefits = computed(() =>
    (
        [
            { key: 'see', shot: 'mobile-transactions.webp' },
            { key: 'plan', shot: 'mobile-due-dates.webp' },
            { key: 'build', shot: 'mobile-budgets.webp' }
        ] as const
    ).map(({ key, shot }) => ({
        key,
        shot,
        title: t(`landing.home.benefits.${key}.title`),
        text: t(`landing.home.benefits.${key}.text`),
        alt: t(`landing.home.benefits.${key}.alt`)
    }))
);

const steps = computed(() => [
    {
        key: 'create',
        title: t('landing.home.steps.create.title'),
        text: t(`landing.home.steps.create.${showPricing ? 'textPricing' : 'text'}`)
    },
    ...entries('home.steps', ['import', 'drive'])
]);

/**
 * Impôts : le parcours d’un dossier, de sa création au solde. Chaque point décrit un écran
 * qui existe dans le module (voir aussi la section « Impôts » de la page Fonctionnalités).
 */
const taxPhases = computed(() => entries('home.tax.phases', ['prepare', 'fill', 'file', 'follow']));

/** Les statuts d’un dossier, dans l’ordre où il les traverse. */
const taxStatuses = computed(() =>
    ['inProgress', 'ready', 'filed', 'assessed', 'settled'].map((key) => t(`landing.home.tax.statuses.${key}`))
);

/** Ce que le module propose à partir des données déjà saisies ; rien n’entre sans validation. */
const taxSources = computed(() =>
    [
        'salaries',
        'investments',
        'property',
        'debts',
        'pillar3a',
        'insurance',
        'medical',
        'childcare',
        'donations',
        'training',
        'commuting',
        'alimony'
    ].map((key) => t(`landing.home.tax.sources.${key}`))
);

/** Libellé et valeur d'une liste de faits sous `landing.<base>.<clé>`. */
function facts(base: string, keys: readonly string[]) {
    return keys.map((key) => ({ key, label: t(`landing.${base}.${key}.label`), value: t(`landing.${base}.${key}.value`) }));
}

const taxExports = computed(() => facts('home.tax.exports', ['pdf', 'zip', 'csv', 'json']));

/** Les limites, dites clairement : c’est un brouillon de travail. */
const taxLimits = computed(() => entries('home.tax.limits', ['noCalc', 'noSend', 'noConsent']));

/** Calendrier : quatre points, chacun décrit un écran du module (détail dans la page Fonctionnalités). */
const calendarPoints = computed(() => entries('home.calendar.points', ['agenda', 'reminders', 'together', 'others']));

/** Ce que recouvre l’hébergement : faits vérifiables, sans répéter le mot « Suisse ». */
const swissFacts = computed(() => facts('home.swiss.facts', ['hosted', 'host', 'law', 'abroad']));

/** Sans connexion bancaire : la contrainte présentée comme un choix. */
const trustFacts = computed(() => entries('home.trust.facts', ['noCredentials', 'youChoose', 'allBanks', 'twoFa']));

/** Chiffrement : les trois couches décrites dans la cartographie du chiffrement de l’API. */
const encryptionLayers = computed(() =>
    ['device', 'transit', 'servers', 'backups'].map((key) => ({
        key,
        where: t(`landing.home.encryption.layers.${key}.where`),
        title: t(`landing.home.encryption.layers.${key}.title`),
        text: t(`landing.home.encryption.layers.${key}.${key === 'device' && showPricing ? 'textPricing' : 'text'}`)
    }))
);

const platforms = computed(() => facts('home.anywhere.platforms', ['browser', 'phone', 'desktop']));

const demoPoints = computed(() => entries('home.demo.points', ['filled', 'edit', 'import', 'nothing']));
</script>

<template>
    <div class="home-page">
        <!-- Hero : la promesse, un appel à l’action, le produit réel -->
        <section class="home-hero">
            <div class="s-container">
                <div class="s-grid home-hero__grid">
                    <div class="home-hero__copy">
                        <h1 class="s-display su-hero-in">
                            {{ t('landing.home.hero.titleLead') }}
                            <span class="s-primary">{{ t('landing.home.hero.titleAccent') }}<SwissFlag class="home-hero__flag" /></span>
                        </h1>
                        <p class="s-lead su-hero-in" style="--su-in-delay: 120ms">
                            {{ t('landing.home.hero.lead') }}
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
                            <AppButton variant="outlined" size="x-large" flat class="text-none" :href="$crossHref('demo', '/demo')">{{
                                t('landing.common.tryDemo')
                            }}</AppButton>
                            <RouterLink to="/fonctionnalites" class="home-link">{{ t('landing.common.seeFeatures') }}</RouterLink>
                        </div>
                        <p class="home-hero__note su-hero-in" style="--su-in-delay: 240ms">
                            {{ t('landing.home.hero.note') }}
                        </p>
                    </div>

                    <div class="home-hero__visual su-hero-visual-in" style="--su-in-delay: 160ms">
                        <!-- Mobile : la capture smartphone seule, lisible (même fichier que le téléphone, déjà en cache) -->
                        <picture>
                            <source media="(max-width: 599px)" :srcset="`${SHOTS}/mobile-dashboard.webp`" width="780" height="1688" />
                            <img
                                class="home-hero__desktop"
                                :src="`${SHOTS}/dashboard.webp`"
                                :alt="t('landing.home.hero.desktopAlt')"
                                width="2160"
                                height="1350"
                                fetchpriority="high"
                            />
                        </picture>
                        <img
                            class="home-hero__phone"
                            :src="`${SHOTS}/mobile-dashboard.webp`"
                            :alt="t('landing.home.hero.phoneAlt')"
                            width="780"
                            height="1688"
                        />
                    </div>
                </div>
            </div>
        </section>

        <!-- 01 : tout est en Suisse — l’argument mis en avant en premier -->
        <section id="hebergement" class="s-section home-swiss">
            <div class="s-container">
                <div v-reveal class="s-grid swiss">
                    <div class="swiss__intro">
                        <span class="s-kicker"><b>01</b> {{ t('landing.home.swiss.kicker') }}</span>
                        <h2 class="s-h2">
                            {{ t('landing.home.swiss.title') }} <span class="s-primary">{{ t('landing.home.swiss.titleAccent') }}</span>
                        </h2>
                        <p>{{ t('landing.home.swiss.text') }}</p>
                        <div class="swiss__brand">
                            <SwissFlag class="swiss__flag" />
                            <img :src="infomaniakLogo" alt="Infomaniak" width="244" height="32" />
                            <a href="https://www.infomaniak.com" target="_blank" rel="noopener noreferrer" class="home-link">
                                infomaniak.com <ExternalLinkIcon size="14" />
                            </a>
                        </div>
                    </div>

                    <ul class="swiss__facts">
                        <li v-for="fact in swissFacts" :key="fact.key">
                            <div>
                                <span>{{ fact.label }}</span>
                                <strong>{{ fact.value }}</strong>
                            </div>
                        </li>
                    </ul>
                </div>
            </div>
        </section>

        <!-- 02 : données sensibles chiffrées dans le navigateur (Coffre) -->
        <section id="chiffrement" class="s-section home-encryption">
            <div class="s-container">
                <div v-reveal class="s-grid encryption">
                    <div class="encryption__intro">
                        <span class="s-kicker"><b>02</b> {{ t('landing.home.encryption.kicker') }}</span>
                        <h2 class="s-h2">
                            {{ t('landing.home.encryption.title') }}
                            <span class="s-primary">{{ t('landing.home.encryption.titleAccent') }}</span>
                        </h2>
                        <p>{{ t('landing.home.encryption.text') }}</p>
                        <RouterLink to="/protection-des-donnees" class="home-link">
                            {{ t('landing.home.encryption.link') }} <ArrowRightIcon size="14" />
                        </RouterLink>
                    </div>

                    <ol class="encryption__layers">
                        <li v-for="layer in encryptionLayers" :key="layer.key">
                            <LockIcon size="20" stroke-width="1.8" class="encryption__icon" />
                            <span>{{ layer.where }}</span>
                            <h3>{{ layer.title }}</h3>
                            <p>{{ layer.text }}</p>
                        </li>
                    </ol>
                </div>
            </div>
        </section>

        <!-- 03 : ce que vous en tirez, trois captures smartphone -->
        <section id="benefices" class="s-section home-benefits">
            <div class="s-container">
                <header v-reveal class="home-head">
                    <span class="s-kicker"><b>03</b> {{ t('landing.home.benefits.kicker') }}</span>
                    <h2 class="s-h2">{{ t('landing.home.benefits.title') }}</h2>
                </header>

                <ol v-reveal class="benefits" data-reveal-stagger="100">
                    <li v-for="(benefit, index) in benefits" :key="benefit.key">
                        <span class="benefits__index">{{ String(index + 1).padStart(2, '0') }}</span>
                        <h3>{{ benefit.title }}</h3>
                        <p>{{ benefit.text }}</p>
                        <img :src="`${SHOTS}/${benefit.shot}`" :alt="benefit.alt" width="780" height="1688" loading="lazy" />
                    </li>
                </ol>
            </div>
        </section>

        <!-- 04 : trois étapes, une ligne chacune -->
        <section id="comment-ca-marche" class="s-section home-steps">
            <div class="s-container">
                <div class="s-grid how">
                    <div v-reveal class="how__intro">
                        <span class="s-kicker"><b>04</b> {{ t('landing.home.steps.kicker') }}</span>
                        <h2 class="s-h2">{{ t('landing.home.steps.title') }}</h2>
                        <p>{{ t('landing.home.steps.text') }}</p>
                    </div>

                    <ol v-reveal class="steps" data-reveal-stagger="100">
                        <li v-for="(step, index) in steps" :key="step.key">
                            <span class="steps__number">{{ index + 1 }}</span>
                            <h3>{{ step.title }}</h3>
                            <p>{{ step.text }}</p>
                        </li>
                    </ol>
                </div>
            </div>
        </section>

        <!-- 05 : impôts — le parcours d’un dossier, ce qui est proposé, ce qui sort, et les limites -->
        <section id="impots" class="s-section home-tax">
            <div class="s-container">
                <header v-reveal class="home-head home-head--lead">
                    <span class="s-kicker"><b>05</b> {{ t('landing.home.tax.kicker') }}</span>
                    <h2 class="s-h2">
                        {{ t('landing.home.tax.title') }} <span class="s-primary">{{ t('landing.home.tax.titleAccent') }}</span>
                    </h2>
                    <p>{{ t('landing.home.tax.text') }}</p>
                </header>

                <ol v-reveal class="tax-phases" data-reveal-stagger="100">
                    <li v-for="(phase, index) in taxPhases" :key="phase.key">
                        <span class="tax-phases__number">{{ index + 1 }}</span>
                        <h3>{{ phase.title }}</h3>
                        <p>{{ phase.text }}</p>
                    </li>
                </ol>

                <div v-reveal class="tax-status">
                    <span class="tax-status__label">{{ t('landing.home.tax.statusLabel') }}</span>
                    <ol>
                        <li v-for="status in taxStatuses" :key="status">{{ status }}</li>
                    </ol>
                </div>

                <div v-reveal class="s-grid tax-detail">
                    <div class="tax-detail__sources">
                        <h3>{{ t('landing.home.tax.sourcesTitle') }}</h3>
                        <p>{{ t('landing.home.tax.sourcesText') }}</p>
                        <ul>
                            <li v-for="source in taxSources" :key="source">{{ source }}</li>
                        </ul>
                    </div>

                    <div class="tax-detail__exports">
                        <h3>{{ t('landing.home.tax.exportsTitle') }}</h3>
                        <dl>
                            <div v-for="item in taxExports" :key="item.key">
                                <dt>{{ item.label }}</dt>
                                <dd>{{ item.value }}</dd>
                            </div>
                        </dl>
                    </div>
                </div>

                <div v-reveal class="s-grid tax-note">
                    <div class="tax-note__copy">
                        <h3>{{ t('landing.home.tax.noteTitle') }}</h3>
                        <div class="s-actions">
                            <AppButton
                                color="white"
                                size="large"
                                flat
                                class="text-none"
                                :href="$crossHref('demo', '/demo/planning/impots')"
                            >
                                {{ t('landing.common.tryInDemo') }}
                                <ArrowRightIcon size="18" class="ms-3" />
                            </AppButton>
                            <RouterLink to="/fonctionnalites#impots" class="tax-note__link">{{ t('landing.common.seeDetail') }}</RouterLink>
                        </div>
                    </div>
                    <ul class="tax-note__limits">
                        <li v-for="limit in taxLimits" :key="limit.key">
                            <h4>{{ limit.title }}</h4>
                            <p>{{ limit.text }}</p>
                        </li>
                    </ul>
                </div>
            </div>
        </section>

        <!-- 06 : calendrier — l’agenda et les finances au même endroit -->
        <section id="calendrier" class="s-section home-calendar">
            <div class="s-container">
                <div v-reveal class="s-grid demo">
                    <div class="demo__copy">
                        <span class="s-kicker"><b>06</b> {{ t('landing.home.calendar.kicker') }}</span>
                        <h2 class="s-h2">
                            {{ t('landing.home.calendar.title') }}
                            <span class="s-primary">{{ t('landing.home.calendar.titleAccent') }}</span>
                        </h2>
                        <p>{{ t('landing.home.calendar.text') }}</p>
                        <div class="s-actions">
                            <AppButton color="primary" size="large" flat class="text-none" :href="$crossHref('demo', '/demo/calendrier')">
                                {{ t('landing.common.tryInDemo') }}
                                <ArrowRightIcon size="18" class="ms-3" />
                            </AppButton>
                            <RouterLink to="/fonctionnalites#calendrier" class="home-link">{{ t('landing.common.seeDetail') }}</RouterLink>
                        </div>
                    </div>
                    <ul class="demo__points">
                        <li v-for="point in calendarPoints" :key="point.key">
                            <h3>{{ point.title }}</h3>
                            <p>{{ point.text }}</p>
                        </li>
                    </ul>
                </div>
            </div>
        </section>

        <!-- 07 : sans connexion bancaire -->
        <section id="sans-connexion-bancaire" class="s-section home-trust">
            <div class="s-container">
                <div v-reveal class="s-grid trust">
                    <div class="trust__statement">
                        <span class="s-kicker"><b>07</b> {{ t('landing.home.trust.kicker') }}</span>
                        <h2 class="s-h2">
                            {{ t('landing.home.trust.title') }} <span>{{ t('landing.home.trust.titleAccent') }}</span>
                        </h2>
                    </div>

                    <ul class="trust__facts">
                        <li v-for="fact in trustFacts" :key="fact.key">
                            <h3>{{ fact.title }}</h3>
                            <p>{{ fact.text }}</p>
                        </li>
                    </ul>
                </div>
            </div>
        </section>

        <!-- 08 : disponible partout, dont l’application de bureau -->
        <section id="applications" class="s-section home-anywhere">
            <div class="s-container">
                <div v-reveal class="s-grid anywhere">
                    <div class="anywhere__copy">
                        <span class="s-kicker"><b>08</b> {{ t('landing.home.anywhere.kicker') }}</span>
                        <h2 class="s-h2">{{ t('landing.home.anywhere.title') }}</h2>
                        <p>{{ t('landing.home.anywhere.text') }}</p>
                        <div class="s-actions">
                            <AppButton color="primary" size="large" flat class="text-none" :href="windowsDownloadUrl" download>
                                <BrandWindowsIcon size="18" class="me-2" />
                                {{ t('landing.home.anywhere.download') }}
                            </AppButton>
                            <a :href="$crossHref('app', '/app')" class="home-link">{{ t('landing.home.anywhere.openWeb') }}</a>
                        </div>
                    </div>
                    <dl class="anywhere__platforms">
                        <div v-for="platform in platforms" :key="platform.key">
                            <dt>{{ platform.label }}</dt>
                            <dd>{{ platform.value }}</dd>
                        </div>
                    </dl>
                </div>
            </div>
        </section>

        <!-- 09 : essayer sans créer de compte -->
        <section id="essayer-la-demo" class="s-section home-demo">
            <div class="s-container">
                <div v-reveal class="s-grid demo">
                    <div class="demo__copy">
                        <span class="s-kicker"><b>09</b> {{ t('landing.home.demo.kicker') }}</span>
                        <h2 class="s-h2">{{ t('landing.home.demo.title') }}</h2>
                        <p>{{ t('landing.home.demo.text') }}</p>
                        <div class="s-actions">
                            <AppButton color="primary" size="x-large" flat class="text-none" :href="$crossHref('demo', '/demo')">
                                {{ t('landing.common.tryDemo') }}
                                <ArrowRightIcon size="18" class="ms-3" />
                            </AppButton>
                        </div>
                    </div>
                    <ul class="demo__points">
                        <li v-for="point in demoPoints" :key="point.key">
                            <h3>{{ point.title }}</h3>
                            <p>{{ point.text }}</p>
                        </li>
                    </ul>
                </div>
            </div>
        </section>

        <!-- Appel final -->
        <section id="commencer" class="home-final">
            <div class="s-container">
                <div v-reveal class="s-grid home-final__grid">
                    <h2 class="home-final__title s-display">
                        {{ t('landing.home.final.title') }} <span>{{ t('landing.home.final.titleAccent') }}</span>
                    </h2>
                    <div class="home-final__side">
                        <p>{{ t(showPricing ? 'landing.home.final.textPricing' : 'landing.home.final.text') }}</p>
                        <div class="s-actions">
                            <AppButton color="white" size="x-large" flat class="text-none" :href="$crossHref('app', '/auth?tab=register')">
                                {{ t('landing.common.startFree') }}
                                <ArrowRightIcon size="18" class="ms-3" />
                            </AppButton>
                            <RouterLink v-if="showPricing" to="/tarifs" class="home-final__link">{{
                                t('landing.common.seePricing')
                            }}</RouterLink>
                        </div>
                        <p class="home-final__meta">{{ t('landing.home.final.beta') }}</p>
                    </div>
                </div>
            </div>
        </section>
    </div>
</template>

<style scoped lang="scss">
@use '@/scss/frontpages/home/home-content';
</style>
