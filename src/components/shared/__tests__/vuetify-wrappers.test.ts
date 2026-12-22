/**
 * Enveloppes de la phase 2 (sortie de Vuetify) : chaque `App<Nom>` rend exactement le HTML du composant de Vuetify qu'il
 * enveloppe, avec les props, attributs nus, événements, slots et classes relevés dans le code. Le gabarit est écrit une
 * fois avec les balises Vuetify, puis une seconde fois avec les enveloppes (`v-x` → `App…`), et les deux rendus doivent
 * être identiques ; le parent porte un `scopeId` pour vérifier que ses styles `scoped` atteignent toujours la racine.
 */
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, nextTick, type Component } from 'vue';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import { mdi } from 'vuetify/iconsets/mdi-svg';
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
import KitSwitch from '@/components/shared/switch/KitSwitch';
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
    'v-date-picker': ['AppCalendar', AppCalendar],
    // Phase 3 : pièces internes des composants maison (pas d'enveloppe publique).
    'v-alert': ['KitAlert', KitAlert],
    'v-alert-title': ['KitAlertTitle', KitAlertTitle],
    'v-breadcrumbs': ['KitBreadcrumbs', KitBreadcrumbs],
    // Phase 4 : idem pour les champs.
    'v-radio-group': ['KitRadioGroup', KitRadioGroup],
    'v-radio': ['KitRadio', KitRadio],
    'v-switch': ['KitSwitch', KitSwitch]
};

