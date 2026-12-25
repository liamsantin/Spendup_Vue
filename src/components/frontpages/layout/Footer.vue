<script setup lang="ts">
import { computed } from 'vue';
import { ArrowRightIcon, ArrowUpRightIcon, BrandInstagramIcon, MailIcon } from 'vue-tabler-icons';
import { crossHref } from '@/utils/helpers/app-target';
import { isPricingPageEnabled } from '@/utils/helpers/pricing-helpers';
import { isLegalNoticePageEnabled } from '@/utils/helpers/legal-notice-helpers';
import { contactEmail } from '@/components/frontpages/contact/contact-form';
import { PUBLIC_LOCALES, setPublicLocale, useLandingI18n } from '@/components/frontpages/i18n/landing-i18n';
import type { AppLocale } from '@/plugins/i18n';
import AppContainer from '@/components/shared/grid/AppContainer.vue';

/**
 * Footer des landing pages : bloc marque (accroche, e-mail, Instagram, langue du site) à gauche,
 * colonnes de liens à droite, ligne de mentions puis le grand logotype.
 */
const { t, locale } = useLandingI18n();
const email = contactEmail();

const instagram = { handle: '@spendupapp', href: 'https://www.instagram.com/spendupapp/' };

const columns = computed(() => [
    {
        title: t('landing.footer.product'),
        links: [
            { label: t('landing.nav.features'), to: '/fonctionnalites' },
            ...(isPricingPageEnabled() ? [{ label: t('landing.nav.pricing'), to: '/tarifs' }] : []),
            { label: t('landing.footer.register'), href: crossHref('app', '/auth?tab=register') },
            { label: t('landing.footer.login'), href: crossHref('app', '/auth?tab=login') }
        ]
    },
    {
        title: 'Spend.Up',
        links: [
            { label: t('landing.nav.about'), to: '/a-propos' },
            { label: t('landing.nav.contact'), to: '/contact' }
        ]
    },
    {
        title: t('landing.footer.legal'),
        links: [
            { label: t('landing.footer.terms'), to: '/conditions-utilisation' },
            { label: t('landing.common.dataProtection'), to: '/protection-des-donnees' },
            ...(isLegalNoticePageEnabled() ? [{ label: t('landing.footer.legalNotice'), to: '/mentions-legales' }] : [])
        ]
    }
]);

const year = new Date().getFullYear();

function chooseLocale(code: AppLocale) {
    if (code !== locale.value) void setPublicLocale(code);
}
</script>

<template>
    <footer class="landing-footer">
        <AppContainer class="max-width-1218 landing-footer__content">
            <div class="footer-main">
                <div class="footer-brand">
                    <p class="footer-brand__claim">
                        {{ t('landing.footer.claim') }} <span class="footer-brand__accent">{{ t('landing.footer.claimAccent') }}</span>
                    </p>
                    <ul class="footer-brand__reach">
                        <li v-if="email">
                            <a :href="`mailto:${email}`" class="footer-reach">
                                <MailIcon size="20" stroke-width="1.7" />
                                <span>{{ email }}</span>
                            </a>
                        </li>
                        <li>
                            <a :href="instagram.href" target="_blank" rel="noopener noreferrer" class="footer-reach">
                                <BrandInstagramIcon size="20" stroke-width="1.7" />
                                <span>{{ instagram.handle }}</span>
                                <ArrowUpRightIcon size="14" class="footer-reach__ext" />
                                <span class="footer-sr">{{ t('landing.footer.instagramNewTab') }}</span>
                            </a>
                        </li>
                    </ul>
                    <div class="footer-brand__actions">
                        <RouterLink to="/contact" class="footer-brand__cta">
                            {{ t('landing.footer.writeUs') }}
                            <ArrowRightIcon size="16" />
                        </RouterLink>
                        <a
                            :href="instagram.href"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="footer-brand__social"
                            :aria-label="t('landing.footer.instagramLabel')"
                        >
                            <BrandInstagramIcon size="20" stroke-width="1.7" />
                        </a>
                    </div>
                    <nav class="footer-languages" :aria-label="t('landing.languages.label')" data-test="footer-languages">
                        <button
                            v-for="item in PUBLIC_LOCALES"
                            :key="item.code"
                            type="button"
                            class="footer-languages__option"
                            :class="{ 'footer-languages__option--active': locale === item.code }"
                            :lang="item.code"
                            :title="item.name"
                            :aria-label="`${item.label} – ${item.name}`"
                            :aria-pressed="locale === item.code"
                            @click="chooseLocale(item.code)"
                        >
                            {{ item.label }}
                        </button>
                    </nav>
                </div>

                <div class="footer-columns">
                    <nav v-for="column in columns" :key="column.title" class="footer-column" :aria-label="column.title">
                        <h3>{{ column.title }}</h3>
                        <template v-for="item in column.links" :key="item.label">
                            <a v-if="'href' in item" :href="item.href">{{ item.label }}</a>
                            <RouterLink v-else :to="item.to">{{ item.label }}</RouterLink>
                        </template>
                    </nav>
                </div>
            </div>

            <!-- Mobile seulement : le logotype occupe toute la largeur, la mention reste ici -->
            <p class="footer-legal footer-legal--inline">
                <svg viewBox="0 0 32 32" aria-hidden="true">
                    <rect width="32" height="32" fill="#E4002B" />
                    <rect x="13" y="6" width="6" height="20" fill="#FFFFFF" />
                    <rect x="6" y="13" width="20" height="6" fill="#FFFFFF" />
                </svg>
                {{ t('landing.footer.rights', { year }) }}
            </p>
        </AppContainer>

        <!-- Dernière ligne : le logotype collé en bas à gauche, la mention dans le coin bas droit -->
        <div class="footer-bottom">
            <div class="footer-wordmark" aria-hidden="true">Spend<span class="footer-wordmark__dot">.</span>Up</div>
            <p class="footer-legal footer-legal--corner">{{ t('landing.footer.rights', { year }) }}</p>
        </div>
    </footer>
</template>

<style scoped lang="scss">
@use '@/scss/frontpages/layout/footer';
</style>
