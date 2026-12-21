<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import Logo from '@/layouts/full/logo/Logo.vue';
import Navigations from './Navigation.vue';
import { ArrowRightIcon, Menu2Icon, XIcon } from 'vue-tabler-icons';
import { isTauri } from '@/utils/helpers/platform-helpers';
import { useAuthStore } from '@/features/auth';
import { applyInitialPublicLocale, useLandingI18n } from '@/components/frontpages/i18n/landing-i18n';
import AppButton from '@/components/shared/button/AppButton.vue';
import AppContainer from '@/components/shared/grid/AppContainer.vue';
import AppNavigationDrawer from '@/components/shared/navigation-drawer/AppNavigationDrawer.vue';
import AppToolbar from '@/components/shared/toolbar/AppToolbar.vue';
import AppTopBar from '@/components/shared/top-bar/AppTopBar.vue';

const { t } = useLandingI18n();

/** App de bureau : en-tête réduit au logo, sans liens du site public */
const desktop = isTauri();

const HEADER_HEIGHT = 80;

/** Menu mobile/tablette : panneau plein écran sous l’en-tête */
const menuOpen = ref(false);

function onKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') menuOpen.value = false;
}

// Bloque le défilement de la page tant que le menu est ouvert
watch(menuOpen, (open) => {
    document.documentElement.style.overflow = open ? 'hidden' : '';
});

/** Drawer latéral — conservé pour usage futur (désactivé) */
const appsdrawer = ref(false);
const useDrawerNav = false;

const isScrolled = ref(false);
const route = useRoute();

function handleScroll() {
    isScrolled.value = window.scrollY > 0;
}

function syncScrollState() {
    handleScroll();
}

onMounted(() => {
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('keydown', onKeydown);
    syncScrollState();
    // Langue du visiteur (choix gardé ou langue du navigateur) ; une personne connectée garde ses réglages.
    void applyInitialPublicLocale(useAuthStore().isAuthenticated);
});

onBeforeUnmount(() => {
    window.removeEventListener('scroll', handleScroll);
    window.removeEventListener('keydown', onKeydown);
    document.documentElement.style.overflow = '';
});

watch(
    () => route.fullPath,
    () => {
        menuOpen.value = false;
        appsdrawer.value = false;
        syncScrollState();
    }
);
</script>

<template>
    <div class="front-header">
        <AppTopBar
            :height="HEADER_HEIGHT"
            class="front-lp-header"
            :color="isScrolled || menuOpen ? 'white' : 'transparent'"
            flat
            fixed
            elevation="0"
            :class="{ 'front-lp-header--scrolled': isScrolled || menuOpen }"
        >
            <AppContainer class="py-0 max-content">
                <AppToolbar class="d-flex align-center">
                    <div class="flex-shrink-0">
                        <Logo home-to="/" />
                    </div>

                    <div v-if="!desktop" class="header-nav-center d-lg-flex d-none align-center">
                        <Navigations :mobile="false" />
                    </div>

                    <div v-if="!desktop" class="header-actions ms-auto d-flex align-center ga-2">
                        <AppButton
                            class="header-login d-md-flex d-none text-none h-43 px-4 flex-shrink-0"
                            variant="text"
                            color="textPrimary"
                            :href="$crossHref('demo', '/demo')"
                        >
                            {{ t('landing.header.demo') }}
                        </AppButton>
                        <AppButton
                            class="header-login d-md-flex d-none text-none h-43 px-4 flex-shrink-0"
                            variant="text"
                            color="textPrimary"
                            :href="$crossHref('app', '/auth?tab=login')"
                        >
                            {{ t('landing.header.login') }}
                        </AppButton>
                        <AppButton
                            class="header-cta d-md-flex d-none text-none h-43 px-5 flex-shrink-0"
                            color="primary"
                            flat
                            :href="$crossHref('app', '/auth?tab=register')"
                        >
                            {{ t('landing.header.register') }}
                            <ArrowRightIcon size="17" class="ms-2" />
                        </AppButton>

                        <!-- Bouton du menu : visible mobile & tablette (d-lg-none), masqué en PC -->
                        <AppButton
                            variant="text"
                            class="front-nav-burger d-lg-none flex-shrink-0"
                            icon
                            :aria-label="menuOpen ? t('landing.header.closeMenu') : t('landing.header.openMenu')"
                            :aria-expanded="menuOpen"
                            aria-controls="front-mobile-menu"
                            @click="menuOpen = !menuOpen"
                        >
                            <XIcon v-if="menuOpen" size="24" stroke-width="1.6" />
                            <Menu2Icon v-else size="24" stroke-width="1.6" />
                        </AppButton>

                        <!-- Bouton drawer legacy (si réactivation de useDrawerNav) -->
                        <AppButton
                            v-if="useDrawerNav"
                            variant="text"
                            class="hidden-lg-and-up flex-shrink-0"
                            icon
                            :aria-label="t('landing.header.openSideMenu')"
                            @click.stop="appsdrawer = !appsdrawer"
                        >
                            <Menu2Icon size="22" stroke-width="1.5" />
                        </AppButton>
                    </div>
                </AppToolbar>
            </AppContainer>
        </AppTopBar>

        <!-- Menu mobile : panneau plein écran, grands liens alignés à gauche -->
        <Transition v-if="!desktop" name="front-mobile-menu">
            <div v-if="menuOpen" id="front-mobile-menu" class="front-mobile-menu d-lg-none" :style="{ top: `${HEADER_HEIGHT}px` }">
                <Navigations dropdown @navigate="menuOpen = false" />
            </div>
        </Transition>

        <!-- Drawer latéral — conservé pour usage futur -->
        <AppNavigationDrawer v-if="useDrawerNav" v-model="appsdrawer" class="lp-drawer" location="left" temporary width="300">
            <Navigations mobile />
        </AppNavigationDrawer>
    </div>
</template>

<style scoped lang="scss">
@use '@/scss/frontpages/layout/header';
</style>
