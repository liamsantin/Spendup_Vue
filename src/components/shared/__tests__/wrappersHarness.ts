import { mount } from '@vue/test-utils';
import { expect, vi } from 'vitest';
import { defineComponent, nextTick, type Component, type Plugin } from 'vue';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import { mdi } from 'vuetify/iconsets/mdi-svg';
import { MDI_ALIASES } from '@/theme/icons';
import { APP_THEMES, DEFAULT_THEME } from '@/theme/themes';
import { VUETIFY_MESSAGES } from '@/utils/locales/vuetify-messages';

import KitAlert, { KitAlertTitle } from '@/components/shared/alert/KitAlert';
import AppAutocomplete from '@/components/shared/autocomplete/AppAutocomplete.vue';
import AppAvatar from '@/components/shared/avatar/AppAvatar.vue';
import AppBadge from '@/components/shared/badge/AppBadge.vue';
import AppBottomSheet from '@/components/shared/bottom-sheet/AppBottomSheet.vue';
import AppButton from '@/components/shared/button/AppButton.vue';
import AppCard from '@/components/shared/card/AppCard.vue';
import AppCardText from '@/components/shared/card/AppCardText.vue';
import KitBreadcrumbs from '@/components/shared/breadcrumb/KitBreadcrumbs';
import AppCheckboxField from '@/components/shared/checkbox/AppCheckboxField.vue';
import AppChip from '@/components/shared/chip/AppChip.vue';
import AppCalendar from '@/components/shared/date-picker/AppCalendar.vue';
import AppDefaultsProvider from '@/components/shared/defaults-provider/AppDefaultsProvider.vue';
import AppDialog from '@/components/shared/dialog/AppDialog.vue';
import AppDivider from '@/components/shared/divider/AppDivider.vue';
import AppExpansionPanel from '@/components/shared/expansion-panels/AppExpansionPanel.vue';
import AppExpansionPanelText from '@/components/shared/expansion-panels/AppExpansionPanelText.vue';
import AppExpansionPanelTitle from '@/components/shared/expansion-panels/AppExpansionPanelTitle.vue';
import AppExpansionPanels from '@/components/shared/expansion-panels/AppExpansionPanels.vue';
import AppForm from '@/components/shared/form/AppForm.vue';
import AppCol from '@/components/shared/grid/AppCol.vue';
import AppContainer from '@/components/shared/grid/AppContainer.vue';
import AppRow from '@/components/shared/grid/AppRow.vue';
import AppIcon from '@/components/shared/icon/AppIcon.vue';
import AppImage from '@/components/shared/image/AppImage.vue';
import AppLabel from '@/components/shared/label/AppLabel.vue';
import AppLayout from '@/components/shared/layout/AppLayout.vue';
import AppList from '@/components/shared/list/AppList.vue';
import AppListItem from '@/components/shared/list/AppListItem.vue';
import AppListItemTitle from '@/components/shared/list/AppListItemTitle.vue';
import AppLocaleProvider from '@/components/shared/locale-provider/AppLocaleProvider.vue';
import AppMenu from '@/components/shared/menu/AppMenu.vue';
import AppNavigationDrawer from '@/components/shared/navigation-drawer/AppNavigationDrawer.vue';
import AppOverlay from '@/components/shared/overlay/AppOverlay.vue';
import AppProgressCircular from '@/components/shared/progress/AppProgressCircular.vue';
import AppProgressLinear from '@/components/shared/progress/AppProgressLinear.vue';
import AppRoot from '@/components/shared/root/AppRoot.vue';
import KitRadio from '@/components/shared/radio/KitRadio';
import KitRadioGroup from '@/components/shared/radio/KitRadioGroup';
import AppSelectField from '@/components/shared/select-field/AppSelectField.vue';
import AppSheet from '@/components/shared/sheet/AppSheet.vue';
import AppSpacer from '@/components/shared/spacer/AppSpacer.vue';
import KitTab from '@/components/shared/tabs/KitTab';
import KitTabs from '@/components/shared/tabs/KitTabs';
import KitSwitch from '@/components/shared/switch/KitSwitch';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';
import AppTextarea from '@/components/shared/textarea/AppTextarea.vue';
import AppToolbar from '@/components/shared/toolbar/AppToolbar.vue';
import AppTooltip from '@/components/shared/tooltip/AppTooltip.vue';
import AppTopBar from '@/components/shared/top-bar/AppTopBar.vue';
import AppVirtualScroll from '@/components/shared/virtual-scroll/AppVirtualScroll.vue';
import AppWindow from '@/components/shared/window/AppWindow.vue';
import AppWindowItem from '@/components/shared/window/AppWindowItem.vue';

