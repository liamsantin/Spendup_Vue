/**
 * Composants maison : HTML de chacun, avec les props, attributs nus, événements, slots et classes que l'application
 * utilise, et comportement des champs (saisie, clavier, focus, validation). Les rendus figés sont ceux de Vuetify 3.12.8,
 * dont ces composants sont repris : un écart est un changement voulu, ou une régression.
 */
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent } from 'vue';
import AppForm from '@/components/shared/form/AppForm.vue';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';
import {
    components,
    expectHtml,
    expectJourney,
    JOURNEY_TIMEOUT,
    MENU_DELAY,
    mousedown,
    press,
    type,
    VILLES,
    type Case,
    type Journey
} from './componentsHarness';

afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
});

/** Cas tirés de l'inventaire des usages (attributs les plus fréquents, attributs nus, slots). */
const CASES: Case[] = [
    [
        'AppTextField',
        `<AppTextField id="montant" v-model="texte" variant="outlined" hide-details color="primary" type="text" inputmode="decimal"
            maxlength="12" placeholder="0.00" autocomplete="off" suffix="CHF" step="0.01" aria-label="Montant" class="extra"
            :error="true" :error-messages="['Requis']" persistent-hint hint="Aide" clearable readonly>
            <template #prepend-inner><span>CHF</span></template>
         </AppTextField>`,
        { texte: '12.50' }
    ],
    [
        'AppTextField (désactivé, densité)',
        `<AppTextField model-value="x" density="compact" disabled label="Libellé" counter maxlength="20" required />`
    ],
    [
        'AppTextarea',
        `<AppTextarea id="note" v-model="texte" variant="outlined" rows="3" auto-grow hide-details maxlength="200" counter
            aria-label="Note" :counter-value="(v) => v.length" persistent-hint hint="Aide" />`,
        { texte: 'Bonjour' }
    ],
    [
        'AppSelectField',
        `<AppSelectField id="choix" v-model="valeurs" :items="['a', 'b', 'c']" multiple chips closable-chips clearable hide-details
            variant="outlined" color="primary" placeholder="Choisir" />`,
        { valeurs: ['a', 'b'] }
    ],
    [
        'AppAutocomplete',
        `<AppAutocomplete id="tiers" v-model="valeur" :items="[{ t: 'Un', v: 1 }, { t: 'Deux', v: 2 }]" item-title="t"
            item-value="v" clearable auto-select-first no-data-text="Rien" :loading="false" hide-details variant="outlined" />`,
        { valeur: 2 }
    ],
    [
        'AppCheckboxField',
        `<AppCheckboxField v-model="coche" color="primary" density="compact" hide-details>
            <template #label><span>J'accepte</span></template>
         </AppCheckboxField>`,
        { coche: true }
    ],
    [
        'AppForm',
        `<AppForm v-model="valide" class="formulaire" @submit.prevent>
            <AppTextField model-value="a" :rules="[(v) => !!v || 'Requis']" />
         </AppForm>`,
        { valide: null }
    ],
    [
        'AppButton',
        `<div>
            <AppButton color="primary" size="small" flat variant="tonal" block rounded class="btn" aria-label="Valider">Valider</AppButton>
            <AppButton icon="$prev" density="comfortable" variant="text" aria-label="Précédent" />
            <AppButton href="https://example.org" target="_blank" rel="noopener" append-icon="$next" text="Lien" />
            <AppButton type="submit" :loading="true" :disabled="true">Envoyer</AppButton>
         </div>`
    ],
    [
        'AppMenu (fermé et ouvert)',
        `<div>
            <AppMenu location="bottom end" offset="8" :close-on-content-click="false">
                <template #activator="{ props }"><button v-bind="props">Ouvrir</button></template>
                <div>Contenu</div>
            </AppMenu>
            <AppMenu :model-value="true" location="bottom" scrim opacity="0" content-class="menu" min-width="200">
                <template #activator="{ props }"><button v-bind="props">Ouvert</button></template>
                <div>Contenu ouvert</div>
            </AppMenu>
         </div>`
    ],
    [
        'AppTooltip',
        `<div>
            <span>Cible<AppTooltip activator="parent" location="bottom" interactive open-delay="200">Aide</AppTooltip></span>
            <AppTooltip :model-value="true" interactive content-class="bulle">
                <template #activator="{ props }"><span v-bind="props">Info</span></template>
                Texte
            </AppTooltip>
         </div>`
    ],
    [
        "surcouche dans le slot d'un autre composant",
        `<AppCard class="carte">
            <AppMenu :model-value="true" class="menu-page">
                <template #activator="{ props }"><button v-bind="props">Ouvert</button></template>
                <AppList><AppListItem title="Choix" /></AppList>
            </AppMenu>
         </AppCard>`
    ],
    ['app-dialog', `<AppDialog :model-value="true" max-width="400" aria-label="Fenêtre"><div>Fenêtre</div></AppDialog>`],
    ['app-bottom-sheet', `<AppBottomSheet :model-value="true" aria-label="Actions"><div>Feuille</div></AppBottomSheet>`],
    [
        'AppOverlay',
        `<div style="position: relative">
            <AppOverlay :model-value="true" contained persistent :close-on-back="false" no-click-animation class="voile" scrim="black" opacity="0.4" />
         </div>`
    ],
    [
        'surfaces',
        `<div>
            <AppSheet elevation="2" rounded width="200" class="feuille" role="region" aria-label="Zone">Feuille</AppSheet>
            <AppCard elevation="0" class="carte"><AppCardText>Texte</AppCardText></AppCard>
            <AppCard rounded="lg">Carte</AppCard>
            <AppDivider class="my-2" />
            <AppLabel class="libelle">Libellé</AppLabel>
         </div>`
    ],
    [
        'listes',
        `<AppList density="compact" min-width="200" class="liste">
            <AppListItem title="Un" subtitle="Premier" link lines="two"><template #prepend><span>•</span></template></AppListItem>
            <AppListItem disabled rounded color="primary" data-test="deux"><AppListItemTitle class="titre">Deux</AppListItemTitle></AppListItem>
         </AppList>`
    ],
    [
        'grille',
        `<AppContainer class="conteneur" id="grille">
            <AppRow justify="center" align="center" class="ligne">
                <AppCol cols="12" md="6" lg="4">A</AppCol>
                <AppSpacer />
                <AppCol cols="12" md="6">B</AppCol>
            </AppRow>
         </AppContainer>`
    ],
    [
        'image, avatar, badge, icône, puce',
        `<div>
            <AppImage src="/logo.svg" alt="Logo" cover width="40" height="40" eager max-width="80" class="image" />
            <AppAvatar size="32" color="primary" start class="avatar">AB</AppAvatar>
            <AppBadge class="pastille" content="3" :model-value="true"><span>Cloche</span></AppBadge>
            <AppIcon class="icone" icon="$next" />
            <AppChip class="puce" color="primary" rounded="lg" variant="tonal" size="small" label>Puce</AppChip>
         </div>`
    ],
    [
        'progression',
        `<div>
            <AppProgressLinear color="primary" height="6" :model-value="40" rounded aria-label="Avancement" />
            <AppProgressLinear indeterminate class="barre" />
            <AppProgressCircular indeterminate size="24" width="3" color="primary" />
         </div>`
    ],
    [
        'AppVirtualScroll',
        `<AppVirtualScroll :items="['a', 'b', 'c']" height="120" item-height="40" class="defilement">
            <template #default="{ item, index }"><div>{{ index }} {{ item }}</div></template>
         </AppVirtualScroll>`
    ],
    [
        'KitTabs',
        `<KitTabs v-model="onglet" color="primary" grow><KitTab value="un">Un</KitTab><KitTab value="deux" disabled>Deux</KitTab></KitTabs>`,
        { onglet: 'un' }
    ],
    [
        'AppWindow',
        `<AppWindow v-model="onglet">
            <AppWindowItem value="un">Un</AppWindowItem>
            <AppWindowItem value="deux">Deux</AppWindowItem>
         </AppWindow>`,
        { onglet: 'deux' }
    ],
    [
        'AppExpansionPanels',
        `<AppExpansionPanels v-model="ouverts" multiple elevation="0" class="panneaux">
            <AppExpansionPanel v-for="n in 2" :key="n" :value="n" elevation="0" class="panneau" :disabled="n === 2">
                <AppExpansionPanelTitle class="titre" collapse-icon="$collapse" expand-icon="$expand">Titre {{ n }}</AppExpansionPanelTitle>
                <AppExpansionPanelText class="texte">Texte {{ n }}</AppExpansionPanelText>
            </AppExpansionPanel>
         </AppExpansionPanels>`,
        { ouverts: [1] }
    ],
    [
        'coquille',
        `<AppRoot class="racine" theme="light">
            <AppLayout>
                <AppTopBar class="barre" height="64" color="surface" flat fixed elevation="0">Barre</AppTopBar>
                <AppNavigationDrawer v-model="tiroir" class="tiroir" location="right" temporary width="280">Tiroir</AppNavigationDrawer>
                <AppToolbar class="outils">Outils</AppToolbar>
            </AppLayout>
         </AppRoot>`,
        { tiroir: true }
    ],
    [
        'fournisseurs',
        `<AppLocaleProvider locale="de-CH">
            <AppDefaultsProvider :defaults="{ AppButton: { density: 'comfortable', variant: 'text' } }">
                <AppButton icon="$prev" aria-label="Zurück" />
            </AppDefaultsProvider>
         </AppLocaleProvider>`
    ],
    [
        'AppCalendar',
        `<AppCalendar v-model="jour" color="primary" :show-adjacent-months="false" :first-day-of-week="1" max="2026-12-31">
            <template #controls="{ monthText, yearText }"><div class="controles">{{ monthText }} {{ yearText }}</div></template>
         </AppCalendar>`,
        { jour: new Date(2026, 11, 21) }
    ],
    // --- Composants simples (variantes relevées à l'inventaire) ---
    [
        'boutons (variantes)',
        `<div>
            <AppButton variant="text" size="large" color="white">A</AppButton>
            <AppButton variant="outlined" size="x-large" color="textPrimary" rounded="xl">B</AppButton>
            <AppButton variant="flat" color="primary" elevation="4" height="48" min-width="120">C</AppButton>
            <AppButton download href="/export.csv">D</AppButton>
            <AppButton icon size="small" variant="text" aria-label="Suivant"><AppIcon icon="$next" /></AppButton>
            <AppButton append-icon="$subgroup" prepend-icon="$prev" slim stacked>E</AppButton>
            <AppButton :active="true" class="actif" border>F</AppButton>
            <AppButton loading variant="outlined"><template #loader><span>…</span></template>G</AppButton>
            <AppButton variant="plain" :ripple="false" density="compact" @click="() => {}">H</AppButton>
         </div>`
    ],
    [
        'cartes (variantes)',
        `<div>
            <AppCard elevation="2" rounded="xl" title="Titre" subtitle="Sous-titre" text="Texte" />
            <AppCard variant="outlined" href="https://example.org" class="lien">Lien</AppCard>
            <AppCard loading>Chargement</AppCard>
            <AppCard prepend-icon="$next" append-avatar="/a.png" title="T"><template #actions><AppButton>Ok</AppButton></template></AppCard>
            <AppCard disabled flat hover color="primary" @click="() => {}">X</AppCard>
         </div>`
    ],
    [
        'feuilles et séparateurs (variantes)',
        `<div>
            <AppSheet elevation="0" rounded="xl" min-width="120" role="listbox" color="primary">A</AppSheet>
            <AppSheet rounded="0" border height="40" max-width="300">B</AppSheet>
            <AppDivider class="my-10 flex-grow-0" />
            <AppDivider vertical thickness="2" color="primary" opacity="0.5" />
            <AppDivider inset length="40" />
         </div>`
    ],
    [
        'listes (variantes)',
        `<div>
            <AppList nav bg-color="transparent" lines="three" slim>
                <AppListItem prepend-icon="$next" append-icon="$prev" title="A" />
                <AppListItem prepend-avatar="/a.png" title="B" :active="true" active-class="actif" color="primary" rounded="md" />
                <AppListItem href="https://example.org" title="Lien" subtitle="Sous" />
                <AppListItem title="Clic" @click="() => {}"><template #append><span>›</span></template></AppListItem>
            </AppList>
            <AppList v-model:selected="choisis" selectable density="comfortable">
                <AppListItem value="x" title="X" />
                <AppListItem value="y" title="Y" disabled />
            </AppList>
            <AppListItem title="Seul" subtitle="Hors liste" lines="two" />
         </div>`,
        { choisis: ['x'] }
    ],
    [
        'grille (variantes)',
        `<AppContainer fluid class="pa-0">
            <AppRow no-gutters dense justify="space-between" align="start">
                <AppCol cols="auto" offset="1" order="2" sm="3" xl="2" align-self="end">A</AppCol>
                <AppCol>B</AppCol>
            </AppRow>
         </AppContainer>`
    ],
    [
        'images et avatars (variantes)',
        `<div>
            <AppImage src="/a.png" contain max-height="100" max-width="200" aspect-ratio="1.5" />
            <AppImage src="/b.png" cover height="120" gradient="to top, rgba(0,0,0,.5), transparent"><div>Sur</div></AppImage>
            <AppAvatar size="46" color="lightprimary" image="/a.png" />
            <AppAvatar size="64" rounded="lg" variant="tonal" icon="$next" />
            <AppAvatar size="x-small" start><AppImage src="/c.png" /></AppAvatar>
         </div>`
    ],
    [
        'pastilles et icônes (variantes)',
        `<div>
            <AppBadge dot color="error" location="top start" offset-x="4"><span>A</span></AppBadge>
            <AppBadge content="120" max="99" inline bordered floating color="primary" />
            <AppBadge :model-value="false" content="1"><span>B</span></AppBadge>
            <AppBadge icon="$next" label="Notif"><span>C</span></AppBadge>
            <AppIcon size="20" color="error" end disabled>$next</AppIcon>
            <AppIcon icon="mdi-close" size="small" start />
         </div>`
    ],
    [
        'progression (variantes)',
        `<div>
            <AppProgressLinear model-value="30" buffer-value="60" stream striped bg-color="grey" bg-opacity="0.3" reverse height="10" />
            <AppProgressLinear :model-value="50" chunk-count="5" chunk-gap="4" />
            <AppProgressLinear :model-value="70"><template #default="{ value }">{{ value }}%</template></AppProgressLinear>
            <AppProgressCircular :model-value="75" size="64" width="6" rotate="90" bg-color="grey">75</AppProgressCircular>
            <AppProgressCircular indeterminate="disable-shrink" size="small" />
         </div>`
    ],
    [
        'puces (variantes)',
        `<div>
            <AppChip closable prepend-icon="$next" append-avatar="/a.png" variant="outlined">A</AppChip>
            <AppChip href="https://example.org" link size="x-small" density="compact">B</AppChip>
            <AppChip filter :model-value="true" pill color="success" text="C" />
            <AppChip prepend-avatar="/b.png" label disabled>D</AppChip>
         </div>`
    ],
    [
        'alertes',
        `<div>
            <KitAlert type="success" variant="tonal" density="default" closable title="Titre" text="Texte" />
            <KitAlert type="error" variant="outlined" border="start" prominent icon="$next">Erreur</KitAlert>
            <KitAlert color="primary" :icon="false" density="compact">
                <KitAlertTitle>Titre</KitAlertTitle>Contenu<template #append><span>›</span></template>
            </KitAlert>
         </div>`
    ],
    [
        "fils d'Ariane",
        `<div>
            <KitBreadcrumbs :items="chemin" class="pa-0" divider="/" />
            <KitBreadcrumbs :items="chemin" density="compact" color="primary" active-color="secondary" icon="$next">
                <template #divider><span>.</span></template>
                <template #title="{ item }"><h6>{{ item.title }}</h6></template>
            </KitBreadcrumbs>
            <KitBreadcrumbs :items="['A', 'B']" />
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
            <AppToolbar class="d-flex align-center" color="primary" density="compact" title="Titre" flat>
                <template #prepend><AppButton icon="$prev" aria-label="Retour" /></template>
                <AppButton>Action</AppButton>
                <template #append><AppButton icon="$next" aria-label="Suite" /></template>
            </AppToolbar>
            <AppToolbar extended extension-height="40" rounded floating border collapse>
                <template #extension><span>Ext</span></template>
            </AppToolbar>
            <AppToolbar height="80" absolute image="/fond.png">Image</AppToolbar>
         </div>`
    ],
    // --- Champs de saisie ---
    [
        'champs texte (variantes)',
        `<div>
            <AppTextField v-model="texte" label="Libellé" variant="filled" prefix="+" suffix="CHF" clearable persistent-clear />
            <AppTextField label="Vide" variant="underlined" persistent-placeholder placeholder="Exemple" />
            <AppTextField v-model="texte" label="Solo" variant="solo" flat loading bg-color="grey" rounded="lg" />
            <AppTextField label="Simple" variant="plain" single-line reverse density="compact" base-color="error" />
            <AppTextField prepend-icon="$next" append-icon="$prev" prepend-inner-icon="$next" append-inner-icon="$prev"
                icon-color="primary" label="Icônes" @click:append="() => {}" @click:prepend-inner="() => {}" />
            <AppTextField type="date" label="Jour" name="jour" autocomplete="bday" />
            <AppTextField type="number" min="0" step="0.05" hide-spin-buttons model-value="3" autofocus />
            <AppTextField messages="Message" label="A" active /><AppTextField :messages="['Un', 'Deux']" theme="dark" />
            <AppTextField hint="Aide" persistent-hint counter="10" persistent-counter model-value="onze lettres" />
            <AppTextField error label="Erreur" color="secondary" hide-details="auto" width="200" max-width="300" />
            <AppTextField :error-messages="['Un', 'Deux', 'Trois']" max-errors="2" hide-details="auto" />
            <AppTextField v-model="nombre" center-affix data-test="nombre" style="color: red" tabindex="3" role="combobox" />
            <AppTextField label="Slots" counter loading="primary" clearable model-value="x">
                <template #label="{ label }"><b>{{ label }}</b></template>
                <template #prepend><i>av</i></template>
                <template #append><i>ap</i></template>
                <template #append-inner="{ isFocused }"><i>{{ isFocused.value }}</i></template>
                <template #clear="{ props }"><button v-bind="props">×</button></template>
                <template #details="{ isValid }"><i>{{ isValid.value }}</i></template>
                <template #counter="{ value, max }"><i>{{ value }}/{{ max }}</i></template>
                <template #default><i>dans</i></template>
            </AppTextField>
         </div>`,
        { texte: 'Bonjour', nombre: 0 }
    ],
    [
        'zones de texte (variantes)',
        `<div>
            <AppTextarea v-model="texte" label="Note" rows="1" auto-grow max-rows="4" counter="20" clearable />
            <AppTextarea label="Vide" no-resize max-height="120" variant="filled" prefix="A" suffix="B" />
            <AppTextarea :error-messages="['Requis']" disabled model-value="x" density="compact" hide-details="auto" />
            <AppTextarea readonly persistent-placeholder placeholder="Texte" autofocus name="note" autocomplete="off" />
         </div>`,
        { texte: 'Une note' }
    ],
    [
        'cases à cocher (variantes)',
        `<div>
            <AppCheckboxField label="Simple" /><AppCheckboxField v-model="coche" label="Couleur" color="error" density="comfortable" />
            <AppCheckboxField label="Mixte" indeterminate indeterminate-icon="$minus" /><AppCheckboxField label="Off" disabled :model-value="true" />
            <AppCheckboxField label="Lecture" readonly :model-value="true" base-color="secondary" />
            <AppCheckboxField v-model="choix" value="a" label="A" /><AppCheckboxField v-model="choix" value="b" label="B" hint="Aide" persistent-hint />
            <AppCheckboxField true-value="oui" false-value="non" model-value="oui" error :error-messages="['Requis']" name="accord" />
            <AppCheckboxField false-icon="svg:M0,0Z" true-icon="$complete" id="cgu" class="cgu" data-test="cgu" :ripple="false" />
            <AppCheckboxField><template #label="{ props }"><span v-bind="props">Slot</span></template></AppCheckboxField>
         </div>`,
        { coche: true, choix: ['b'] }
    ],
    [
        'boutons radio',
        `<div>
            <KitRadioGroup v-model="choix" color="primary" inline hide-details density="compact">
                <KitRadio label="Un" value="un" /><KitRadio label="Deux" value="deux" /><KitRadio label="Trois" value="trois" disabled />
            </KitRadioGroup>
            <KitRadioGroup label="Groupe" :error-messages="['Requis']" name="groupe" disabled>
                <KitRadio label="Un" :value="1" /><KitRadio :value="2"><template #label><b>Deux</b></template></KitRadio>
            </KitRadioGroup>
            <KitRadio label="Seul" value="x" model-value="x" color="error" />
         </div>`,
        { choix: 'deux' }
    ],
    [
        'interrupteurs',
        `<div>
            <KitSwitch v-model="actif" inset color="primary" hide-details density="default" label="Actif" class="interrupteur" />
            <KitSwitch label="Simple" /><KitSwitch loading="primary" label="Charge" flat /><KitSwitch disabled :model-value="true" color="error" />
            <KitSwitch indeterminate label="Mixte" true-icon="$complete" false-icon="$minus" :model-value="true" />
            <KitSwitch :error-messages="['Requis']" true-value="oui" false-value="non" model-value="oui" color="success">
                <template #track-true>O</template><template #track-false>N</template><template #thumb="{ icon }">{{ icon }}·</template>
            </KitSwitch>
         </div>`,
        { actif: true }
    ],
    [
        'listes de choix (variantes)',
        `<div>
            <AppSelectField v-model="choix" :items="villes" label="Ville" clearable name="ville" hint="Aide" persistent-hint counter />
            <AppSelectField v-model="multiple" :items="villes" multiple chips closable-chips label="Villes" variant="underlined" />
            <AppSelectField v-model="multiple" :items="villes" multiple hide-details density="compact" append-inner-icon="$next" menu-icon="$prev" />
            <AppSelectField v-model="objet" :items="pays" item-title="nom.court" item-value="code" return-object :item-props="(p) => ({ subtitle: p.code })" />
            <AppSelectField :items="['A', 'B']" model-value="absent" disabled /><AppSelectField :items="[]" placeholder="Rien" menu-icon="" />
            <AppSelectField v-model="multiple" :items="villes" multiple :error-messages="['Requis']">
                <template #selection="{ item, index }"><i v-if="index < 1">{{ item.title }}</i></template>
                <template #append-inner><b>ap</b></template><template #prepend-inner><b>av</b></template>
            </AppSelectField>
            <AppSelectField v-model="multiple" :items="villes" multiple closable-chips>
                <template #chip="{ item, props }"><AppChip v-bind="props" closable color="primary">{{ item.title }}!</AppChip></template>
            </AppSelectField>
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
            <AppAutocomplete v-model="choix" :items="pays" item-title="name" item-value="id" label="Pays" clearable auto-select-first />
            <AppAutocomplete v-model="multiple" :items="pays" item-title="name" item-value="id" multiple chips closable-chips loading />
            <AppAutocomplete v-model="multiple" :items="pays" item-title="name" item-value="id" multiple readonly counter density="compact" />
            <AppAutocomplete :items="[]" placeholder="Chercher" disabled no-data-text="Rien" append-inner-icon="$next" />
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
            <AppVirtualScroll :items="nombres" height="200" item-height="40" class="defile" max-width="300">
                <template #default="{ item, index }"><p>{{ index }} : {{ item }}</p></template>
            </AppVirtualScroll>
            <AppVirtualScroll :items="objets" item-key="id" height="100"><template #default="{ item }">{{ item.id }}</template></AppVirtualScroll>
         </div>`,
        { nombres: Array.from({ length: 100 }, (_, i) => i * 2), objets: [{ id: 'x' }, { id: 'y' }] }
    ],
    [
        'formulaire désactivé ou en lecture seule',
        `<div>
            <AppForm disabled validate-on="submit"><AppTextField label="A" /><AppTextarea label="B" /><AppCheckboxField label="C" /><KitSwitch label="D" /></AppForm>
            <AppForm readonly validate-on="blur"><AppTextField label="A" model-value="x" /><AppCheckboxField label="C" /><KitSwitch label="D" /></AppForm>
            <AppForm v-slot="{ isValid }" fast-fail><i>{{ String(isValid.value) }}</i><AppTextField :rules="['Toujours']" validate-on="eager" /></AppForm>
         </div>`
    ]
];

