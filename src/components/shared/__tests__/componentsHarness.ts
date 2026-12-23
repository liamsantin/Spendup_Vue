import { mount } from '@vue/test-utils';
import { expect, vi } from 'vitest';
import { defineComponent, nextTick, type Component, type Plugin } from 'vue';
import { MDI_ALIASES } from '@/theme/icons';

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
 * Outils des tests de rendu des composants maison (`components-*.test.ts`) : un gabarit rendu dans une page vide, et des
 * parcours joués dessus. La page est comparée à un instantané, une ligne par élément ; un parcours ne garde que ce que
 * chaque étape change.
 */

/** Composants que les gabarits peuvent nommer. */
export const components: Record<string, Component> = {
    AppAutocomplete,
    AppAvatar,
    AppBadge,
    AppBottomSheet,
    AppButton,
    AppCalendar,
    AppCard,
    AppCardText,
    AppCheckboxField,
    AppChip,
    AppCol,
    AppContainer,
    AppDefaultsProvider,
    AppDialog,
    AppDivider,
    AppExpansionPanel,
    AppExpansionPanels,
    AppExpansionPanelText,
    AppExpansionPanelTitle,
    AppForm,
    AppIcon,
    AppImage,
    AppLabel,
    AppLayout,
    AppList,
    AppListItem,
    AppListItemTitle,
    AppLocaleProvider,
    AppMenu,
    AppNavigationDrawer,
    AppOverlay,
    AppProgressCircular,
    AppProgressLinear,
    AppRoot,
    AppRow,
    AppSelectField,
    AppSheet,
    AppSpacer,
    AppTextarea,
    AppTextField,
    AppToolbar,
    AppTooltip,
    AppTopBar,
    AppVirtualScroll,
    AppWindow,
    AppWindowItem,
    KitAlert,
    KitAlertTitle,
    KitBreadcrumbs,
    KitRadio,
    KitRadioGroup,
    KitSwitch,
    KitTab,
    KitTabs
};

/** Nom de chaque tracé d'icône (le premier s'il en a plusieurs) : l'instantané cite `$close`, pas le tracé. */
const ICON_NAMES = new Map(
    Object.entries(MDI_ALIASES)
        .reverse()
        .map(([name, path]) => [path.replace(/^svg:/, ''), name])
);

/**
 * Page en arbre lisible, une ligne par élément : `button.app-button.extra[type="button"] Texte`. Omis : commentaires de Vue,
 * contenu des barres de chargement au repos (chaque champ en a une).
 */
export function outline(root: Element = document.body, depth = 0): string {
    const rows: string[] = [];
    for (const node of root.childNodes) {
        const indent = '  '.repeat(depth);
        if (node instanceof Element) {
            const classes = [...node.classList].map((name) => `.${name}`).join('');
            const icon = node.localName === 'svg' && ICON_NAMES.get(node.querySelector(':scope > path')?.getAttribute('d') ?? '');
            if (icon) {
                rows.push(`${indent}svg${classes} $${icon}`);
                continue;
            }
            const attributes = [...node.attributes]
                .filter(({ name }) => name !== 'class')
                .map(({ name, value }) => `[${name}${value && `="${value}"`}]`);
            rows.push(`${indent}${node.localName}${classes}${attributes.join('')}`);
            const children = node.matches('.app-progress-linear[aria-hidden="true"]') ? '' : outline(node, depth + 1);
            // Un texte seul reste sur la ligne de son élément.
            if (children && !node.firstElementChild) rows.push(`${rows.pop()} ${children.trim()}`);
            else if (children) rows.push(children);
        } else if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) {
            rows.push(`${indent}${node.textContent.trim()}`);
        }
    }
    return rows.join('\n');
}