/**
 * Outils de comparaison des composants maison avec ceux de Vuetify (sortie de Vuetify), partagés par les tests
 * `vuetify-wrappers*.test.ts`. Un gabarit est écrit avec les balises Vuetify, puis rendu une seconde fois avec les
 * composants maison (`v-x` → `App…`) : les deux rendus doivent être identiques. Disparaît avec Vuetify (phase 7).
 */

/** Balise Vuetify → enveloppe (même table que le codemod de la phase 2.2). */
export const WRAPPERS: Record<string, [string, Component]> = {
    'v-text-field': ['AppTextField', AppTextField],
    'v-textarea': ['AppTextarea', AppTextarea],
    'v-select': ['AppSelectField', AppSelectField],
    'v-autocomplete': ['AppAutocomplete', AppAutocomplete],
    'v-checkbox': ['AppCheckboxField', AppCheckboxField],
    'v-form': ['AppForm', AppForm],
    'v-btn': ['AppButton', AppButton],
    'v-menu': ['AppMenu', AppMenu],
    'v-tooltip': ['AppTooltip', AppTooltip],
    'v-bottom-sheet': ['AppBottomSheet', AppBottomSheet],
    'v-dialog': ['AppDialog', AppDialog],
    'v-overlay': ['AppOverlay', AppOverlay],
    'v-sheet': ['AppSheet', AppSheet],
    'v-card': ['AppCard', AppCard],
    'v-card-text': ['AppCardText', AppCardText],
    'v-divider': ['AppDivider', AppDivider],
    'v-spacer': ['AppSpacer', AppSpacer],
    'v-list': ['AppList', AppList],
    'v-list-item': ['AppListItem', AppListItem],
    'v-list-item-title': ['AppListItemTitle', AppListItemTitle],
    'v-label': ['AppLabel', AppLabel],
    'v-container': ['AppContainer', AppContainer],
    'v-row': ['AppRow', AppRow],
    'v-col': ['AppCol', AppCol],
    'v-img': ['AppImage', AppImage],
    'v-avatar': ['AppAvatar', AppAvatar],
    'v-badge': ['AppBadge', AppBadge],
    'v-icon': ['AppIcon', AppIcon],
    'v-chip': ['AppChip', AppChip],
    'v-progress-linear': ['AppProgressLinear', AppProgressLinear],
    'v-progress-circular': ['AppProgressCircular', AppProgressCircular],
    'v-virtual-scroll': ['AppVirtualScroll', AppVirtualScroll],
    'v-window': ['AppWindow', AppWindow],
    'v-window-item': ['AppWindowItem', AppWindowItem],
    'v-expansion-panels': ['AppExpansionPanels', AppExpansionPanels],
    'v-expansion-panel': ['AppExpansionPanel', AppExpansionPanel],
    'v-expansion-panel-title': ['AppExpansionPanelTitle', AppExpansionPanelTitle],
    'v-expansion-panel-text': ['AppExpansionPanelText', AppExpansionPanelText],
    'v-toolbar': ['AppToolbar', AppToolbar],
    'v-app-bar': ['AppTopBar', AppTopBar],
    'v-navigation-drawer': ['AppNavigationDrawer', AppNavigationDrawer],
    'v-app': ['AppRoot', AppRoot],
    'v-layout': ['AppLayout', AppLayout],
    'v-locale-provider': ['AppLocaleProvider', AppLocaleProvider],
    'v-defaults-provider': ['AppDefaultsProvider', AppDefaultsProvider],
    'v-date-picker': ['AppCalendar', AppCalendar],
    // Phase 3 : pièces internes des composants maison (pas d'enveloppe publique).
    'v-alert': ['KitAlert', KitAlert],
    'v-alert-title': ['KitAlertTitle', KitAlertTitle],
    'v-breadcrumbs': ['KitBreadcrumbs', KitBreadcrumbs],
    // Phase 4 : idem pour les champs.
    'v-radio-group': ['KitRadioGroup', KitRadioGroup],
    'v-radio': ['KitRadio', KitRadio],
    'v-switch': ['KitSwitch', KitSwitch],
    // Phase 6 : idem pour les onglets.
    'v-tabs': ['KitTabs', KitTabs],
    'v-tab': ['KitTab', KitTab]
};