/** Mêmes défauts globaux que `src/plugins/vuetify.ts` (ils doivent toujours s'appliquer à travers l'enveloppe). */
const vuetify = createVuetify({
    components,
    // Icônes de l'application (plugins/vuetify.ts) : tracés SVG, pas de police.
    icons: { defaultSet: 'mdi', aliases: MDI_ALIASES, sets: { mdi } },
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
    ],
    // --- Phase 3 : composants simples maison (variantes relevées à l'inventaire) ---
    [
        'boutons (variantes)',
        `<div>
            <v-btn variant="text" size="large" color="white">A</v-btn>
            <v-btn variant="outlined" size="x-large" color="textPrimary" rounded="xl">B</v-btn>
            <v-btn variant="flat" color="primary" elevation="4" height="48" min-width="120">C</v-btn>
            <v-btn download href="/export.csv">D</v-btn>
            <v-btn icon size="small" variant="text" aria-label="Suivant"><v-icon icon="$next" /></v-btn>
            <v-btn append-icon="$subgroup" prepend-icon="$prev" slim stacked>E</v-btn>
            <v-btn :active="true" class="actif" border>F</v-btn>
            <v-btn loading variant="outlined"><template #loader><span>…</span></template>G</v-btn>
            <v-btn variant="plain" :ripple="false" density="compact" @click="() => {}">H</v-btn>
         </div>`
    ],
    [
        'cartes (variantes)',
        `<div>
            <v-card elevation="2" rounded="xl" title="Titre" subtitle="Sous-titre" text="Texte" />
            <v-card variant="outlined" href="https://example.org" class="lien">Lien</v-card>
            <v-card loading>Chargement</v-card>
            <v-card prepend-icon="$next" append-avatar="/a.png" title="T"><template #actions><v-btn>Ok</v-btn></template></v-card>
            <v-card disabled flat hover color="primary" @click="() => {}">X</v-card>
         </div>`
    ],
    [
        'feuilles et séparateurs (variantes)',
        `<div>
            <v-sheet elevation="0" rounded="xl" min-width="120" role="listbox" color="primary">A</v-sheet>
            <v-sheet rounded="0" border height="40" max-width="300">B</v-sheet>
            <v-divider class="my-10 flex-grow-0" />
            <v-divider vertical thickness="2" color="primary" opacity="0.5" />
            <v-divider inset length="40" />
         </div>`
    ],
    [
        'listes (variantes)',
        `<div>
            <v-list nav bg-color="transparent" lines="three" slim>
                <v-list-item prepend-icon="$next" append-icon="$prev" title="A" />
                <v-list-item prepend-avatar="/a.png" title="B" :active="true" active-class="actif" color="primary" rounded="md" />
                <v-list-item href="https://example.org" title="Lien" subtitle="Sous" />
                <v-list-item title="Clic" @click="() => {}"><template #append><span>›</span></template></v-list-item>
            </v-list>
            <v-list v-model:selected="choisis" selectable density="comfortable">
                <v-list-item value="x" title="X" />
                <v-list-item value="y" title="Y" disabled />
            </v-list>
            <v-list-item title="Seul" subtitle="Hors liste" lines="two" />
         </div>`,
        { choisis: ['x'] }
    ],
    [
        'grille (variantes)',
        `<v-container fluid class="pa-0">
            <v-row no-gutters dense justify="space-between" align="start">
                <v-col cols="auto" offset="1" order="2" sm="3" xl="2" align-self="end">A</v-col>
                <v-col>B</v-col>
            </v-row>
         </v-container>`
    ],
    [
        'images et avatars (variantes)',
        `<div>
            <v-img src="/a.png" contain max-height="100" max-width="200" aspect-ratio="1.5" />
            <v-img src="/b.png" cover height="120" gradient="to top, rgba(0,0,0,.5), transparent"><div>Sur</div></v-img>
            <v-avatar size="46" color="lightprimary" image="/a.png" />
            <v-avatar size="64" rounded="lg" variant="tonal" icon="$next" />
            <v-avatar size="x-small" start><v-img src="/c.png" /></v-avatar>
         </div>`
    ],
    [
        'pastilles et icônes (variantes)',
        `<div>
            <v-badge dot color="error" location="top start" offset-x="4"><span>A</span></v-badge>
            <v-badge content="120" max="99" inline bordered floating color="primary" />
            <v-badge :model-value="false" content="1"><span>B</span></v-badge>
            <v-badge icon="$next" label="Notif"><span>C</span></v-badge>
            <v-icon size="20" color="error" end disabled>$next</v-icon>
            <v-icon icon="mdi-close" size="small" start />
         </div>`
    ],
    [
        'progression (variantes)',
        `<div>
            <v-progress-linear model-value="30" buffer-value="60" stream striped bg-color="grey" bg-opacity="0.3" reverse height="10" />
            <v-progress-linear :model-value="50" chunk-count="5" chunk-gap="4" />
            <v-progress-linear :model-value="70"><template #default="{ value }">{{ value }}%</template></v-progress-linear>
            <v-progress-circular :model-value="75" size="64" width="6" rotate="90" bg-color="grey">75</v-progress-circular>
            <v-progress-circular indeterminate="disable-shrink" size="small" />
         </div>`
    ],
    [
        'puces (variantes)',
        `<div>
            <v-chip closable prepend-icon="$next" append-avatar="/a.png" variant="outlined">A</v-chip>
            <v-chip href="https://example.org" link size="x-small" density="compact">B</v-chip>
            <v-chip filter :model-value="true" pill color="success" text="C" />
            <v-chip prepend-avatar="/b.png" label disabled>D</v-chip>
         </div>`
    ],
    [
        'alertes',
        `<div>
            <v-alert type="success" variant="tonal" density="default" closable title="Titre" text="Texte" />
            <v-alert type="error" variant="outlined" border="start" prominent icon="$next">Erreur</v-alert>
            <v-alert color="primary" :icon="false" density="compact">
                <v-alert-title>Titre</v-alert-title>Contenu<template #append><span>›</span></template>
            </v-alert>
         </div>`
    ],
    [
        "fils d'Ariane",
        `<div>
            <v-breadcrumbs :items="chemin" class="pa-0" divider="/" />
            <v-breadcrumbs :items="chemin" density="compact" color="primary" active-color="secondary" icon="$next">
                <template #divider><span>.</span></template>
                <template #title="{ item }"><h6>{{ item.title }}</h6></template>
            </v-breadcrumbs>
            <v-breadcrumbs :items="['A', 'B']" />
         </div>`,
        {
            chemin: [
                { title: 'Accueil', href: '/' },
                { title: 'Page', disabled: true }
            ]
        }
    ],
    [
        "barres d'outils (variantes)",
        `<div>
            <v-toolbar class="d-flex align-center" color="primary" density="compact" title="Titre" flat>
                <template #prepend><v-btn icon="$prev" aria-label="Retour" /></template>
                <v-btn>Action</v-btn>
                <template #append><v-btn icon="$next" aria-label="Suite" /></template>
            </v-toolbar>
            <v-toolbar extended extension-height="40" rounded floating border collapse>
                <template #extension><span>Ext</span></template>
            </v-toolbar>
            <v-toolbar height="80" absolute image="/fond.png">Image</v-toolbar>
         </div>`
    ],
    // --- Phase 4 : champs de saisie maison ---
    [
        'champs texte (variantes)',
        `<div>
            <v-text-field v-model="texte" label="Libellé" variant="filled" prefix="+" suffix="CHF" clearable persistent-clear />
            <v-text-field label="Vide" variant="underlined" persistent-placeholder placeholder="Exemple" />
            <v-text-field v-model="texte" label="Solo" variant="solo" flat loading bg-color="grey" rounded="lg" />
            <v-text-field label="Simple" variant="plain" single-line reverse density="compact" base-color="error" />
            <v-text-field prepend-icon="$next" append-icon="$prev" prepend-inner-icon="$next" append-inner-icon="$prev"
                icon-color="primary" label="Icônes" @click:append="() => {}" @click:prepend-inner="() => {}" />
            <v-text-field type="date" label="Jour" name="jour" autocomplete="bday" />
            <v-text-field type="number" min="0" step="0.05" hide-spin-buttons model-value="3" autofocus />
            <v-text-field messages="Message" label="A" active /><v-text-field :messages="['Un', 'Deux']" theme="dark" />
            <v-text-field hint="Aide" persistent-hint counter="10" persistent-counter model-value="onze lettres" />
            <v-text-field error label="Erreur" color="secondary" hide-details="auto" width="200" max-width="300" />
            <v-text-field :error-messages="['Un', 'Deux', 'Trois']" max-errors="2" hide-details="auto" />
            <v-text-field v-model="nombre" center-affix data-test="nombre" style="color: red" tabindex="3" role="combobox" />
            <v-text-field label="Slots" counter loading="primary" clearable model-value="x">
                <template #label="{ label }"><b>{{ label }}</b></template>
                <template #prepend><i>av</i></template>
                <template #append><i>ap</i></template>
                <template #append-inner="{ isFocused }"><i>{{ isFocused.value }}</i></template>
                <template #clear="{ props }"><button v-bind="props">×</button></template>
                <template #details="{ isValid }"><i>{{ isValid.value }}</i></template>
                <template #counter="{ value, max }"><i>{{ value }}/{{ max }}</i></template>
                <template #default><i>dans</i></template>
            </v-text-field>
         </div>`,
        { texte: 'Bonjour', nombre: 0 }
    ],
    [
        'zones de texte (variantes)',
        `<div>
            <v-textarea v-model="texte" label="Note" rows="1" auto-grow max-rows="4" counter="20" clearable />
            <v-textarea label="Vide" no-resize max-height="120" variant="filled" prefix="A" suffix="B" />
            <v-textarea :error-messages="['Requis']" disabled model-value="x" density="compact" hide-details="auto" />
            <v-textarea readonly persistent-placeholder placeholder="Texte" autofocus name="note" autocomplete="off" />
         </div>`,
        { texte: 'Une note' }
    ],
    [
        'cases à cocher (variantes)',
        `<div>
            <v-checkbox label="Simple" /><v-checkbox v-model="coche" label="Couleur" color="error" density="comfortable" />
            <v-checkbox label="Mixte" indeterminate indeterminate-icon="$minus" /><v-checkbox label="Off" disabled :model-value="true" />
            <v-checkbox label="Lecture" readonly :model-value="true" base-color="secondary" />
            <v-checkbox v-model="choix" value="a" label="A" /><v-checkbox v-model="choix" value="b" label="B" hint="Aide" persistent-hint />
            <v-checkbox true-value="oui" false-value="non" model-value="oui" error :error-messages="['Requis']" name="accord" />
            <v-checkbox false-icon="svg:M0,0Z" true-icon="$complete" id="cgu" class="cgu" data-test="cgu" :ripple="false" />
            <v-checkbox><template #label="{ props }"><span v-bind="props">Slot</span></template></v-checkbox>
         </div>`,
        { coche: true, choix: ['b'] }
    ],
    [
        'boutons radio',
        `<div>
            <v-radio-group v-model="choix" color="primary" inline hide-details density="compact">
                <v-radio label="Un" value="un" /><v-radio label="Deux" value="deux" /><v-radio label="Trois" value="trois" disabled />
            </v-radio-group>
            <v-radio-group label="Groupe" :error-messages="['Requis']" name="groupe" disabled>
                <v-radio label="Un" :value="1" /><v-radio :value="2"><template #label><b>Deux</b></template></v-radio>
            </v-radio-group>
            <v-radio label="Seul" value="x" model-value="x" color="error" />
         </div>`,
        { choix: 'deux' }
    ],
    [
        'interrupteurs',
        `<div>
            <v-switch v-model="actif" inset color="primary" hide-details density="default" label="Actif" class="interrupteur" />
            <v-switch label="Simple" /><v-switch loading="primary" label="Charge" flat /><v-switch disabled :model-value="true" color="error" />
            <v-switch indeterminate label="Mixte" true-icon="$complete" false-icon="$minus" :model-value="true" />
            <v-switch :error-messages="['Requis']" true-value="oui" false-value="non" model-value="oui" color="success">
                <template #track-true>O</template><template #track-false>N</template><template #thumb="{ icon }">{{ icon }}·</template>
            </v-switch>
         </div>`,
        { actif: true }
    ],
    [
        'listes de choix (variantes)',
        `<div>
            <v-select v-model="choix" :items="villes" label="Ville" clearable name="ville" hint="Aide" persistent-hint counter />
            <v-select v-model="multiple" :items="villes" multiple chips closable-chips label="Villes" variant="underlined" />
            <v-select v-model="multiple" :items="villes" multiple hide-details density="compact" append-inner-icon="$next" menu-icon="$prev" />
            <v-select v-model="objet" :items="pays" item-title="nom.court" item-value="code" return-object :item-props="(p) => ({ subtitle: p.code })" />
            <v-select :items="['A', 'B']" model-value="absent" disabled /><v-select :items="[]" placeholder="Rien" menu-icon="" />
            <v-select v-model="multiple" :items="villes" multiple :error-messages="['Requis']">
                <template #selection="{ item, index }"><i v-if="index < 1">{{ item.title }}</i></template>
                <template #append-inner><b>ap</b></template><template #prepend-inner><b>av</b></template>
            </v-select>
            <v-select v-model="multiple" :items="villes" multiple closable-chips>
                <template #chip="{ item, props }"><v-chip v-bind="props" closable color="primary">{{ item.title }}!</v-chip></template>
            </v-select>
         </div>`,
        {
            choix: 'b',
            multiple: ['a', 'c', 'absent'],
            objet: { code: 'CH', nom: { court: 'Suisse' } },
            pays: [
                { code: 'CH', nom: { court: 'Suisse' } },
                { code: 'FR', nom: { court: 'France' } }
            ],
            villes: [
                { title: 'Aigle', value: 'a' },
                { title: 'Bulle', value: 'b' },
                { title: 'Coppet', value: 'c', props: { disabled: true } }
            ]
        }
    ],
    [
        'autocomplétions (variantes)',
        `<div>
            <v-autocomplete v-model="choix" :items="pays" item-title="name" item-value="id" label="Pays" clearable auto-select-first />
            <v-autocomplete v-model="multiple" :items="pays" item-title="name" item-value="id" multiple chips closable-chips loading />
            <v-autocomplete v-model="multiple" :items="pays" item-title="name" item-value="id" multiple readonly counter density="compact" />
            <v-autocomplete :items="[]" placeholder="Chercher" disabled no-data-text="Rien" append-inner-icon="$next" />
         </div>`,
        {
            choix: 2,
            multiple: [1, 2],
            pays: [
                { id: 1, name: 'Suisse' },
                { id: 2, name: 'France' }
            ]
        }
    ],
    [
        'listes virtualisées',
        `<div>
            <v-virtual-scroll :items="nombres" height="200" item-height="40" class="defile" max-width="300">
                <template #default="{ item, index }"><p>{{ index }} : {{ item }}</p></template>
            </v-virtual-scroll>
            <v-virtual-scroll :items="objets" item-key="id" height="100"><template #default="{ item }">{{ item.id }}</template></v-virtual-scroll>
         </div>`,
        { nombres: Array.from({ length: 100 }, (_, i) => i * 2), objets: [{ id: 'x' }, { id: 'y' }] }
    ],
    [
        'formulaire désactivé ou en lecture seule',
        `<div>
            <v-form disabled validate-on="submit"><v-text-field label="A" /><v-textarea label="B" /><v-checkbox label="C" /><v-switch label="D" /></v-form>
            <v-form readonly validate-on="blur"><v-text-field label="A" model-value="x" /><v-checkbox label="C" /><v-switch label="D" /></v-form>
            <v-form v-slot="{ isValid }" fast-fail><i>{{ String(isValid.value) }}</i><v-text-field :rules="['Toujours']" validate-on="eager" /></v-form>
         </div>`
    ]
];

