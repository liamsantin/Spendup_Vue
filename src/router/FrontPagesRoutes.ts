import { isPricingPageEnabled } from '@/utils/helpers/pricing-helpers';
import { isDevAppEnv } from '@/utils/helpers/env-helpers';
import { isLegalNoticePageEnabled } from '@/utils/helpers/legal-notice-helpers';

const pricingRoute = {
    name: 'Pricing',
    path: 'tarifs',
    component: () => import('@/views/front-pages/PricingPage.vue')
};

/** Showcase composants — uniquement si `VITE_APP_ENV=development` (pas de lien UI). */
const componentsShowcaseRoute = {
    name: 'ComponentsShowcase',
    path: 'components',
    meta: {
        requiresAuth: false,
        devOnly: true
    },
    component: () => import('@/views/dev/ComponentsShowcasePage.vue')
};

const legalNoticeRoute = {
    name: 'LegalNotice',
    path: 'mentions-legales',
    component: () => import('@/views/front-pages/LegalNoticePage.vue')
};

const FrontPagesRoutes = {
    path: '/',
    component: () => import('@/layouts/blank/BlankLayout.vue'),
    meta: {
        requiresAuth: false
    },
    children: [
        {
            name: 'PublicHome',
            path: '',
            component: () => import('@/views/front-pages/PublicHomePage.vue')
        },
        {
            name: 'Features',
            path: 'fonctionnalites',
            component: () => import('@/views/front-pages/FeaturesPage.vue')
        },
        {
            name: 'PublicAbout',
            path: 'a-propos',
            component: () => import('@/views/front-pages/AboutPage.vue')
        },
        {
            name: 'PublicContact',
            path: 'contact',
            component: () => import('@/views/front-pages/ContactPage.vue')
        },
        {
            name: 'Download',
            path: 'telechargements',
            component: () => import('@/views/front-pages/DownloadPage.vue')
        },
        ...(isPricingPageEnabled() ? [pricingRoute] : []),
        ...(isDevAppEnv() ? [componentsShowcaseRoute] : []),
        {
            name: 'TermsOfUse',
            path: 'conditions-utilisation',
            component: () => import('@/views/front-pages/TermsOfUsePage.vue')
        },
        {
            name: 'DataProtection',
            path: 'protection-des-donnees',
            component: () => import('@/views/front-pages/DataProtectionPage.vue')
        },
        ...(isLegalNoticePageEnabled() ? [legalNoticeRoute] : []),
        // Ancienne adresse, gardée pour les liens déjà diffusés
        { path: 'politique-confidentialite', redirect: '/protection-des-donnees' },
        // Adresse en anglais de la page Téléchargements ; l'installeur, lui, est un fichier de `/downloads/`
        { path: 'download', redirect: '/telechargements' }
    ]
};

export default FrontPagesRoutes;