/** Mêmes défauts globaux que `src/plugins/vuetify.ts` (ils doivent toujours s'appliquer à travers l'enveloppe). */
export const vuetify = createVuetify({
    components,
    // Icônes de l'application (plugins/vuetify.ts) : tracés SVG, pas de police.
    icons: { defaultSet: 'mdi', aliases: MDI_ALIASES, sets: { mdi } },
    locale: { locale: 'fr', fallback: 'en', messages: VUETIFY_MESSAGES },
    theme: { defaultTheme: DEFAULT_THEME, themes: APP_THEMES },
    date: { locale: { fr: 'fr-CH', en: 'en-US', 'de-CH': 'de-CH', 'it-CH': 'it-CH' } },
    defaults: {
        VCard: { rounded: 'md' },
        VTextField: { variant: 'outlined', density: 'comfortable', color: 'primary' },
        VTextarea: { variant: 'outlined', density: 'comfortable', color: 'primary' },
        VSelect: { variant: 'outlined', density: 'comfortable', color: 'primary' },
        VListItem: { minHeight: '45px' },
        VTooltip: { location: 'top' }
    }
});

/** Remplace chaque balise Vuetify par son enveloppe (ouvrante, fermante, auto-fermante). */
export function wrap(template: string): string {
    return template.replace(/<(\/?)(v-[a-z-]+)(?=[\s/>])/g, (all, slash: string, tag: string) =>
        WRAPPERS[tag] ? `<${slash}${WRAPPERS[tag][0]}` : all
    );
}

export const wrapperComponents = Object.fromEntries(Object.values(WRAPPERS));

export async function render(template: string, data: Record<string, unknown>, withWrappers: boolean): Promise<string> {
    const Parent = defineComponent({
        name: 'Parent',
        __scopeId: 'data-v-parent',
        components: withWrappers ? wrapperComponents : {},
        data: () => structuredClone(data),
        template: withWrappers ? wrap(template) : template
    });
    // Conteneur des surcouches de Vuetify compris : chaque rendu part d'une page vide.
    document.body.innerHTML = '';
    const wrapper = mount(Parent, { attachTo: document.body, global: { plugins: [vuetify] } });
    await nextTick();
    await nextTick();
    const html = document.body.innerHTML;
    wrapper.unmount();
    return html;
}

/** jsdom n'a pas de `ResizeObserver` (champ de texte multiligne, défilement virtuel, mise en page). */
globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
};

globalThis.visualViewport ??= Object.assign(new EventTarget(), {
    width: 1024,
    height: 768,
    offsetLeft: 0,
    offsetTop: 0,
    pageLeft: 0,
    pageTop: 0,
    scale: 1,
    onresize: null,
    onscroll: null,
    onscrollend: null
}) as unknown as VisualViewport;

export type Case = [name: string, template: string, data?: Record<string, unknown>];

/**
 * Parcours joués sur les deux rendus : le HTML et les données de la page doivent rester identiques après chaque étape
 * (focus, saisie, effacement, validation, clic sur le libellé, clavier).
 */
export type Step = (
    find: <E extends HTMLElement = HTMLInputElement>(selector: string) => E,
    instance: { $refs: Record<string, unknown> }
) => unknown;

export function type(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
}
export const press = (el: HTMLElement, key: string) =>
    el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
export const mousedown = (el: HTMLElement) => el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));

