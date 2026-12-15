<script setup lang="ts">
/**
 * Banc visuel (build de test `--mode visual`, jamais déployé) : galerie des composants pour la sortie
 * de Vuetify. Une section par famille (`./sections/<Famille>Bench.vue`), ouverte par `/banc-visuel/<Famille>Bench`.
 * Paramètres : `?theme=DARK_BLUE_THEME` (12 thèmes, défaut BLUE_THEME), `?lang=de-CH` (défaut fr).
 * Voir docs/runbooks/visual-bench.md.
 */
defineOptions({ name: 'VisualBenchPage' });

import { computed, defineAsyncComponent, watch, type Component } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { KNOWN_THEMES, useAppSettingsStore } from '@/app/stores/app-settings-store';
import { isAppLocale } from '@/plugins/i18n';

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

watch(
    () => [route.query.theme, route.query.lang],
    ([theme, lang]) => {
        const nextTheme = typeof theme === 'string' && KNOWN_THEMES.has(theme) ? theme : 'BLUE_THEME';
        appSettings.SET_THEME(nextTheme);
        const nextLang = typeof lang === 'string' && isAppLocale(lang) ? lang : 'fr';
        appSettings.SET_LOCALE(nextLang);
    },
    { immediate: true }
);
</script>

<template>
    <v-locale-provider :locale="appSettings.locale">
        <v-app :theme="appSettings.actTheme" class="visual-bench" :class="appSettings.actTheme">
            <main id="main-content" class="visual-bench__main">
                <h1 class="visual-bench__title">Banc visuel{{ sectionName ? ` — ${sectionName}` : '' }}</h1>
                <component :is="current" v-if="current" />
                <nav v-else aria-label="Sections du banc">
                    <ul>
                        <li v-for="name in SECTIONS" :key="name">
                            <RouterLink :to="`/banc-visuel/${name}`">{{ name }}</RouterLink>
                        </li>
                    </ul>
                </nav>
            </main>
        </v-app>
    </v-locale-provider>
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