/**
 * Parcours joués sur les deux rendus : le HTML et les données de la page doivent rester identiques après chaque étape
 * (focus, saisie, effacement, validation, clic sur le libellé, clavier).
 */
type Step = (
    find: <E extends HTMLElement = HTMLInputElement>(selector: string) => E,
    instance: { $refs: Record<string, unknown> }
) => unknown;

function type(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
}
const press = (el: HTMLElement, key: string) => el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
const mousedown = (el: HTMLElement) => el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));

/** Ouverture ou fermeture d'un menu : plusieurs images d'animation. */
const MENU_DELAY = 90;
const VILLES = [
    { title: 'Aigle', value: 'a' },
    { title: 'Bulle', value: 'b' },
    { title: 'Coppet', value: 'c' },
    { title: 'Cully', value: 'd', props: { disabled: true } },
    { title: 'Prilly', value: 'p' }
];

const JOURNEYS: Array<[string, string, Record<string, unknown>, Step[], number?]> = [
    [
        'champ texte : focus, saisie, effacement, règle',
        `<div>
            <v-text-field id="a" v-model="texte" label="Nom" clearable counter="5" hint="Aide" :rules="[(v) => !!v || 'Requis']"
                @focus="noter('focus')" @blur="noter('blur')" @keydown.enter="noter('entrée')" @click:clear="noter('effacé')"
                @update:focused="(v) => noter('focused ' + v)" @click:control="noter('clic')" @mousedown:control="noter('souris')" />
            <button id="ailleurs">Ailleurs</button>
         </div>`,
        { texte: '', journal: [] },
        [
            (find) => mousedown(find('.v-field')),
            (find) => find('.v-field').click(),
            (find) => type(find('#a'), 'Bonjour'),
            (find) => press(find('#a'), 'Enter'),
            (find) => find<HTMLElement>('.v-field__clearable .v-icon').click(),
            (find) => type(find('#a'), 'x'),
            (find) => type(find('#a'), ''),
            (find) => find<HTMLButtonElement>('#ailleurs').focus(),
            (find) => press(find('.v-field__clearable .v-icon'), 'Enter')
        ]
    ],
    [
        'champ texte : v-model.trim et valeur non contrôlée',
        `<div>
            <v-text-field id="a" v-model.trim="texte" /><v-text-field id="b" model-value="fixe" @update:model-value="(v) => noter(v)" />
            <v-text-field id="c" /><v-text-field id="d" :model-value="texte" readonly />
         </div>`,
        { texte: '', journal: [] },
        [
            (find) => type(find('#a'), '  un mot '),
            (find) => type(find('#b'), 'autre'),
            (find) => type(find('#c'), 'libre'),
            (find) => find('#d').focus()
        ]
    ],
    [
        'zone de texte : saisie, effacement, compteur',
        `<div><v-textarea id="a" v-model="texte" auto-grow clearable counter label="Note" @click:clear="noter('effacé')" /></div>`,
        { texte: 'Une\nnote', journal: [] },
        [
            (find) => find('.v-field').click(),
            (find) => type(find('#a'), 'Une note plus longue'),
            (find) => find<HTMLElement>('.v-field__clearable .v-icon').click(),
            (find) => find('#a').blur()
        ]
    ],
    [
        'case à cocher : clic, libellé, mixte, tableau, lecture seule',
        `<div>
            <v-checkbox id="a" v-model="coche" label="A" :rules="[(v) => !!v || 'Requis']" @update:model-value="(v) => noter(v)" />
            <v-checkbox id="b" v-model="mixte" indeterminate label="B" @update:indeterminate="(v) => noter('mixte ' + v)" />
            <v-checkbox id="c" v-model="choix" value="c" label="C" /><v-checkbox id="d" v-model="choix" value="d" label="D" />
            <v-checkbox id="e" readonly :model-value="false" label="E" />
         </div>`,
        { coche: false, mixte: false, choix: ['d'], journal: [] },
        [
            (find) => find('#a').click(),
            (find) => find<HTMLElement>('label[for="a"]').click(),
            (find) => find('#b').click(),
            (find) => find('#c').click(),
            (find) => find('#d').click(),
            (find) => find('#e').click(),
            (find) => find('#a').focus(),
            (find) => find('#a').blur()
        ]
    ],
    [
        'boutons radio et interrupteur',
        `<div>
            <v-radio-group v-model="choix" @update:model-value="(v) => noter(v)">
                <v-radio id="un" label="Un" value="un" /><v-radio id="deux" label="Deux" value="deux" />
            </v-radio-group>
            <v-switch id="s" v-model="actif" label="S" @update:model-value="(v) => noter(v)" />
         </div>`,
        { choix: null, actif: false, journal: [] },
        [
            (find) => find('#deux').click(),
            (find) => find('#un').click(),
            (find) => find('#s').click(),
            (find) => find<HTMLElement>('.v-switch__track').click(),
            (find) => find('#s').focus()
        ]
    ],
    [
        'liste de choix : ouverture, choix, première lettre, effacement',
        `<div>
            <v-select id="a" v-model="choix" :items="villes" label="Ville" clearable :rules="[(v) => !!v || 'Requis']"
                @update:menu="(v) => noter('menu ' + v)" @update:model-value="(v) => noter(v)">
                <template #prepend-item><p>Avant</p></template>
            </v-select>
         </div>`,
        { choix: null, villes: VILLES, journal: [] },
        [
            (find) => mousedown(find('.v-field')),
            (find) => find<HTMLElement>('.v-overlay .v-list-item:nth-of-type(3)').click(),
            (find) => press(find('#a'), 'ArrowDown'),
            (find) => press(find('#a'), 'c'),
            (find) => press(find('.v-overlay .v-list-item'), 'b'),
            (find) => press(find('.v-overlay .v-list'), 'Tab'),
            (find) => press(find('#a'), 'Escape'),
            (find) => press(find('#a'), 'Backspace')
        ],
        MENU_DELAY
    ],
    [
        'liste de choix multiple : puces, cases, recherche, éléments masqués',
        `<div>
            <v-select id="a" v-model="choix" v-model:search="recherche" :items="villes" multiple chips closable-chips
                @update:model-value="(v) => noter([...v])">
                <template #menu-header><input id="chercher" v-model="recherche"></template>
                <template #menu-footer><button id="pied">Pied</button></template>
            </v-select>
            <v-select id="b" v-model="choix" :items="villes" multiple hide-selected hide-no-data />
         </div>`,
        { choix: ['a'], recherche: '', villes: VILLES, journal: [] },
        [
            (find) => mousedown(find('.v-field')),
            (find) => find<HTMLElement>('.v-overlay .v-list-item[aria-posinset="2"]').click(),
            (find) => find<HTMLElement>('.v-overlay .v-list-item[aria-posinset="1"]').click(),
            (find) => type(find('#chercher'), 'pe'),
            (find) => press(find('#chercher'), 'Tab'),
            (find) => type(find('#chercher'), 'zzz'),
            (find) => find<HTMLElement>('.v-chip__close').click(),
            (find) => press(find('#a'), 'Escape'),
            (find) => mousedown(find('.v-select:nth-of-type(2) .v-field'))
        ],
        MENU_DELAY
    ],
    [
        'autocomplétion : filtre, premier résultat, effacement',
        `<div>
            <v-autocomplete id="a" v-model="choix" :items="villes" label="Ville" clearable auto-select-first
                @update:search="(v) => noter('recherche ' + v)" @update:model-value="(v) => noter(v)" />
            <button id="ailleurs">Ailleurs</button>
         </div>`,
        { choix: 'b', villes: VILLES, journal: [] },
        [
            (find) => mousedown(find('.v-field')),
            (find) => type(find('#a'), 'le'),
            (find) => press(find('#a'), 'Enter'),
            (find) => type(find('#a'), 'introuvable'),
            (find) => type(find('#a'), 'c'),
            (find) => find<HTMLElement>('.v-overlay .v-list-item').click(),
            (find) => mousedown(find('.v-autocomplete__menu-icon')),
            (find) => find<HTMLElement>('.v-field__clearable .v-icon').click(),
            (find) => find<HTMLButtonElement>('#ailleurs').focus()
        ],
        MENU_DELAY
    ],
    [
        'autocomplétion multiple : puces au clavier, séparateurs, slots',
        `<div>
            <v-autocomplete id="a" v-model="choix" :items="groupes" multiple chips closable-chips clear-on-select color="primary"
                @update:model-value="(v) => noter([...v])">
                <template #item="{ item, props, index }"><v-list-item v-bind="props" :subtitle="'n° ' + index" /></template>
            </v-autocomplete>
            <v-autocomplete id="b" v-model="choix" :items="groupes" multiple />
         </div>`,
        {
            choix: ['a', 'p'],
            groupes: [
                { type: 'subheader', title: 'Vaud' },
                ...VILLES,
                { type: 'divider' },
                { type: 'subheader', title: 'Valais', color: 'primary' },
                { title: 'Sion', value: 's', props: { prependIcon: '$next', prependAvatar: '/s.png' } }
            ],
            journal: []
        },
        [
            (find) => mousedown(find('.v-field')),
            (find) => type(find('#a'), 'sio'),
            (find) => find<HTMLElement>('.v-overlay .v-list-item').click(),
            (find) => press(find('#a'), 'ArrowLeft'),
            (find) => press(find('#a'), 'ArrowLeft'),
            (find) => press(find('#a'), 'Backspace'),
            (find) => press(find('#a'), 'ArrowRight'),
            (find) => press(find('#a'), 'Escape'),
            (find) => mousedown(find('.v-autocomplete:nth-of-type(2) .v-field'))
        ],
        MENU_DELAY
    ],
    [
        'formulaire : validation, remise à zéro, soumission',
        `<v-form ref="formulaire" v-model="valide" @submit.prevent="async (e) => noter((await e).valid)">
            <v-text-field id="a" v-model="texte" validate-on="blur" :rules="[(v) => !!v || 'Requis', (v) => v?.length > 2 || 'Trop court']" />
            <v-textarea id="b" v-model="note" validate-on="lazy input" :rules="[async (v) => v === 'ok' || 'Pas ok']" />
            <v-checkbox id="c" v-model="coche" :rules="[(v) => v || 'À cocher']" validate-on="submit" />
            <button id="envoyer" type="submit">Envoyer</button><button id="vider" type="reset">Vider</button>
         </v-form>`,
        { texte: '', note: '', coche: false, valide: null, journal: [] },
        [
            (find) => find('#envoyer').click(),
            (find) => find('#a').focus(),
            (find) => type(find('#a'), 'ab'),
            (find) => find('#a').blur(),
            (find) => type(find('#a'), 'abc'),
            (find) => type(find('#b'), 'ok'),
            (find) => find('#c').click(),
            (find) => find('#envoyer').click(),
            (_find, page) => (page.$refs.formulaire as { resetValidation: () => void }).resetValidation(),
            (find) => find('#vider').click()
        ]
    ]
];

async function play(
    template: string,
    data: Record<string, unknown>,
    steps: Step[],
    delay: number,
    withWrappers: boolean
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
        global: { plugins: [vuetify], stubs: delay < MENU_DELAY ? {} : { transition: false, 'transition-group': false } }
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
        states.push(JSON.stringify([wrapper.vm.$data, active, values]) + document.body.innerHTML);
    };
    await record();
    for (const step of steps) {
        await step((selector) => {
            const el = document.querySelector(selector);
            if (!el) throw new Error('introuvable : ' + selector);
            return el as never;
        }, wrapper.vm as never);
        await record();
    }
    wrapper.unmount();
    visible.mockRestore();
    return states;
}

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

    it.each(JOURNEYS)('parcours identique — %s', async (_name, template, data, steps, delay = 25) => {
        const raw = await play(template, data, steps, delay, false);
        const wrapped = await play(template, data, steps, delay, true);
        expect(raw).toHaveLength(steps.length + 1);
        // Chaque étape a un effet visible : un parcours qui ne ferait rien ne prouverait rien.
        expect(new Set(raw).size).toBeGreaterThan(2);
        wrapped.forEach((state, index) => expect(state, `étape ${index}`).toBe(raw[index]));
    });
});