async function render(template: string, data: Record<string, unknown>, read: () => string): Promise<string> {
    const Parent = defineComponent({
        name: 'Parent',
        // Les styles `scoped` d'une page atteignent la racine des composants.
        __scopeId: 'data-v-parent',
        components,
        data: () => structuredClone(data),
        template
    });
    // Conteneur des surcouches compris : chaque rendu part d'une page vide.
    document.body.innerHTML = '';
    const wrapper = mount(Parent, { attachTo: document.body });
    await nextTick();
    await nextTick();
    const page = read();
    wrapper.unmount();
    return page;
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
 * Étape d'un parcours (focus, saisie, effacement, validation, clic sur le libellé, clavier) : le HTML et les données de la
 * page sont relevés après chacune.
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

async function play(
    template: string,
    data: Record<string, unknown>,
    steps: Step[],
    { delay = 25, plugins = () => [], read = outline }: JourneyOptions
): Promise<State[]> {
    const Parent = defineComponent({
        name: 'Parent',
        components,
        data: () => structuredClone(data) as Record<string, unknown> & { journal: unknown[] },
        methods: {
            noter(value: unknown) {
                this.journal.push(value);
            }
        },
        template
    });
    document.body.innerHTML = '';
    // jsdom ne met rien en page : tout élément est dit visible, sinon aucun élément de liste ne prend le focus.
    const visible = vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockImplementation(function (this: HTMLElement) {
        return this.parentElement;
    });
    const wrapper = mount(Parent, {
        attachTo: document.body,
        // Vraies transitions pour les menus (leur ouverture en dépend) ; ailleurs, celles que simule la bibliothèque de test.
        global: { plugins: plugins(), stubs: delay < MENU_DELAY ? {} : { transition: false, 'transition-group': false } }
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
    const states: State[] = [];
    const record = async () => {
        await settle();
        const active = document.activeElement?.id ?? '';
        const values = [...document.querySelectorAll<HTMLInputElement>('input, textarea')].map((el) => [el.value, el.checked]);
        // <html> porte le blocage du défilement des surcouches.
        const page = [document.documentElement.className, document.documentElement.getAttribute('style')];
        states.push({ data: JSON.stringify({ données: wrapper.vm.$data, focus: active, champs: values, page }), page: read() });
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

/** Rendu d'un gabarit ; `read` : ce qu'on en garde (toute la page par défaut). */
export async function expectHtml(template: string, data: Record<string, unknown> = {}, read = outline): Promise<void> {
    expect(await render(template, data, read)).toMatchSnapshot();
}

/**
 * Lignes retirées (`-`) puis ajoutées (`+`) d'un état à l'autre. D'un élément retiré ou remplacé, sa ligne et le nombre de
 * lignes retirées dessous : l'état précédent les donne déjà.
 */
function changes(before: string, after: string): string {
    const added = after.split('\n');
    const removed: { line: string; depth: number; below: number }[] = [];
    let top: (typeof removed)[number] | null = null;
    for (const line of before.split('\n')) {
        const depth = line.search(/\S/);
        if (top && depth <= top.depth) top = null;
        const index = added.indexOf(line);
        if (index >= 0) added.splice(index, 1);
        else if (top) top.below++;
        else removed.push((top = { line, depth, below: 0 }));
    }
    return [
        ...removed.map(({ line, below }) => `- ${line}${below ? ` (et ${below} dessous)` : ''}`),
        ...added.map((line) => `+ ${line}`)
    ].join('\n');
}

/** Page relevée après une étape. */
interface State {
    /** Données de la page, focus et valeurs des champs (JSON). */
    data: string;
    page: string;
}

export interface JourneyOptions {
    /** Attente après chaque étape ; à partir de `MENU_DELAY`, les vraies transitions sont jouées. */
    delay?: number;
    plugins?: () => Plugin[];
    read?: () => string;
}

/** Un parcours attend de vraies transitions : plus long que la limite par défaut quand la machine est chargée. */
export const JOURNEY_TIMEOUT = 30_000;

/** État de départ (HTML, données, focus), puis ce que change chaque étape du parcours. */
export async function expectJourney(
    template: string,
    data: Record<string, unknown>,
    steps: Step[],
    options: JourneyOptions = {}
): Promise<void> {
    const states = await play(template, data, steps, options);
    expect(`${states[0].data}\n${states[0].page}`).toMatchSnapshot('départ');
    states.slice(1).forEach(({ data: state, page }, index) => {
        expect(`${state}\n${changes(states[index].page, page)}`).toMatchSnapshot(`étape ${index + 1}`);
    });
}