/** Ouverture ou fermeture d'un menu : plusieurs images d'animation. */
export const MENU_DELAY = 90;
export const VILLES = [
    { title: 'Aigle', value: 'a' },
    { title: 'Bulle', value: 'b' },
    { title: 'Coppet', value: 'c' },
    { title: 'Cully', value: 'd', props: { disabled: true } },
    { title: 'Prilly', value: 'p' }
];

export type Journey = [name: string, template: string, data: Record<string, unknown>, steps: Step[], delay?: number];

export async function play(
    template: string,
    data: Record<string, unknown>,
    steps: Step[],
    delay: number,
    withWrappers: boolean,
    plugins: () => Plugin[] = () => []
): Promise<string[]> {
    const Parent = defineComponent({
        name: 'Parent',
        components: withWrappers ? wrapperComponents : {},
        data: () => structuredClone(data) as Record<string, unknown> & { journal: unknown[] },
        methods: {
            noter(value: unknown) {
                this.journal.push(value);
            }
        },
        template: withWrappers ? wrap(template) : template
    });
    document.body.innerHTML = '';
    // jsdom ne met rien en page : tout élément est dit visible, sinon aucun élément de liste ne prend le focus.
    const visible = vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockImplementation(function (this: HTMLElement) {
        return this.parentElement;
    });
    const wrapper = mount(Parent, {
        attachTo: document.body,
        // Vraies transitions pour les menus (leur ouverture en dépend) ; ailleurs, celles que simule la bibliothèque de test.
        global: { plugins: [vuetify, ...plugins()], stubs: delay < MENU_DELAY ? {} : { transition: false, 'transition-group': false } }
    });
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    async function settle() {
        await wait(delay);
        // L'état est relevé une fois les animations finies (DOM stable : libellé flottant, menu), jamais au milieu.
        for (let i = 0, last = ''; i < 25; i++) {
            const html = document.body.innerHTML;
            if (html === last && !/visibility: hidden|-(enter|leave)-active/.test(html)) return;
            last = html;
            await wait(delay < MENU_DELAY ? 20 : 40);
        }
        throw new Error('DOM jamais stable');
    }
    const states: string[] = [];
    const record = async () => {
        await settle();
        const active = document.activeElement?.id ?? '';
        const values = [...document.querySelectorAll<HTMLInputElement>('input, textarea')].map((el) => [el.value, el.checked]);
        // <html> porte le blocage du défilement des surcouches.
        const page = [document.documentElement.className, document.documentElement.getAttribute('style')];
        states.push(JSON.stringify([wrapper.vm.$data, active, values, page]) + document.body.innerHTML);
    };
    const find = (selector: string) => {
        const el = document.querySelector(selector);
        if (!el) throw new Error(`introuvable après ${states.length - 1} étape(s) : ${selector}`);
        return el as never;
    };
    try {
        await record();
        for (const step of steps) {
            await step(find, wrapper.vm as never);
            await record();
        }
    } finally {
        // Même si une étape échoue : une surcouche restée ouverte fausserait le parcours suivant.
        wrapper.unmount();
        visible.mockRestore();
    }
    return states;
}

/** Même HTML pour les deux rendus du gabarit. */
export async function expectSameHtml(template: string, data: Record<string, unknown> = {}): Promise<void> {
    const raw = await render(template, data, false);
    const wrapped = await render(template, data, true);
    expect(raw).toContain('data-v-parent');
    expect(wrapped).toBe(raw);
}

/** Un parcours attend de vraies transitions, sur deux rendus : plus long que la limite par défaut quand la machine est chargée. */
export const JOURNEY_TIMEOUT = 30_000;

/** Même état (HTML, données, focus) après chaque étape du parcours. */
export async function expectSameJourney(
    template: string,
    data: Record<string, unknown>,
    steps: Step[],
    delay = 25,
    plugins?: () => Plugin[]
): Promise<void> {
    const raw = await play(template, data, steps, delay, false, plugins);
    const wrapped = await play(template, data, steps, delay, true, plugins);
    expect(raw).toHaveLength(steps.length + 1);
    // Chaque étape a un effet visible : un parcours qui ne ferait rien ne prouverait rien.
    expect(new Set(raw).size).toBeGreaterThan(2);
    wrapped.forEach((state, index) => expect(state, `étape ${index}`).toBe(raw[index]));
}
