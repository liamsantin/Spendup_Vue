import { createApp, watchEffect } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import { router } from './router';
import vuetify, { applyVuetifyDateLocale } from './plugins/vuetify';
// Police servie par Spend.Up (aucun appel à Google Fonts) : roadmap Conformité, phase 1.
import '@fontsource/inter-tight/400.css';
import '@fontsource/inter-tight/700.css';
import '@/scss/style.scss';
import '@/layouts/shell/assets/tokens.css';
import '@/layouts/shell/assets/motion.css';
import '@/assets/glass.css';
import 'vue3-perfect-scrollbar/style.css';
import { PerfectScrollbarPlugin } from 'vue3-perfect-scrollbar';

import { i18n } from '@/plugins/i18n';
import { resolveFormatLocale } from '@/features/user-settings/display-preferences';
import { SolarIconsPlugin, solarIconsDefaults } from '@/plugins/solar-icons';
import { registerDesktopDeepLinks } from '@/features/desktop';
import { startDesktopFileSync } from '@/features/files/sync';
import { setNativeNotificationNavigate } from '@/features/notifications';
import { isTauri } from '@/utils/helpers/platform-helpers';
import { revealDirective } from '@/directives/reveal';
import { crossHref } from '@/utils/helpers/app-target';
import { appThemePlugin } from '@/theme/appTheme';

const app = createApp(App);
app.use(createPinia());
app.use(router);
app.use(PerfectScrollbarPlugin);
app.use(i18n);
app.use(SolarIconsPlugin, solarIconsDefaults);
app.directive('reveal', revealDirective);
app.config.globalProperties.$crossHref = crossHref;

if (isTauri()) {
    const navigate = (path: string) => {
        void router.push(path);
    };
    setNativeNotificationNavigate(navigate);
    void registerDesktopDeepLinks(navigate);
    startDesktopFileSync();
}

// Dates Vuetify dans la locale complète des réglages (`fr-CH`, pas `fr-FR`), suivie à chaque changement.
watchEffect(() => {
    const appLocale = i18n.global.locale.value;
    applyVuetifyDateLocale(appLocale, resolveFormatLocale(appLocale));
});

// Feuille des thèmes maison juste après celle de Vuetify : même texte, même place dans la cascade (phase 1.2).
app.use(vuetify).use(appThemePlugin).mount('#app');
