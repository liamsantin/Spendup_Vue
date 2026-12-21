/**
 * Enveloppes de la phase 2 (sortie de Vuetify) : chaque `App<Nom>` rend exactement le HTML du composant de Vuetify qu'il
 * enveloppe, avec les props, attributs nus, événements, slots et classes relevés dans le code. Le gabarit est écrit une
 * fois avec les balises Vuetify, puis une seconde fois avec les enveloppes (`v-x` → `App…`), et les deux rendus doivent
 * être identiques ; le parent porte un `scopeId` pour vérifier que ses styles `scoped` atteignent toujours la racine.
 */
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { defineComponent, nextTick, type Component } from 'vue';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';

import AppAutocomplete from '@/components/shared/autocomplete/AppAutocomplete.vue';
import AppAvatar from '@/components/shared/avatar/AppAvatar.vue';
import AppBadge from '@/components/shared/badge/AppBadge.vue';
import AppBottomSheet from '@/components/shared/bottom-sheet/AppBottomSheet.vue';
import AppButton from '@/components/shared/button/AppButton.vue';
import AppCard from '@/components/shared/card/AppCard.vue';
import AppCardText from '@/components/shared/card/AppCardText.vue';
import AppCheckboxField from '@/components/shared/checkbox/AppCheckboxField.vue';
import AppChip from '@/components/shared/chip/AppChip.vue';
import AppCalendar from '@/components/shared/date-picker/AppCalendar.vue';
import AppDefaultsProvider from '@/components/shared/defaults-provider/AppDefaultsProvider.vue';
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
import AppSelectField from '@/components/shared/select-field/AppSelectField.vue';
import AppSheet from '@/components/shared/sheet/AppSheet.vue';
import AppSpacer from '@/components/shared/spacer/AppSpacer.vue';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';
import AppTextarea from '@/components/shared/textarea/AppTextarea.vue';
import AppToolbar from '@/components/shared/toolbar/AppToolbar.vue';
import AppTooltip from '@/components/shared/tooltip/AppTooltip.vue';
import AppTopBar from '@/components/shared/top-bar/AppTopBar.vue';
import AppVirtualScroll from '@/components/shared/virtual-scroll/AppVirtualScroll.vue';
import AppWindow from '@/components/shared/window/AppWindow.vue';
import AppWindowItem from '@/components/shared/window/AppWindowItem.vue';

/** Balise Vuetify → enveloppe (même table que le codemod de la phase 2.2). */
const WRAPPERS: Record<string, [string, Component]> = {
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
    'v-date-picker': ['AppCalendar', AppCalendar]
};