const JOURNEYS: Journey[] = [
    [
        'champ texte : focus, saisie, effacement, règle',
        `<div>
            <AppTextField id="a" v-model="texte" label="Nom" clearable counter="5" hint="Aide" :rules="[(v) => !!v || 'Requis']"
                @focus="noter('focus')" @blur="noter('blur')" @keydown.enter="noter('entrée')" @click:clear="noter('effacé')"
                @update:focused="(v) => noter('focused ' + v)" @click:control="noter('clic')" @mousedown:control="noter('souris')" />
            <button id="ailleurs">Ailleurs</button>
         </div>`,
        { texte: '', journal: [] },
        [
            (find) => mousedown(find('.kit-field')),
            (find) => find('.kit-field').click(),
            (find) => type(find('#a'), 'Bonjour'),
            (find) => press(find('#a'), 'Enter'),
            (find) => find<HTMLElement>('.kit-field__clearable .app-icon').click(),
            (find) => type(find('#a'), 'x'),
            (find) => type(find('#a'), ''),
            (find) => find<HTMLButtonElement>('#ailleurs').focus(),
            (find) => press(find('.kit-field__clearable .app-icon'), 'Enter')
        ]
    ],
    [
        'champ texte : v-model.trim et valeur non contrôlée',
        `<div>
            <AppTextField id="a" v-model.trim="texte" /><AppTextField id="b" model-value="fixe" @update:model-value="(v) => noter(v)" />
            <AppTextField id="c" /><AppTextField id="d" :model-value="texte" readonly />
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
        `<div><AppTextarea id="a" v-model="texte" auto-grow clearable counter label="Note" @click:clear="noter('effacé')" /></div>`,
        { texte: 'Une\nnote', journal: [] },
        [
            (find) => find('.kit-field').click(),
            (find) => type(find('#a'), 'Une note plus longue'),
            (find) => find<HTMLElement>('.kit-field__clearable .app-icon').click(),
            (find) => find('#a').blur()
        ]
    ],
    [
        'case à cocher : clic, libellé, mixte, tableau, lecture seule',
        `<div>
            <AppCheckboxField id="a" v-model="coche" label="A" :rules="[(v) => !!v || 'Requis']" @update:model-value="(v) => noter(v)" />
            <AppCheckboxField id="b" v-model="mixte" indeterminate label="B" @update:indeterminate="(v) => noter('mixte ' + v)" />
            <AppCheckboxField id="c" v-model="choix" value="c" label="C" /><AppCheckboxField id="d" v-model="choix" value="d" label="D" />
            <AppCheckboxField id="e" readonly :model-value="false" label="E" />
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
            <KitRadioGroup v-model="choix" @update:model-value="(v) => noter(v)">
                <KitRadio id="un" label="Un" value="un" /><KitRadio id="deux" label="Deux" value="deux" />
            </KitRadioGroup>
            <KitSwitch id="s" v-model="actif" label="S" @update:model-value="(v) => noter(v)" />
         </div>`,
        { choix: null, actif: false, journal: [] },
        [
            (find) => find('#deux').click(),
            (find) => find('#un').click(),
            (find) => find('#s').click(),
            (find) => find<HTMLElement>('.kit-switch__track').click(),
            (find) => find('#s').focus()
        ]
    ],
    [
        'liste de choix : ouverture, choix, première lettre, effacement',
        `<div>
            <AppSelectField id="a" v-model="choix" :items="villes" label="Ville" clearable :rules="[(v) => !!v || 'Requis']"
                @update:menu="(v) => noter('menu ' + v)" @update:model-value="(v) => noter(v)">
                <template #prepend-item><p>Avant</p></template>
            </AppSelectField>
         </div>`,
        { choix: null, villes: VILLES, journal: [] },
        [
            (find) => mousedown(find('.kit-field')),
            (find) => find<HTMLElement>('.app-overlay .app-list-item:nth-of-type(3)').click(),
            (find) => press(find('#a'), 'ArrowDown'),
            (find) => press(find('#a'), 'c'),
            (find) => press(find('.app-overlay .app-list-item'), 'b'),
            (find) => press(find('.app-overlay .app-list'), 'Tab'),
            (find) => press(find('#a'), 'Escape'),
            (find) => press(find('#a'), 'Backspace')
        ],
        MENU_DELAY
    ],
    [
        'liste de choix multiple : puces, cases, recherche, éléments masqués',
        `<div>
            <AppSelectField id="a" v-model="choix" v-model:search="recherche" :items="villes" multiple chips closable-chips
                @update:model-value="(v) => noter([...v])">
                <template #menu-header><input id="chercher" v-model="recherche"></template>
                <template #menu-footer><button id="pied">Pied</button></template>
            </AppSelectField>
            <AppSelectField id="b" v-model="choix" :items="villes" multiple hide-selected hide-no-data />
         </div>`,
        { choix: ['a'], recherche: '', villes: VILLES, journal: [] },
        [
            (find) => mousedown(find('.kit-field')),
            (find) => find<HTMLElement>('.app-overlay .app-list-item[aria-posinset="2"]').click(),
            (find) => find<HTMLElement>('.app-overlay .app-list-item[aria-posinset="1"]').click(),
            (find) => type(find('#chercher'), 'pe'),
            (find) => press(find('#chercher'), 'Tab'),
            (find) => type(find('#chercher'), 'zzz'),
            (find) => find<HTMLElement>('.kit-chip__close').click(),
            (find) => press(find('#a'), 'Escape'),
            (find) => mousedown(find('.app-select-field:nth-of-type(2) .kit-field'))
        ],
        MENU_DELAY
    ],
    [
        'autocomplétion : filtre, premier résultat, effacement',
        `<div>
            <AppAutocomplete id="a" v-model="choix" :items="villes" label="Ville" clearable auto-select-first
                @update:search="(v) => noter('recherche ' + v)" @update:model-value="(v) => noter(v)" />
            <button id="ailleurs">Ailleurs</button>
         </div>`,
        { choix: 'b', villes: VILLES, journal: [] },
        [
            (find) => mousedown(find('.kit-field')),
            (find) => type(find('#a'), 'le'),
            (find) => press(find('#a'), 'Enter'),
            (find) => type(find('#a'), 'introuvable'),
            (find) => type(find('#a'), 'c'),
            (find) => find<HTMLElement>('.app-overlay .app-list-item').click(),
            (find) => mousedown(find('.app-autocomplete__menu-icon')),
            (find) => find<HTMLElement>('.kit-field__clearable .app-icon').click(),
            (find) => find<HTMLButtonElement>('#ailleurs').focus()
        ],
        MENU_DELAY
    ],
    [
        'autocomplétion multiple : puces au clavier, séparateurs, slots',
        `<div>
            <AppAutocomplete id="a" v-model="choix" :items="groupes" multiple chips closable-chips clear-on-select color="primary"
                @update:model-value="(v) => noter([...v])">
                <template #item="{ item, props, index }"><AppListItem v-bind="props" :subtitle="'n° ' + index" /></template>
            </AppAutocomplete>
            <AppAutocomplete id="b" v-model="choix" :items="groupes" multiple />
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
            (find) => mousedown(find('.kit-field')),
            (find) => type(find('#a'), 'sio'),
            (find) => find<HTMLElement>('.app-overlay .app-list-item').click(),
            (find) => press(find('#a'), 'ArrowLeft'),
            (find) => press(find('#a'), 'ArrowLeft'),
            (find) => press(find('#a'), 'Backspace'),
            (find) => press(find('#a'), 'ArrowRight'),
            (find) => press(find('#a'), 'Escape'),
            (find) => mousedown(find('.app-autocomplete:nth-of-type(2) .kit-field'))
        ],
        MENU_DELAY
    ],
    [
        'formulaire : validation, remise à zéro, soumission',
        `<AppForm ref="formulaire" v-model="valide" @submit.prevent="async (e) => noter((await e).valid)">
            <AppTextField id="a" v-model="texte" validate-on="blur" :rules="[(v) => !!v || 'Requis', (v) => v?.length > 2 || 'Trop court']" />
            <AppTextarea id="b" v-model="note" validate-on="lazy input" :rules="[async (v) => v === 'ok' || 'Pas ok']" />
            <AppCheckboxField id="c" v-model="coche" :rules="[(v) => v || 'À cocher']" validate-on="submit" />
            <button id="envoyer" type="submit">Envoyer</button><button id="vider" type="reset">Vider</button>
         </AppForm>`,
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

describe('composants maison', () => {
    it('les cas couvrent tous les composants', () => {
        const covered = new Set(CASES.flatMap(([, template]) => [...template.matchAll(/<((?:App|Kit)\w+)/g)].map((m) => m[1])));
        expect([...covered].sort()).toEqual(Object.keys(components).sort());
    });

    it('une référence donne accès au champ et au formulaire', async () => {
        const Parent = defineComponent({
            components: { AppForm, AppTextField },
            template: `<AppForm ref="formulaire"><AppTextField ref="champ" model-value="" :rules="[(v) => !!v || 'Requis']" /></AppForm>`
        });
        const wrapper = mount(Parent, { attachTo: document.body });
        const refs = wrapper.vm.$refs as Record<string, { $el: Element; focus: () => void; validate: () => Promise<{ valid: boolean }> }>;
        expect(refs.champ.$el.classList.contains('app-text-field')).toBe(true);
        expect('focus' in refs.champ).toBe(true);
        refs.champ.focus();
        expect(document.activeElement).toBe(refs.champ.$el.querySelector('input'));
        await expect(refs.formulaire.validate()).resolves.toMatchObject({ valid: false });
        wrapper.unmount();
    });

    it.each(CASES)('%s', async (_name, template, data = {}) => {
        // Le calendrier marque le jour même : figé au mardi 22 décembre 2026. Rendus fixes seulement : dans les parcours,
        // les listes espacent leurs mises à jour selon l'heure, et une date immobile les bloquerait.
        vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 22, 15, 30) });
        await expectHtml(template, data);
    });

    it.each(JOURNEYS)(
        'parcours : %s',
        async (_name, template, data, steps, delay = 25) => {
            await expectJourney(template, data, steps, { delay });
        },
        JOURNEY_TIMEOUT
    );
});
