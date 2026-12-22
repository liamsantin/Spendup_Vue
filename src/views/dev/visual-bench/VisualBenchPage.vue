<script setup lang="ts">
/**
 * Banc visuel (build de test `--mode visual`, jamais déployé) : galerie des composants partagés, dans tous leurs états.
 * Une section par famille (`./sections/<Famille>Bench.vue`), ouverte par `/banc-visuel/<Famille>Bench`.
 * Paramètres : `?theme=DARK_BLUE_THEME` (12 thèmes, défaut BLUE_THEME), `?lang=de-CH` (défaut fr).
 * Voir docs/runbooks/visual-bench.md.
 */
defineOptions({ name: 'VisualBenchPage' });

import { computed, defineAsyncComponent, ref, watch, type Component } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { KNOWN_THEMES, useAppSettingsStore } from '@/app/stores/app-settings-store';
import { i18n, isAppLocale, type AppLocale } from '@/plugins/i18n';
import AppLocaleProvider from '@/components/shared/locale-provider/AppLocaleProvider.vue';
import AppRoot from '@/components/shared/root/AppRoot.vue';

const loaders = import.meta.glob<{ default: Component }>('./sections/*.vue');

const SECTIONS = Object.keys(loaders)
    .map((path) => path.replace('./sections/', '').replace(/\.vue$/, ''))
    .sort();

const route = useRoute();
const appSettings = useAppSettingsStore();

const sectionName = computed(() => String(route.params.section ?? ''));

const current = computed(() => {
    const loader = loaders[`./sections/${sectionName.value}.vue`];
    return loader ? defineAsyncComponent(loader) : null;
});

const wantedLocale = ref<AppLocale>('fr');

watch(
    () => [route.query.theme, route.query.lang],
    ([theme, lang]) => {
        const nextTheme = typeof theme === 'string' && KNOWN_THEMES.has(theme) ? theme : 'BLUE_THEME';
        appSettings.SET_THEME(nextTheme);
        const nextLang = typeof lang === 'string' && isAppLocale(lang) ? lang : 'fr';
        wantedLocale.value = nextLang;
        appSettings.SET_LOCALE(nextLang);
    },
    { immediate: true }
);

/**
 * La section ne se monte qu'une fois sa langue appliquée. Les messages des langues autres que le français arrivent en
 * différé (`loadLocaleMessages`) : une section qui traduit des libellés à sa création (listes d'onglets, d'items) les
 * gardait en français ou en allemand selon le chargement fini le premier (banc complet du 2026-12-21, NavigationBench).
 */
const localeReady = computed(() => i18n.global.locale.value === wantedLocale.value);
</script>

<template>
    <AppLocaleProvider :locale="appSettings.locale">
        <AppRoot :theme="appSettings.actTheme" class="visual-bench" :class="appSettings.actTheme">
            <main id="main-content" class="visual-bench__main">
                <h1 class="visual-bench__title">Banc visuel{{ sectionName ? ` — ${sectionName}` : '' }}</h1>
                <component :is="current" v-if="current && localeReady" />
                <nav v-else-if="!current" aria-label="Sections du banc">
                    <ul>
                        <li v-for="name in SECTIONS" :key="name">
                            <RouterLink :to="`/banc-visuel/${name}`">{{ name }}</RouterLink>
                        </li>
                    </ul>
                </nav>
            </main>
        </AppRoot>
    </AppLocaleProvider>
</template>

<style scoped>
.visual-bench {
    min-height: 100vh;
}

.visual-bench__main {
    padding: 24px;
}

.visual-bench__title {
    margin: 0 0 24px;
    font-size: 20px;
}
</style>