/** Mêmes défauts globaux que `src/plugins/vuetify.ts` (ils doivent toujours s'appliquer à travers l'enveloppe). */
const vuetify = createVuetify({
    components,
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
function wrap(template: string): string {
    return template.replace(/<(\/?)(v-[a-z-]+)(?=[\s/>])/g, (all, slash: string, tag: string) =>
        WRAPPERS[tag] ? `<${slash}${WRAPPERS[tag][0]}` : all
    );
}

const wrapperComponents = Object.fromEntries(Object.values(WRAPPERS));

async function render(template: string, data: Record<string, unknown>, withWrappers: boolean): Promise<string> {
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

afterEach(() => {
    document.body.innerHTML = '';
});

/** Cas tirés de l'inventaire des usages (attributs les plus fréquents, attributs nus, slots). */
const CASES: Array<[string, string, Record<string, unknown>?]> = [
    [
        'v-text-field',
        `<v-text-field id="montant" v-model="texte" variant="outlined" hide-details color="primary" type="text" inputmode="decimal"
            maxlength="12" placeholder="0.00" autocomplete="off" suffix="CHF" step="0.01" aria-label="Montant" class="extra"
            :error="true" :error-messages="['Requis']" persistent-hint hint="Aide" clearable readonly>
            <template #prepend-inner><span>CHF</span></template>
         </v-text-field>`,
        { texte: '12.50' }
    ],
    [
        'v-text-field (désactivé, densité)',
        `<v-text-field model-value="x" density="compact" disabled label="Libellé" counter maxlength="20" required />`
    ],
    [
        'v-textarea',
        `<v-textarea id="note" v-model="texte" variant="outlined" rows="3" auto-grow hide-details maxlength="200" counter
            aria-label="Note" :counter-value="(v) => v.length" persistent-hint hint="Aide" />`,
        { texte: 'Bonjour' }
    ],
    [
        'v-select',
        `<v-select id="choix" v-model="valeurs" :items="['a', 'b', 'c']" multiple chips closable-chips clearable hide-details
            variant="outlined" color="primary" placeholder="Choisir" />`,
        { valeurs: ['a', 'b'] }
    ],
    [
        'v-autocomplete',
        `<v-autocomplete id="tiers" v-model="valeur" :items="[{ t: 'Un', v: 1 }, { t: 'Deux', v: 2 }]" item-title="t"
            item-value="v" clearable auto-select-first no-data-text="Rien" :loading="false" hide-details variant="outlined" />`,
        { valeur: 2 }
    ],
    [
        'v-checkbox',
        `<v-checkbox v-model="coche" color="primary" density="compact" hide-details>
            <template #label><span>J'accepte</span></template>
         </v-checkbox>`,
        { coche: true }
    ],
    [
        'v-form',
        `<v-form v-model="valide" class="formulaire" @submit.prevent>
            <v-text-field model-value="a" :rules="[(v) => !!v || 'Requis']" />
         </v-form>`,
        { valide: null }
    ],
    [
        'v-btn',
        `<div>
            <v-btn color="primary" size="small" flat variant="tonal" block rounded class="btn" aria-label="Valider">Valider</v-btn>
            <v-btn icon="$prev" density="comfortable" variant="text" aria-label="Précédent" />
            <v-btn href="https://example.org" target="_blank" rel="noopener" append-icon="$next" text="Lien" />
            <v-btn type="submit" :loading="true" :disabled="true">Envoyer</v-btn>
         </div>`
    ],
    [
        'v-menu (fermé et ouvert)',
        `<div>
            <v-menu location="bottom end" offset="8" :close-on-content-click="false">
                <template #activator="{ props }"><button v-bind="props">Ouvrir</button></template>
                <div>Contenu</div>
            </v-menu>
            <v-menu :model-value="true" location="bottom" scrim opacity="0" content-class="menu" min-width="200">
                <template #activator="{ props }"><button v-bind="props">Ouvert</button></template>
                <div>Contenu ouvert</div>
            </v-menu>
         </div>`
    ],
    [
        'v-tooltip',
        `<div>
            <span>Cible<v-tooltip activator="parent" location="bottom" interactive open-delay="200">Aide</v-tooltip></span>
            <v-tooltip :model-value="true" interactive content-class="bulle">
                <template #activator="{ props }"><span v-bind="props">Info</span></template>
                Texte
            </v-tooltip>
         </div>`
    ],
    [
        "surcouche dans le slot d'un autre composant",
        `<v-card class="carte">
            <v-menu :model-value="true" class="menu-page">
                <template #activator="{ props }"><button v-bind="props">Ouvert</button></template>
                <v-list><v-list-item title="Choix" /></v-list>
            </v-menu>
         </v-card>`
    ],
    ['v-bottom-sheet', `<v-bottom-sheet :model-value="true" aria-label="Actions"><div>Feuille</div></v-bottom-sheet>`],
    [
        'v-overlay',
        `<div style="position: relative">
            <v-overlay :model-value="true" contained persistent :close-on-back="false" no-click-animation class="voile" scrim="black" opacity="0.4" />
         </div>`
    ],
    [
        'surfaces',
        `<div>
            <v-sheet elevation="2" rounded width="200" class="feuille" role="region" aria-label="Zone">Feuille</v-sheet>
            <v-card elevation="0" class="carte"><v-card-text>Texte</v-card-text></v-card>
            <v-card rounded="lg">Carte</v-card>
            <v-divider class="my-2" />
            <v-label class="libelle">Libellé</v-label>
         </div>`
    ],
    [
        'listes',
        `<v-list density="compact" min-width="200" class="liste">
            <v-list-item title="Un" subtitle="Premier" link lines="two"><template #prepend><span>•</span></template></v-list-item>
            <v-list-item disabled rounded color="primary" data-test="deux"><v-list-item-title class="titre">Deux</v-list-item-title></v-list-item>
         </v-list>`
    ],
    [
        'grille',
        `<v-container class="conteneur" id="grille">
            <v-row justify="center" align="center" class="ligne">
                <v-col cols="12" md="6" lg="4">A</v-col>
                <v-spacer />
                <v-col cols="12" md="6">B</v-col>
            </v-row>
         </v-container>`
    ],
    [
        'image, avatar, badge, icône, puce',
        `<div>
            <v-img src="/logo.svg" alt="Logo" cover width="40" height="40" eager max-width="80" class="image" />
            <v-avatar size="32" color="primary" start class="avatar">AB</v-avatar>
            <v-badge class="pastille" content="3" :model-value="true"><span>Cloche</span></v-badge>
            <v-icon class="icone" icon="$next" />
            <v-chip class="puce" color="primary" rounded="lg" variant="tonal" size="small" label>Puce</v-chip>
         </div>`
    ],
    [
        'progression',
        `<div>
            <v-progress-linear color="primary" height="6" :model-value="40" rounded aria-label="Avancement" />
            <v-progress-linear indeterminate class="barre" />
            <v-progress-circular indeterminate size="24" width="3" color="primary" />
         </div>`
    ],
    [
        'v-virtual-scroll',
        `<v-virtual-scroll :items="['a', 'b', 'c']" height="120" item-height="40" class="defilement">
            <template #default="{ item, index }"><div>{{ index }} {{ item }}</div></template>
         </v-virtual-scroll>`
    ],
    [
        'v-window',
        `<v-window v-model="onglet">
            <v-window-item value="un">Un</v-window-item>
            <v-window-item value="deux">Deux</v-window-item>
         </v-window>`,
        { onglet: 'deux' }
    ],
    [
        'v-expansion-panels',
        `<v-expansion-panels v-model="ouverts" multiple elevation="0" class="panneaux">
            <v-expansion-panel v-for="n in 2" :key="n" :value="n" elevation="0" class="panneau" :disabled="n === 2">
                <v-expansion-panel-title class="titre" collapse-icon="$collapse" expand-icon="$expand">Titre {{ n }}</v-expansion-panel-title>
                <v-expansion-panel-text class="texte">Texte {{ n }}</v-expansion-panel-text>
            </v-expansion-panel>
         </v-expansion-panels>`,
        { ouverts: [1] }
    ],
    [
        'coquille',
        `<v-app class="racine" theme="light">
            <v-layout>
                <v-app-bar class="barre" height="64" color="surface" flat fixed elevation="0">Barre</v-app-bar>
                <v-navigation-drawer v-model="tiroir" class="tiroir" location="right" temporary width="280">Tiroir</v-navigation-drawer>
                <v-toolbar class="outils">Outils</v-toolbar>
            </v-layout>
         </v-app>`,
        { tiroir: true }
    ],
    [
        'fournisseurs',
        `<v-locale-provider locale="de-CH">
            <v-defaults-provider :defaults="{ VBtn: { density: 'comfortable', variant: 'text' } }">
                <v-btn icon="$prev" aria-label="Zurück" />
            </v-defaults-provider>
         </v-locale-provider>`
    ],
    [
        'v-date-picker',
        `<v-date-picker v-model="jour" color="primary" :show-adjacent-months="false" :first-day-of-week="1" max="2026-12-31">
            <template #controls="{ monthText, yearText }"><div class="controles">{{ monthText }} {{ yearText }}</div></template>
         </v-date-picker>`,
        { jour: new Date(2026, 11, 21) }
    ]
];

describe('enveloppes Vuetify (phase 2) : même HTML que le composant enveloppé', () => {
    it('le gabarit des cas couvre toutes les enveloppes', () => {
        const covered = new Set(CASES.flatMap(([, template]) => [...template.matchAll(/<(v-[a-z-]+)/g)].map((m) => m[1])));
        expect([...covered].sort()).toEqual(Object.keys(WRAPPERS).sort());
    });

    it("une référence posée sur l'enveloppe donne l'instance intérieure", async () => {
        const Parent = defineComponent({
            components: { AppForm, AppTextField },
            template: `<AppForm ref="formulaire"><AppTextField ref="champ" model-value="" :rules="[(v) => !!v || 'Requis']" /></AppForm>`
        });
        const wrapper = mount(Parent, { attachTo: document.body, global: { plugins: [vuetify] } });
        const refs = wrapper.vm.$refs as Record<string, { $el: Element; focus: () => void; validate: () => Promise<{ valid: boolean }> }>;
        expect(refs.champ.$el.classList.contains('v-text-field')).toBe(true);
        expect('focus' in refs.champ).toBe(true);
        refs.champ.focus();
        expect(document.activeElement).toBe(refs.champ.$el.querySelector('input'));
        await expect(refs.formulaire.validate()).resolves.toMatchObject({ valid: false });
        wrapper.unmount();
    });

    it.each(CASES)('%s', async (_name, template, data = {}) => {
        const raw = await render(template, data, false);
        const wrapped = await render(template, data, true);
        expect(raw).toContain('data-v-parent');
        expect(wrapped).toBe(raw);
    });
});
