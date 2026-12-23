<script setup lang="ts">
/**
 * Banc visuel — superpositions : `AppMenu` (chaque couple position / décalage de l'application, voile, contenu
 * cliquable ou non, désactivé, bords de l'écran, liste trop longue), `AppTooltip` (bouton inactif, aide « parent »),
 * `AppDialog` par `AppModalBase` (dialogue, plein écran, panneau du bas, hauteur fixe, sans pied, non persistante),
 * `AppModalTabs` (onglets dans la barre d'outils) + `AppModalPanelScroll`, `AppConfirmationModal`, surcouches empilées,
 * `AppBottomSheet` (dont la vraie barre d'onglets mobile, `MobileTabBar`), `AppOverlay` contenu.
 *
 * Au repos, tout est fermé (les surcouches sont téléportées dans body) : les tests les ouvrent et capturent la page.
 * `value` d'un cas : état ouvert et journal des événements émis, lus par `visual/behavior/superpositions.spec.ts`.
 * Cas de 272 px au plus (sauf les bords : toute la largeur) : ils tiennent dans un écran de 320 px (états ouverts
 * capturés aussi sur téléphone).
 */
defineOptions({ name: 'SuperpositionsBench' });

import { computed, reactive, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useBreakpoints } from '@/app/composables/useBreakpoints';
import {
    AdjustmentsHorizontalIcon,
    ArrowsExchangeIcon,
    BellRingingIcon,
    CheckIcon,
    ChecksIcon,
    ChevronDownIcon,
    DotsIcon,
    DotsVerticalIcon,
    FilesIcon,
    LogoutIcon,
    PencilIcon,
    SearchIcon,
    SettingsIcon,
    ShieldLockIcon,
    TagIcon,
    TrashIcon,
    UnlinkIcon,
    UserIcon,
    UserPlusIcon,
    UsersIcon,
    XIcon
} from 'vue-tabler-icons';
import AuthProcessingOverlay from '@/components/auth/AuthProcessingOverlay.vue';
import AppBoard from '@/components/shared/board/AppBoard.vue';
import AppChoiceList from '@/components/shared/dropdown-filter/AppChoiceList.vue';
import AppDropdownFilter from '@/components/shared/dropdown-filter/AppDropdownFilter.vue';
import AppConfirmationModal from '@/components/shared/modal/AppConfirmationModal.vue';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import AppModalPanelScroll from '@/components/shared/modal/AppModalPanelScroll.vue';
import AppModalTabs from '@/components/shared/modal/AppModalTabs.vue';
import TaxHelpTip from '@/features/tax/components/TaxHelpTip.vue';
import TierCreateMenu from '@/features/tiers/components/TierCreateMenu.vue';
import { SETTINGS_PATHS } from '@/features/user-settings/settings-paths';
import { useHeaderMenuOverlay } from '@/layouts/full/vertical-header/useHeaderMenuOverlay';
import HeaderShortcuts from '@/layouts/shell/components/HeaderShortcuts.vue';
import MobileTabBar from '@/layouts/shell/components/MobileTabBar.vue';
import type { NavItem } from '@/layouts/shell/types/navigation';
import { PERFECT_SCROLLBAR_OPTIONS } from '@/utils/helpers/scrollbar-helpers';
import BenchCase from '../BenchCase.vue';
import AppBottomSheet from '@/components/shared/bottom-sheet/AppBottomSheet.vue';
import AppList from '@/components/shared/list/AppList.vue';
import AppListItem from '@/components/shared/list/AppListItem.vue';
import AppMenu from '@/components/shared/menu/AppMenu.vue';
import AppSheet from '@/components/shared/sheet/AppSheet.vue';
import AppTooltip from '@/components/shared/tooltip/AppTooltip.vue';

const { t } = useI18n();
const { smAndDown, width: displayWidth } = useBreakpoints();
const { scrim: headerScrim, opacity: headerOpacity } = useHeaderMenuOverlay();

/** Cas des bords : toute la largeur de la page (1180 px à 1280, 272 px à 320 : marges de la page déduites). */
const edgeWidth = computed(() => Math.min(1180, displayWidth.value - 48));

/* ── état ouvert et journal des événements, par cas ───────────────────── */

const opened = reactive<Record<string, boolean>>({});
const journal = reactive<Record<string, string[]>>({});

function note(id: string, event: string): void {
    (journal[id] ??= []).push(event);
}

/** `update:modelValue` émis par la surcouche (menu, modale, panneau…). */
function toggled(id: string, value: boolean): void {
    opened[id] = value;
    note(id, `update:modelValue:${value}`);
}

/** Bouton du banc qui ouvre une surcouche pilotée par `v-model` (sans activateur, comme dans l'application). */
function show(id: string): void {
    note(id, 'declencheur');
    opened[id] = true;
}

function state(id: string): { ouvert: boolean; evenements: string[] } {
    return { ouvert: opened[id] ?? false, evenements: journal[id] ?? [] };
}

/**
 * Valeur affichée sous un cas : JSON avec des espaces, pour que le texte passe à la ligne dans la largeur du cas.
 * Un JSON compact (sans espace) élargit la case à chaque événement noté : les cas voisins se déplacent pendant le
 * test et un menu déjà placé reste à l'ancienne position de son activateur.
 */
function shown(value: unknown): string {
    return JSON.stringify(value, null, 1).replace(/\n\s*/g, ' ');
}

/** Cas qui empile plusieurs surcouches : un état par surcouche, un journal commun. */
function stackState(id: string, layers: string[]): Record<string, unknown> {
    return { ...Object.fromEntries(layers.map((layer) => [layer, opened[`${id}::${layer}`] ?? false])), evenements: journal[id] ?? [] };
}

function stackToggled(id: string, layer: string, value: boolean): void {
    opened[`${id}::${layer}`] = value;
    note(id, `${layer}:update:modelValue:${value}`);
}

function stackShow(id: string, layer: string): void {
    note(id, `${layer}:declencheur`);
    opened[`${id}::${layer}`] = true;
}

/* ── contenus ─────────────────────────────────────────────────────────── */

const searchText = ref('');
const searchVeilText = ref('');

/** Les refs sont déballées dans le gabarit : on passe le nom du champ, pas la ref. */
const searches = { searchText, searchVeilText };
type SearchKey = keyof typeof searches;

function onSearchInput(id: string, target: SearchKey, event: Event): void {
    searches[target].value = (event.target as HTMLInputElement).value;
    note(id, `saisie:${searches[target].value}`);
}

function clearSearch(id: string, target: SearchKey): void {
    searches[target].value = '';
    note(id, 'clic:effacer');
}

const choiceItems = computed(() => [
    { value: 'courant', title: 'Compte courant' },
    { value: 'epargne', title: 'Compte épargne' },
    { value: 'pilier-3a', title: 'Pilier 3a' },
    { value: 'carte', title: 'Carte de crédit' },
    { value: 'especes', title: 'Espèces' }
]);
const choice = ref('epargne');
const choiceTitle = computed(() => choiceItems.value.find((item) => item.value === choice.value)?.title ?? '');

function pickChoice(value: string): void {
    choice.value = value;
    note('menu--liste-choix', `choix:${value}`);
    opened['menu--liste-choix'] = false;
}

const statusFilter = ref('');
const statusItems = computed(() => [
    { title: t('importsPage.filters.allStatuses'), value: '' },
    ...['erreur', 'aValider', 'valide', 'annule'].map((value) => ({ title: t(`importsPage.statuses.${value}`), value }))
]);

function onStatusFilter(value: string): void {
    statusFilter.value = value;
    note('menu--filtre', `choix:${value || 'tous'}`);
}

const longListItems = [
    'Alimentation',
    'Logement',
    'Transports',
    'Santé',
    'Assurances',
    'Impôts',
    'Loisirs',
    'Restaurants',
    'Vêtements',
    'Éducation',
    'Cadeaux',
    'Épargne'
];

const modalRows = [
    ['Catégorie', 'Alimentation'],
    ['Période', 'Mensuelle'],
    ['Montant', '650.00 CHF'],
    ['Date de début', '01.01.2027'],
    ['Report du solde', 'Oui, chaque mois'],
    ['Alerte', 'À 80 % du montant'],
    ['Compte', 'Compte courant'],
    ['Partage', 'Foyer Martin'],
    ['Visibilité', 'Tous les membres'],
    ['Étiquettes', 'Courses, Marché'],
    ['Notes', 'Courses de la semaine et marché du samedi'],
    ['Créé le', '15.12.2026'],
    ['Modifié le', '15.12.2026'],
    ['Identifiant', 'BUD-2027-001']
];

/** Raccourci « Gestion » de l'en-tête (HeaderShortcuts), entrées de la démo. */
const shortcutMenus = computed<NavItem[]>(() => [
    {
        id: 'bench-gestion',
        label: 'Gestion',
        icon: 'folder',
        children: [
            { id: 'bench-tiers', label: 'Tiers', icon: 'contacts', to: '/demo/gestion/tiers' },
            { id: 'bench-fichiers', label: 'Fichiers', icon: 'folder', to: '/demo/gestion/files' },
            { id: 'bench-integrations', label: 'Intégrations', icon: 'integrations', disabled: true, caption: 'Bientôt' }
        ]
    }
]);

const filterEntries = ['Type', 'État', 'Compte', 'Période'];
const longFilterEntries = [
    'Type',
    'État',
    'Compte',
    'Période',
    'Catégorie',
    'Tiers',
    'Étiquette',
    'Montant',
    'Devise',
    'Moyen de paiement',
    'Pièce jointe',
    'Partage'
];

const tabsValue = ref('details');
const modalTabs = computed(() => [
    { value: 'details', label: t('assetsPage.detail.tabs.details') },
    { value: 'valuations', label: t('assetsPage.detail.tabs.valuations') },
    { value: 'mileages', label: t('assetsPage.detail.tabs.mileages') },
    { value: 'maintenances', label: t('assetsPage.detail.tabs.maintenances'), disabled: true }
]);

function onTab(value: string): void {
    tabsValue.value = value;
    note('modale--onglets', `update:tab:${value}`);
}

const authBusy = ref(false);

function toggleAuth(): void {
    authBusy.value = !authBusy.value;
    note('surcouche--connexion', `actif:${authBusy.value}`);
}

/* barre d'onglets mobile (MobileTabBar) : l'onglet Menu pilote le volet de la sidebar (v-model:menu-open) */
const tabBarMenu = ref(false);

function onTabBarMenu(value: boolean): void {
    tabBarMenu.value = value;
    note('barre-onglets--mobile', `update:menuOpen:${value}`);
}

const STACK = 'modale--empilees';
const STACK_LOOSE = 'modale--empilees-non-persistantes';
</script>

<template>
    <!-- ══ AppMenu ═══════════════════════════════════════════════════════════════ -->

    <!-- actions d'une ligne (AssetListItem, BudgetListItem…) : bottom end, décalage 4 -->
    <BenchCase id="menu--actions-ligne" :width="260" :value="shown(state('menu--actions-ligne'))">
        <div class="bench-end">
            <AppMenu location="bottom end" :offset="4" @update:model-value="toggled('menu--actions-ligne', $event)">
                <template #activator="{ props: menuProps }">
                    <button v-bind="menuProps" type="button" class="su-orb" :aria-label="t('common.more')">
                        <DotsIcon :size="18" stroke-width="1.75" />
                    </button>
                </template>
                <AppSheet class="su-menu bench-actions-menu">
                    <button type="button" class="su-menu-item" @click="note('menu--actions-ligne', 'clic:modifier')">
                        <span class="su-menu-item__icon"><PencilIcon :size="18" stroke-width="1.6" /></span>
                        <span class="su-menu-item__title">{{ t('assetsPage.actions.edit') }}</span>
                    </button>
                    <button
                        type="button"
                        class="su-menu-item bench-actions-menu__delete"
                        @click="note('menu--actions-ligne', 'clic:supprimer')"
                    >
                        <span class="su-menu-item__icon su-menu-item__icon--danger"><TrashIcon :size="18" stroke-width="1.6" /></span>
                        <span class="su-menu-item__title">{{ t('assetsPage.actions.delete') }}</span>
                    </button>
                </AppSheet>
            </AppMenu>
        </div>
    </BenchCase>

    <!-- actions d'un tiers (TierListItem) : bottom end, décalage 8 -->
    <BenchCase id="menu--actions-decalage-8" :width="260" :value="shown(state('menu--actions-decalage-8'))">
        <div class="bench-end">
            <AppMenu location="bottom end" :offset="8" @update:model-value="toggled('menu--actions-decalage-8', $event)">
                <template #activator="{ props: menuProps }">
                    <button v-bind="menuProps" type="button" class="su-orb" :aria-label="t('common.more')">
                        <DotsIcon :size="18" stroke-width="1.75" />
                    </button>
                </template>
                <AppSheet class="su-menu bench-actions-menu">
                    <button type="button" class="su-menu-item" @click="note('menu--actions-decalage-8', 'clic:modifier')">
                        <span class="su-menu-item__icon"><PencilIcon :size="18" stroke-width="1.6" /></span>
                        <span class="su-menu-item__title">{{ t('assetsPage.actions.edit') }}</span>
                    </button>
                    <button type="button" class="su-menu-item" disabled>
                        <span class="su-menu-item__icon"><UnlinkIcon :size="18" stroke-width="1.6" /></span>
                        <span class="su-menu-item__title">{{ t('importsPage.lines.dueMenu.detach') }}</span>
                    </button>
                    <button
                        type="button"
                        class="su-menu-item bench-actions-menu__delete"
                        @click="note('menu--actions-decalage-8', 'clic:supprimer')"
                    >
                        <span class="su-menu-item__icon su-menu-item__icon--danger"><TrashIcon :size="18" stroke-width="1.6" /></span>
                        <span class="su-menu-item__title">{{ t('assetsPage.actions.delete') }}</span>
                    </button>
                </AppSheet>
            </AppMenu>
        </div>
    </BenchCase>

    <!-- menu d'un compte (AccountDetail, SecurityDevicesCard) : bottom end sans décalage, AppList compacte -->
    <BenchCase id="menu--liste-compacte" :width="260" :value="shown(state('menu--liste-compacte'))">
        <div class="bench-end">
            <AppMenu location="bottom end" @update:model-value="toggled('menu--liste-compacte', $event)">
                <template #activator="{ props: menuProps }">
                    <button v-bind="menuProps" type="button" class="su-orb" :aria-label="t('common.more')">
                        <DotsVerticalIcon size="18" stroke-width="1.75" />
                    </button>
                </template>
                <AppList density="compact" min-width="220">
                    <AppListItem disabled :title="t('comptesPage.actions.archive')" :subtitle="t('comptesPage.hints.primaryNoArchive')" />
                    <AppListItem :title="t('comptesPage.actions.restore')" @click="note('menu--liste-compacte', 'clic:restaurer')" />
                    <AppListItem
                        class="text-error"
                        :title="t('comptesPage.actions.delete')"
                        @click="note('menu--liste-compacte', 'clic:supprimer')"
                    />
                </AppList>
            </AppMenu>
        </div>
    </BenchCase>

    <!-- bouton « Ajouter » de l'encoche (TierCreateMenu dans AppBoard) : bottom end, décalage 8, voile -->
    <BenchCase id="menu--creation-voile" :width="272" :value="shown(state('menu--creation-voile'))">
        <AppBoard>
            <template #actions>
                <TierCreateMenu :label="t('tiersPage.actions.create')" @select="note('menu--creation-voile', `choix:${$event}`)" />
            </template>
        </AppBoard>
    </BenchCase>

    <!-- même menu, bouton carré du téléphone -->
    <BenchCase id="menu--creation-voile-compact" :width="200" :value="shown(state('menu--creation-voile-compact'))">
        <AppBoard>
            <template #actions>
                <TierCreateMenu
                    compact
                    :label="t('tiersPage.actions.create')"
                    @select="note('menu--creation-voile-compact', `choix:${$event}`)"
                />
            </template>
        </AppBoard>
    </BenchCase>

    <!-- recherche repliée (AppAssetsPage…) : bottom start, décalage 8, contenu non refermant -->
    <BenchCase id="menu--recherche" :width="260" :value="shown({ ...state('menu--recherche'), recherche: searchText })">
        <AppMenu
            :model-value="opened['menu--recherche'] ?? false"
            location="bottom start"
            :close-on-content-click="false"
            :offset="8"
            @update:model-value="toggled('menu--recherche', $event)"
        >
            <template #activator="{ props: menuProps }">
                <button
                    type="button"
                    class="su-btn"
                    :class="{ 'is-active': opened['menu--recherche'] || !!searchText }"
                    v-bind="menuProps"
                    :aria-expanded="opened['menu--recherche'] ?? false"
                >
                    <SearchIcon :size="16" stroke-width="1.6" />
                    {{ t('assetsPage.actions.search') }}
                </button>
            </template>
            <AppSheet elevation="0" class="su-search su-search-pop">
                <SearchIcon class="su-search__icon" :size="18" stroke-width="1.8" />
                <input
                    class="su-search__input"
                    type="search"
                    :value="searchText"
                    :placeholder="t('assetsPage.searchPlaceholder')"
                    :aria-label="t('assetsPage.searchPlaceholder')"
                    autocomplete="off"
                    @input="onSearchInput('menu--recherche', 'searchText', $event)"
                />
                <button
                    v-if="searchText"
                    type="button"
                    class="su-search__orb"
                    :aria-label="t('assetsPage.actions.clearSearch')"
                    @click="clearSearch('menu--recherche', 'searchText')"
                >
                    <XIcon :size="16" stroke-width="1.8" />
                </button>
            </AppSheet>
        </AppMenu>
    </BenchCase>

    <!-- recherche de plateau (AppBoardSearch) : bottom start, décalage 8, voile -->
    <BenchCase id="menu--recherche-voile" :width="200" :value="shown({ ...state('menu--recherche-voile'), recherche: searchVeilText })">
        <AppMenu
            :model-value="opened['menu--recherche-voile'] ?? false"
            location="bottom start"
            :close-on-content-click="false"
            :offset="8"
            scrim
            @update:model-value="toggled('menu--recherche-voile', $event)"
        >
            <template #activator="{ props: menuProps }">
                <button
                    type="button"
                    class="su-btn"
                    :class="{ 'is-active': opened['menu--recherche-voile'] || !!searchVeilText }"
                    v-bind="menuProps"
                    :aria-label="t('assetsPage.actions.search')"
                    :aria-expanded="opened['menu--recherche-voile'] ?? false"
                >
                    <SearchIcon :size="16" stroke-width="1.6" />
                </button>
            </template>
            <AppSheet elevation="0" class="su-search su-search-pop">
                <SearchIcon class="su-search__icon" :size="18" stroke-width="1.8" />
                <input
                    class="su-search__input"
                    type="search"
                    :value="searchVeilText"
                    :placeholder="t('assetsPage.searchPlaceholder')"
                    :aria-label="t('assetsPage.searchPlaceholder')"
                    autocomplete="off"
                    @input="onSearchInput('menu--recherche-voile', 'searchVeilText', $event)"
                />
            </AppSheet>
        </AppMenu>
    </BenchCase>

    <!-- actions groupées (ImportReviewPanel) : bottom start, décalage 8, v-model -->
    <BenchCase id="menu--action-groupee" :width="260" :value="shown(state('menu--action-groupee'))">
        <AppMenu
            :model-value="opened['menu--action-groupee'] ?? false"
            location="bottom start"
            :offset="8"
            @update:model-value="toggled('menu--action-groupee', $event)"
        >
            <template #activator="{ props: menuProps }">
                <button type="button" class="su-btn" v-bind="menuProps" :aria-label="t('importsPage.bulk.label')">
                    <ChecksIcon :size="16" stroke-width="1.6" />
                    <span class="app-board__label">{{ t('importsPage.bulk.label') }}</span>
                    <ChevronDownIcon :size="14" stroke-width="1.8" />
                </button>
            </template>
            <AppSheet elevation="0" class="su-menu bench-bulk-menu">
                <button type="button" class="su-menu-item" @click="note('menu--action-groupee', 'clic:valider')">
                    <span class="su-menu-item__title">{{ t('importsPage.bulk.validateToReview', { count: 3 }, 3) }}</span>
                </button>
                <button type="button" class="su-menu-item" @click="note('menu--action-groupee', 'clic:ignorer')">
                    <span class="su-menu-item__title">{{ t('importsPage.bulk.ignoreToReview', { count: 3 }, 3) }}</span>
                </button>
                <button type="button" class="su-menu-item" disabled>
                    <span class="su-menu-item__title">{{ t('importsPage.bulk.ignoreErrors', { count: 0 }, 0) }}</span>
                </button>
                <p class="bench-bulk-menu__hint">{{ t('importsPage.bulk.sameLabelHint') }}</p>
            </AppSheet>
        </AppMenu>
    </BenchCase>

    <!-- échéance d'une ligne (ImportLineRecurringDueMenu) : bottom start, décalage 6, model-value + update -->
    <BenchCase id="menu--echeance" :width="260" :value="shown(state('menu--echeance'))">
        <AppMenu
            :model-value="opened['menu--echeance'] ?? false"
            location="bottom start"
            :offset="6"
            @update:model-value="toggled('menu--echeance', $event)"
        >
            <template #activator="{ props: menuProps }">
                <button
                    type="button"
                    class="su-chip bench-due-pill"
                    v-bind="menuProps"
                    :title="t('importsPage.lines.dueMenu.title', { label: 'Loyer du 01.12' })"
                    :aria-label="t('importsPage.lines.dueMenu.title', { label: 'Loyer du 01.12' })"
                >
                    Loyer du 01.12
                </button>
            </template>
            <AppSheet width="300" elevation="0" class="su-menu bench-due-menu">
                <p class="bench-due-menu__title">{{ t('importsPage.lines.dueMenu.change') }}</p>
                <button type="button" class="su-menu-item" @click="note('menu--echeance', 'clic:loyer-decembre')">
                    <span class="bench-due-menu__main">
                        <span class="su-menu-item__title">Loyer</span>
                        <span class="su-menu-item__desc">01.12.2026 · 1 850.00 CHF</span>
                    </span>
                    <CheckIcon :size="16" stroke-width="1.8" />
                </button>
                <button type="button" class="su-menu-item" @click="note('menu--echeance', 'clic:loyer-janvier')">
                    <span class="bench-due-menu__main">
                        <span class="su-menu-item__title">Loyer</span>
                        <span class="su-menu-item__desc">01.01.2027 · 1 850.00 CHF</span>
                    </span>
                </button>
                <button type="button" class="su-menu-item bench-actions-menu__delete" @click="note('menu--echeance', 'clic:detacher')">
                    <UnlinkIcon :size="16" stroke-width="1.7" />
                    <span class="su-menu-item__title">{{ t('importsPage.lines.dueMenu.detach') }}</span>
                </button>
            </AppSheet>
        </AppMenu>
    </BenchCase>

    <!-- liste de choix (AppSelect, BankPicker, TierPicker…) : bottom, décalage 6, content-class app-select-menu -->
    <BenchCase id="menu--liste-choix" :width="272" :value="shown({ ...state('menu--liste-choix'), choix: choice })">
        <AppMenu
            :model-value="opened['menu--liste-choix'] ?? false"
            :close-on-content-click="false"
            location="bottom"
            content-class="app-select-menu"
            :offset="6"
            @update:model-value="toggled('menu--liste-choix', $event)"
        >
            <template #activator="{ props: menuProps }">
                <button type="button" class="su-btn bench-select-trigger" v-bind="menuProps" aria-label="Compte">
                    <span>{{ choiceTitle }}</span>
                    <ChevronDownIcon :size="19" stroke-width="1.6" />
                </button>
            </template>
            <AppSheet class="app-select-menu__surface">
                <PerfectScrollbar class="app-select-menu__scroll" :options="PERFECT_SCROLLBAR_OPTIONS">
                    <div class="app-select-menu__options" role="listbox" aria-label="Compte">
                        <button
                            v-for="item in choiceItems"
                            :key="item.value"
                            type="button"
                            class="app-select-menu__option"
                            :class="{ 'is-selected': item.value === choice }"
                            role="option"
                            :aria-selected="item.value === choice"
                            @click="pickChoice(item.value)"
                        >
                            <span>{{ item.title }}</span>
                            <span v-if="item.value === choice" class="app-select-menu__check" aria-hidden="true">
                                <CheckIcon :size="13" stroke-width="2.2" />
                            </span>
                        </button>
                    </div>
                </PerfectScrollbar>
            </AppSheet>
        </AppMenu>
    </BenchCase>

    <!-- même liste, menu désactivé (lecture seule) : l'activateur reste cliquable -->
    <BenchCase id="menu--liste-choix-desactivee" :width="272" :value="shown(state('menu--liste-choix-desactivee'))">
        <AppMenu
            :close-on-content-click="false"
            location="bottom"
            content-class="app-select-menu"
            :offset="6"
            disabled
            @update:model-value="toggled('menu--liste-choix-desactivee', $event)"
        >
            <template #activator="{ props: menuProps }">
                <button type="button" class="su-btn bench-select-trigger" v-bind="menuProps" aria-label="Compte (lecture seule)">
                    <span>Compte courant</span>
                    <ChevronDownIcon :size="19" stroke-width="1.6" />
                </button>
            </template>
            <AppSheet class="app-select-menu__surface">
                <div class="app-select-menu__options" role="listbox" aria-label="Compte (lecture seule)">
                    <button type="button" class="app-select-menu__option is-selected" role="option" aria-selected="true">
                        <span>Compte courant</span>
                    </button>
                </div>
            </AppSheet>
        </AppMenu>
    </BenchCase>

    <!-- filtre déroulant (AppDropdownFilter) : bottom end, voile, ferme au clic dans le contenu -->
    <BenchCase id="menu--filtre" :width="272" :value="shown({ ...state('menu--filtre'), filtre: statusFilter })">
        <div class="bench-end">
            <AppDropdownFilter
                :label="statusFilter ? t(`importsPage.statuses.${statusFilter}`) : t('importsPage.filters.status')"
                :min-width="240"
                :count="statusFilter ? 1 : 0"
                :reset-disabled="!statusFilter"
                close-on-content-click
                @reset="onStatusFilter('')"
            >
                <AppChoiceList
                    :model-value="statusFilter"
                    :items="statusItems"
                    :label="t('importsPage.filters.status')"
                    @update:model-value="onStatusFilter"
                />
            </AppDropdownFilter>
        </div>
    </BenchCase>

    <!-- filtre déroulant en panneau du bas sur téléphone (CalendarView, mobile-sheet) -->
    <BenchCase id="menu--filtre-panneau-mobile" :width="272">
        <div class="bench-end">
            <AppDropdownFilter :label="t('calendarPage.filters')" :min-width="280" :count="2" mobile-sheet>
                <AppChoiceList :model-value="'valide'" :items="statusItems" :label="t('calendarPage.filters')" />
            </AppDropdownFilter>
        </div>
    </BenchCase>

    <!-- « Nouveau » de l'en-tête (NewDD) : position par défaut, décalage 12, voile léger sur tablette et téléphone -->
    <BenchCase id="menu--en-tete-nouveau" :width="200" :value="shown(state('menu--en-tete-nouveau'))">
        <AppMenu
            :model-value="opened['menu--en-tete-nouveau'] ?? false"
            :close-on-content-click="false"
            :scrim="headerScrim"
            :opacity="headerOpacity"
            :offset="12"
            @update:model-value="toggled('menu--en-tete-nouveau', $event)"
        >
            <template #activator="{ props: menuProps }">
                <button type="button" class="su-btn" v-bind="menuProps" :title="t('header.new.open')">
                    <span aria-hidden="true">+</span> {{ t('header.new.label') }}
                </button>
            </template>
            <AppSheet rounded="0" width="300" elevation="0" class="su-menu">
                <button type="button" class="su-menu-item" @click="note('menu--en-tete-nouveau', 'clic:transaction')">
                    <span class="su-menu-item__icon"><ArrowsExchangeIcon :size="18" stroke-width="1.6" /></span>
                    <span class="min-width-0">
                        <p class="su-menu-item__title">{{ t('nav.items.transactions') }}</p>
                        <p class="su-menu-item__desc">{{ t('nav.quickAdd.transaction') }}</p>
                    </span>
                </button>
                <button type="button" class="su-menu-item" @click="note('menu--en-tete-nouveau', 'clic:fichier')">
                    <span class="su-menu-item__icon su-tile--amber"><FilesIcon :size="18" stroke-width="1.6" /></span>
                    <span class="min-width-0">
                        <p class="su-menu-item__title">{{ t('nav.items.files') }}</p>
                        <p class="su-menu-item__desc">{{ t('nav.quickAdd.file') }}</p>
                    </span>
                </button>
                <button type="button" class="su-menu-item" @click="note('menu--en-tete-nouveau', 'clic:ami')">
                    <span class="su-menu-item__icon su-tile--teal"><UserPlusIcon :size="18" stroke-width="1.6" /></span>
                    <span class="min-width-0">
                        <p class="su-menu-item__title">{{ t('header.friends.label') }}</p>
                        <p class="su-menu-item__desc">{{ t('header.friends.openQr') }}</p>
                    </span>
                </button>
            </AppSheet>
        </AppMenu>
    </BenchCase>

    <!-- profil (ProfileDD) : bottom end, décalage 12, voile léger sur tablette et téléphone -->
    <BenchCase id="menu--en-tete-profil" :width="200" :value="shown(state('menu--en-tete-profil'))">
        <div class="bench-end">
            <AppMenu
                :model-value="opened['menu--en-tete-profil'] ?? false"
                location="bottom end"
                :offset="12"
                :close-on-content-click="false"
                :scrim="headerScrim"
                :opacity="headerOpacity"
                @update:model-value="toggled('menu--en-tete-profil', $event)"
            >
                <template #activator="{ props: menuProps }">
                    <button type="button" class="su-orb" v-bind="menuProps" :aria-label="t('header.profile.title')">
                        <UserIcon :size="20" stroke-width="1.5" />
                    </button>
                </template>
                <AppSheet rounded="0" width="340" elevation="0" class="su-menu">
                    <RouterLink class="su-menu-item" :to="SETTINGS_PATHS.account">
                        <span class="su-menu-item__icon"><SettingsIcon :size="18" stroke-width="1.6" /></span>
                        <span class="min-width-0">
                            <p class="su-menu-item__title">{{ t('header.profile.menu.preferences.title') }}</p>
                            <p class="su-menu-item__desc">{{ t('header.profile.menu.preferences.subtitle') }}</p>
                        </span>
                    </RouterLink>
                    <RouterLink class="su-menu-item" to="/app/friends">
                        <span class="su-menu-item__icon"><UsersIcon :size="18" stroke-width="1.6" /></span>
                        <span class="min-width-0">
                            <p class="su-menu-item__title">{{ t('header.profile.menu.friends.title') }}</p>
                            <p class="su-menu-item__desc">{{ t('header.profile.menu.friends.subtitle') }}</p>
                        </span>
                    </RouterLink>
                    <RouterLink class="su-menu-item" :to="SETTINGS_PATHS.security">
                        <span class="su-menu-item__icon"><ShieldLockIcon :size="18" stroke-width="1.6" /></span>
                        <span class="min-width-0">
                            <p class="su-menu-item__title">{{ t('header.profile.menu.security.title') }}</p>
                            <p class="su-menu-item__desc">{{ t('header.profile.menu.security.subtitle') }}</p>
                        </span>
                    </RouterLink>
                    <button
                        type="button"
                        class="su-menu-item bench-profile__logout"
                        @click="note('menu--en-tete-profil', 'clic:deconnexion')"
                    >
                        <span class="su-menu-item__icon"><LogoutIcon :size="18" stroke-width="1.6" /></span>
                        <span class="su-menu-item__title">{{ t('header.profile.logout') }}</span>
                    </button>
                </AppSheet>
            </AppMenu>
        </div>
    </BenchCase>

    <!-- notifications (NotificationDD) : position par défaut, sans décalage, voile léger sur tablette et téléphone -->
    <BenchCase id="menu--en-tete-notifications" :width="200" :value="shown(state('menu--en-tete-notifications'))">
        <AppMenu
            :model-value="opened['menu--en-tete-notifications'] ?? false"
            :close-on-content-click="false"
            :scrim="headerScrim"
            :opacity="headerOpacity"
            @update:model-value="toggled('menu--en-tete-notifications', $event)"
        >
            <template #activator="{ props: menuProps }">
                <button type="button" class="su-orb" v-bind="menuProps" :aria-label="t('header.notifications.title')">
                    <BellRingingIcon stroke-width="1.5" :size="20" />
                </button>
            </template>
            <AppSheet rounded="0" width="380" elevation="0" class="su-menu">
                <div class="px-4 pb-3 pt-3">
                    <div class="d-flex align-center justify-space-between">
                        <h6 class="text-h5">{{ t('header.notifications.title') }}</h6>
                        <div class="d-flex align-center ga-1">
                            <button
                                type="button"
                                class="su-orb"
                                disabled
                                :aria-label="t('header.notifications.markAllRead')"
                                :title="t('header.notifications.markAllRead')"
                            >
                                <ChecksIcon stroke-width="1.5" size="20" />
                            </button>
                        </div>
                    </div>
                </div>
                <div class="px-8 py-6 text-center text-medium-emphasis">
                    {{ t('header.notifications.empty') }}
                </div>
                <div class="py-4 px-6 text-center">
                    <RouterLink class="su-btn su-btn--ink" to="/app/notifications">
                        {{ t('header.notifications.viewAll') }}
                    </RouterLink>
                </div>
            </AppSheet>
        </AppMenu>
    </BenchCase>

    <!-- raccourcis de l'en-tête (HeaderShortcuts) : bottom end sans décalage, ferme au clic, voile léger sur tablette et téléphone -->
    <BenchCase id="menu--en-tete-raccourcis" :width="200">
        <div class="bench-end">
            <HeaderShortcuts :menus="shortcutMenus" />
        </div>
    </BenchCase>

    <!-- couleur (AppColorPicker) : bottom end, décalage « 8 » en texte, largeur minimale 0 -->
    <BenchCase id="menu--largeur-libre-fin" :width="272" :value="shown(state('menu--largeur-libre-fin'))">
        <div class="bench-end">
            <AppMenu
                :model-value="opened['menu--largeur-libre-fin'] ?? false"
                :close-on-content-click="false"
                location="bottom end"
                offset="8"
                min-width="0"
                @update:model-value="toggled('menu--largeur-libre-fin', $event)"
            >
                <template #activator="{ props: menuProps }">
                    <button type="button" class="su-btn bench-wide-trigger" v-bind="menuProps" aria-label="Couleur : bleu">
                        <span class="bench-swatch" aria-hidden="true" />
                        <span>Bleu</span>
                        <ChevronDownIcon :size="16" stroke-width="1.8" />
                    </button>
                </template>
                <AppSheet elevation="0" class="su-menu">
                    <button type="button" class="su-menu-item" @click="note('menu--largeur-libre-fin', 'clic:bleu')">
                        <span class="su-menu-item__title">Bleu</span>
                    </button>
                    <button type="button" class="su-menu-item" @click="note('menu--largeur-libre-fin', 'clic:vert')">
                        <span class="su-menu-item__title">Vert</span>
                    </button>
                </AppSheet>
            </AppMenu>
        </div>
    </BenchCase>

    <!-- date (AppDatePicker) : bottom start sans décalage, largeur minimale 0 -->
    <BenchCase id="menu--largeur-libre-debut" :width="272" :value="shown(state('menu--largeur-libre-debut'))">
        <AppMenu
            :model-value="opened['menu--largeur-libre-debut'] ?? false"
            :close-on-content-click="false"
            location="bottom start"
            min-width="0"
            @update:model-value="toggled('menu--largeur-libre-debut', $event)"
        >
            <template #activator="{ props: menuProps }">
                <button type="button" class="su-btn bench-wide-trigger" v-bind="menuProps" aria-label="Date : 15.12.2026">
                    <span>15.12.2026</span>
                    <ChevronDownIcon :size="16" stroke-width="1.8" />
                </button>
            </template>
            <AppSheet elevation="0" class="su-menu">
                <button type="button" class="su-menu-item" @click="note('menu--largeur-libre-debut', 'clic:aujourdhui')">
                    <span class="su-menu-item__title">Aujourd’hui</span>
                </button>
                <button type="button" class="su-menu-item" @click="note('menu--largeur-libre-debut', 'clic:demain')">
                    <span class="su-menu-item__title">Demain</span>
                </button>
            </AppSheet>
        </AppMenu>
    </BenchCase>

    <!-- liste plus haute que l'écran : hauteur bornée, le contenu défile -->
    <BenchCase id="menu--longue-liste" :width="260" :value="shown(state('menu--longue-liste'))">
        <AppMenu location="bottom start" :offset="4" @update:model-value="toggled('menu--longue-liste', $event)">
            <template #activator="{ props: menuProps }">
                <button type="button" class="su-btn" v-bind="menuProps">
                    <TagIcon :size="16" stroke-width="1.6" />
                    Catégorie
                    <ChevronDownIcon :size="16" stroke-width="1.8" />
                </button>
            </template>
            <AppSheet elevation="0" class="su-menu">
                <button
                    v-for="item in longListItems"
                    :key="item"
                    type="button"
                    class="su-menu-item"
                    @click="note('menu--longue-liste', `clic:${item}`)"
                >
                    <span class="su-menu-item__icon"><TagIcon :size="18" stroke-width="1.6" /></span>
                    <span class="su-menu-item__title">{{ item }}</span>
                </button>
            </AppSheet>
        </AppMenu>
    </BenchCase>

    <!-- bords de l'écran, toute la largeur de la page : actions d'une ligne (bottom end, 4) tout à gauche (se retourne),
         liste centrée (bottom, 6) et recherche (bottom start, 8) tout à droite (se décale, se retourne) -->
    <BenchCase id="menu--bords" :width="edgeWidth" :value="shown(state('menu--bords'))">
        <div class="bench-edges">
            <AppMenu location="bottom end" :offset="4" @update:model-value="toggled('menu--bords', $event)">
                <template #activator="{ props: menuProps }">
                    <button v-bind="menuProps" type="button" class="su-orb" aria-label="Actions au bord gauche">
                        <DotsIcon :size="18" stroke-width="1.75" />
                    </button>
                </template>
                <AppSheet width="300" elevation="0" class="su-menu">
                    <button type="button" class="su-menu-item" @click="note('menu--bords', 'clic:gauche')">
                        <span class="su-menu-item__icon"><PencilIcon :size="18" stroke-width="1.6" /></span>
                        <span class="su-menu-item__title">{{ t('assetsPage.actions.edit') }}</span>
                    </button>
                </AppSheet>
            </AppMenu>
            <div class="bench-edges__end">
                <AppMenu location="bottom" :offset="6" @update:model-value="toggled('menu--bords', $event)">
                    <template #activator="{ props: menuProps }">
                        <button type="button" class="su-btn" v-bind="menuProps">Centré</button>
                    </template>
                    <AppSheet width="480" elevation="0" class="su-menu">
                        <button type="button" class="su-menu-item" @click="note('menu--bords', 'clic:centre')">
                            <span class="su-menu-item__icon"><PencilIcon :size="18" stroke-width="1.6" /></span>
                            <span class="su-menu-item__title">{{ t('assetsPage.actions.edit') }}</span>
                        </button>
                    </AppSheet>
                </AppMenu>
                <AppMenu location="bottom start" :offset="8" @update:model-value="toggled('menu--bords', $event)">
                    <template #activator="{ props: menuProps }">
                        <button v-bind="menuProps" type="button" class="su-orb" aria-label="Recherche au bord droit">
                            <SearchIcon :size="18" stroke-width="1.6" />
                        </button>
                    </template>
                    <AppSheet width="300" elevation="0" class="su-menu">
                        <button type="button" class="su-menu-item" @click="note('menu--bords', 'clic:droite')">
                            <span class="su-menu-item__icon"><PencilIcon :size="18" stroke-width="1.6" /></span>
                            <span class="su-menu-item__title">{{ t('assetsPage.actions.edit') }}</span>
                        </button>
                    </AppSheet>
                </AppMenu>
            </div>
        </div>
    </BenchCase>

    <!-- ══ AppTooltip ════════════════════════════════════════════════════════════ -->

    <!-- bouton inactif mais focalisable (AccountDetail) : top, interactive, activateur en slot -->
    <BenchCase id="infobulle--bouton-inactif" :width="272">
        <div class="bench-row">
            <AppTooltip location="top" interactive>
                <template #activator="{ props: tip }">
                    <button v-bind="tip" type="button" class="su-btn" aria-disabled="true">
                        {{ t('comptesPage.actions.archive') }}
                    </button>
                </template>
                <span>{{ t('comptesPage.hints.primaryNoArchive') }}</span>
            </AppTooltip>
            <AppTooltip location="top" interactive>
                <template #activator="{ props: tip }">
                    <button v-bind="tip" type="button" class="su-btn su-btn--danger" aria-disabled="true">
                        {{ t('comptesPage.actions.delete') }}
                    </button>
                </template>
                <span>{{ t('comptesPage.hints.primaryNoDelete') }}</span>
            </AppTooltip>
        </div>
    </BenchCase>

    <!-- aide d'une case (TaxHelpTip) : activator="parent", top, open-delay 100, interactive, content-class -->
    <BenchCase id="infobulle--aide" :width="272">
        <p class="tax-form__label">
            Salaire net
            <TaxHelpTip text="Montant net du certificat de salaire (chiffre 11), après déduction des cotisations sociales." />
        </p>
    </BenchCase>

    <!-- ══ AppModalBase (AppDialog) ═══════════════════════════════════════════════ -->

    <!-- formulaire long (BudgetFormModal…) : défilant, plein écran sur téléphone -->
    <BenchCase id="modale--formulaire" :width="260" :value="shown(state('modale--formulaire'))">
        <button type="button" class="su-btn su-btn--ink" @click="show('modale--formulaire')">
            {{ t('budgetsPage.form.createTitle') }}
        </button>
        <AppModalBase
            :model-value="opened['modale--formulaire'] ?? false"
            :title="t('budgetsPage.form.createTitle')"
            :subtitle="t('budgetsPage.form.subtitle')"
            :max-width="640"
            :height="760"
            scrollable
            mobile-layout="fullscreen"
            @update:model-value="toggled('modale--formulaire', $event)"
            @after-enter="note('modale--formulaire', 'after-enter')"
            @after-leave="note('modale--formulaire', 'after-leave')"
        >
            <p class="bench-copy">Vérifiez l’enveloppe avant de l’enregistrer. Chaque valeur reste modifiable ensuite.</p>
            <div v-for="[label, value] in modalRows" :key="label" class="bench-line">
                <span class="bench-line__label">{{ label }}</span>
                <span class="bench-line__value">{{ value }}</span>
            </div>
            <template #footer="{ close }">
                <button type="button" class="su-btn su-btn--ghost" @click="close">{{ t('common.cancel') }}</button>
                <button type="button" class="su-btn su-btn--ink" @click="note('modale--formulaire', 'clic:enregistrer')">
                    {{ t('common.save') }}
                </button>
            </template>
        </AppModalBase>
    </BenchCase>

    <!-- corps statique (DeleteAccountModal, PasswordChangeModal…) : dialogue compact sur téléphone -->
    <BenchCase id="modale--statique" :width="260" :value="shown(state('modale--statique'))">
        <button type="button" class="su-btn su-btn--danger" @click="show('modale--statique')">{{ t('accounts.deleteModal.title') }}</button>
        <AppModalBase
            :model-value="opened['modale--statique'] ?? false"
            :title="t('accounts.deleteModal.title')"
            :subtitle="t('accounts.deleteModal.subtitle')"
            :max-width="440"
            :scrollable="false"
            @update:model-value="toggled('modale--statique', $event)"
            @after-enter="note('modale--statique', 'after-enter')"
            @after-leave="note('modale--statique', 'after-leave')"
        >
            <p class="bench-copy">Vos comptes, transactions, budgets et fichiers seront effacés. Les partages avec vos proches cessent.</p>
            <template #footer="{ close }">
                <button type="button" class="su-btn su-btn--ghost" @click="close">{{ t('common.cancel') }}</button>
                <button type="button" class="su-btn su-btn--danger" @click="note('modale--statique', 'clic:supprimer')">
                    {{ t('accounts.deleteModal.confirm') }}
                </button>
            </template>
        </AppModalBase>
    </BenchCase>

    <!-- panneau du bas sur téléphone (AccountShareEditModal) -->
    <BenchCase id="modale--panneau-bas" :width="260" :value="shown(state('modale--panneau-bas'))">
        <button type="button" class="su-btn" @click="show('modale--panneau-bas')">{{ t('comptesPage.share.editTitle') }}</button>
        <AppModalBase
            :model-value="opened['modale--panneau-bas'] ?? false"
            :title="t('comptesPage.share.editTitle')"
            :max-width="420"
            :scrollable="false"
            mobile-layout="sheet"
            @update:model-value="toggled('modale--panneau-bas', $event)"
            @after-enter="note('modale--panneau-bas', 'after-enter')"
            @after-leave="note('modale--panneau-bas', 'after-leave')"
        >
            <p class="bench-copy">Léa Martin voit le solde et les transactions de ce compte. Elle ne peut rien modifier.</p>
            <template #footer="{ close }">
                <button type="button" class="su-btn su-btn--ghost" @click="close">{{ t('common.cancel') }}</button>
                <button type="button" class="su-btn su-btn--ink" @click="note('modale--panneau-bas', 'clic:enregistrer')">
                    {{ t('common.save') }}
                </button>
            </template>
        </AppModalBase>
    </BenchCase>

    <!-- panneau du bas à hauteur fixe sur téléphone (FileEditModal) -->
    <BenchCase id="modale--panneau-bas-hauteur-fixe" :width="260" :value="shown(state('modale--panneau-bas-hauteur-fixe'))">
        <button type="button" class="su-btn" @click="show('modale--panneau-bas-hauteur-fixe')">{{ t('filesPage.form.editTitle') }}</button>
        <AppModalBase
            :model-value="opened['modale--panneau-bas-hauteur-fixe'] ?? false"
            :title="t('filesPage.form.editTitle')"
            :subtitle="t('filesPage.form.subtitle')"
            :max-width="560"
            :height="smAndDown ? 460 : undefined"
            :fixed-height="smAndDown"
            :scrollable="false"
            mobile-layout="sheet"
            @update:model-value="toggled('modale--panneau-bas-hauteur-fixe', $event)"
            @after-enter="note('modale--panneau-bas-hauteur-fixe', 'after-enter')"
            @after-leave="note('modale--panneau-bas-hauteur-fixe', 'after-leave')"
        >
            <div v-for="[label, value] in modalRows.slice(0, 4)" :key="label" class="bench-line">
                <span class="bench-line__label">{{ label }}</span>
                <span class="bench-line__value">{{ value }}</span>
            </div>
            <template #footer="{ close }">
                <button type="button" class="su-btn su-btn--ghost" @click="close">{{ t('common.cancel') }}</button>
                <button type="button" class="su-btn su-btn--ink" @click="note('modale--panneau-bas-hauteur-fixe', 'clic:enregistrer')">
                    {{ t('common.save') }}
                </button>
            </template>
        </AppModalBase>
    </BenchCase>

    <!-- hauteur fixe partout (ShareInviteModal) : panneau du bas sur téléphone -->
    <BenchCase id="modale--hauteur-fixe" :width="260" :value="shown(state('modale--hauteur-fixe'))">
        <button type="button" class="su-btn" @click="show('modale--hauteur-fixe')">{{ t('comptesPage.share.inviteTitle') }}</button>
        <AppModalBase
            :model-value="opened['modale--hauteur-fixe'] ?? false"
            :title="t('comptesPage.share.inviteTitle')"
            :subtitle="t('comptesPage.share.inviteSubtitle')"
            :height="smAndDown ? 580 : 680"
            :max-width="520"
            fixed-height
            :scrollable="false"
            :mobile-layout="smAndDown ? 'sheet' : 'dialog'"
            @update:model-value="toggled('modale--hauteur-fixe', $event)"
            @after-enter="note('modale--hauteur-fixe', 'after-enter')"
            @after-leave="note('modale--hauteur-fixe', 'after-leave')"
        >
            <p class="bench-copy">Aucun ami accepté pour le moment. Invitez d’abord la personne depuis la page Amis.</p>
            <template #footer="{ close }">
                <button type="button" class="su-btn su-btn--ghost" @click="close">{{ t('common.cancel') }}</button>
                <button type="button" class="su-btn su-btn--ink" disabled>{{ t('common.continue') }}</button>
            </template>
        </AppModalBase>
    </BenchCase>

    <!-- aperçu de fichier (TransactionFilePreviewModal) : sans pied, très large, plein écran sur téléphone -->
    <BenchCase id="modale--sans-pied" :width="260" :value="shown(state('modale--sans-pied'))">
        <button type="button" class="su-btn" @click="show('modale--sans-pied')">{{ t('filesPage.preview.title') }}</button>
        <AppModalBase
            :model-value="opened['modale--sans-pied'] ?? false"
            :title="t('filesPage.preview.title')"
            :max-width="920"
            :height="780"
            scrollable
            mobile-layout="fullscreen"
            :show-footer="false"
            @update:model-value="toggled('modale--sans-pied', $event)"
            @after-enter="note('modale--sans-pied', 'after-enter')"
            @after-leave="note('modale--sans-pied', 'after-leave')"
        >
            <div class="bench-document">
                <p class="bench-document__name">facture-electricite-2026-11.pdf</p>
                <p class="bench-document__meta">Page 1 sur 2</p>
            </div>
        </AppModalBase>
    </BenchCase>

    <!-- visionneuse (AvatarCatalogModal) : non persistante, sans pied -->
    <BenchCase id="modale--non-persistante" :width="260" :value="shown(state('modale--non-persistante'))">
        <button type="button" class="su-btn" @click="show('modale--non-persistante')">{{ t('accounts.picture.lightbox.title') }}</button>
        <AppModalBase
            :model-value="opened['modale--non-persistante'] ?? false"
            :title="t('accounts.picture.lightbox.title')"
            :max-width="560"
            :scrollable="false"
            :show-footer="false"
            :persistent="false"
            @update:model-value="toggled('modale--non-persistante', $event)"
            @after-enter="note('modale--non-persistante', 'after-enter')"
            @after-leave="note('modale--non-persistante', 'after-leave')"
        >
            <div class="bench-avatar" aria-hidden="true">LM</div>
        </AppModalBase>
    </BenchCase>

    <!-- modale à onglets (AssetFormModal) : AppModalTabs + AppModalPanelScroll, plein écran sur téléphone -->
    <BenchCase id="modale--onglets" :width="260" :value="shown({ ...state('modale--onglets'), onglet: tabsValue })">
        <button type="button" class="su-btn" @click="show('modale--onglets')">{{ t('assetsPage.form.editTitle') }}</button>
        <AppModalTabs
            :model-value="opened['modale--onglets'] ?? false"
            :tab="tabsValue"
            :tabs="modalTabs"
            :title="t('assetsPage.form.editTitle')"
            :subtitle="t('assetsPage.form.subtitle')"
            :height="760"
            :max-width="720"
            @update:model-value="toggled('modale--onglets', $event)"
            @update:tab="onTab"
            @after-leave="note('modale--onglets', 'after-leave')"
        >
            <template #panel-details>
                <!-- Que du texte : `tabindex` permet de le faire défiler au clavier. -->
                <AppModalPanelScroll tabindex="0">
                    <div v-for="[label, value] in modalRows" :key="label" class="bench-line">
                        <span class="bench-line__label">{{ label }}</span>
                        <span class="bench-line__value">{{ value }}</span>
                    </div>
                </AppModalPanelScroll>
            </template>
            <template #panel-valuations>
                <AppModalPanelScroll>
                    <div class="bench-line">
                        <span class="bench-line__label">15.12.2026</span>
                        <span class="bench-line__value">24 500.00 CHF</span>
                    </div>
                    <div class="bench-line">
                        <span class="bench-line__label">15.06.2026</span>
                        <span class="bench-line__value">26 000.00 CHF</span>
                    </div>
                </AppModalPanelScroll>
            </template>
            <template #panel-mileages>
                <AppModalPanelScroll>
                    <p class="bench-copy">Aucun relevé pour le moment.</p>
                </AppModalPanelScroll>
            </template>
            <template #panel-maintenances>
                <AppModalPanelScroll>
                    <p class="bench-copy">Aucun entretien pour le moment.</p>
                </AppModalPanelScroll>
            </template>
            <template #footer="{ close }">
                <button type="button" class="su-btn" @click="close">{{ t('common.close') }}</button>
            </template>
        </AppModalTabs>
    </BenchCase>

    <!-- surcouches empilées (AssetValuationsPanel dans la fiche) : modale persistante, menu dans la modale,
         confirmation persistante par-dessus -->
    <BenchCase :id="STACK" :width="260" :value="shown(stackState(STACK, ['modale', 'menu', 'confirmation']))">
        <button type="button" class="su-btn" @click="stackShow(STACK, 'modale')">{{ t('assetsPage.detail.tabs.valuations') }}</button>
        <AppModalBase
            :model-value="opened[`${STACK}::modale`] ?? false"
            :title="t('assetsPage.detail.tabs.valuations')"
            :subtitle="t('assetsPage.valuations.hint')"
            :max-width="560"
            :height="640"
            scrollable
            mobile-layout="fullscreen"
            @update:model-value="stackToggled(STACK, 'modale', $event)"
        >
            <div class="bench-line">
                <span class="bench-line__label">15.12.2026 · 24 500.00 CHF</span>
                <AppMenu location="bottom end" :offset="4" @update:model-value="stackToggled(STACK, 'menu', $event)">
                    <template #activator="{ props: menuProps }">
                        <button v-bind="menuProps" type="button" class="su-orb" :aria-label="t('common.more')">
                            <DotsIcon :size="18" stroke-width="1.75" />
                        </button>
                    </template>
                    <AppSheet class="su-menu bench-actions-menu">
                        <button type="button" class="su-menu-item" @click="note(STACK, 'clic:modifier')">
                            <span class="su-menu-item__icon"><PencilIcon :size="18" stroke-width="1.6" /></span>
                            <span class="su-menu-item__title">{{ t('assetsPage.actions.edit') }}</span>
                        </button>
                        <button type="button" class="su-menu-item bench-actions-menu__delete" @click="stackShow(STACK, 'confirmation')">
                            <span class="su-menu-item__icon su-menu-item__icon--danger"><TrashIcon :size="18" stroke-width="1.6" /></span>
                            <span class="su-menu-item__title">{{ t('assetsPage.actions.delete') }}</span>
                        </button>
                    </AppSheet>
                </AppMenu>
            </div>
            <AppConfirmationModal
                :model-value="opened[`${STACK}::confirmation`] ?? false"
                :title="t('assetsPage.valuations.deleteTitle')"
                :message="t('assetsPage.valuations.deleteBody', { date: '15.12.2026' })"
                :confirm-label="t('assetsPage.actions.delete')"
                confirm-color="error"
                @update:model-value="stackToggled(STACK, 'confirmation', $event)"
                @confirm="note(STACK, 'confirmation:confirm')"
            />
            <template #footer="{ close }">
                <button type="button" class="su-btn su-btn--ghost" @click="close">{{ t('common.close') }}</button>
            </template>
        </AppModalBase>
    </BenchCase>

    <!-- surcouches empilées non persistantes : menu, aide et confirmation dans une modale qui se ferme à Échap -->
    <BenchCase :id="STACK_LOOSE" :width="260" :value="shown(stackState(STACK_LOOSE, ['modale', 'menu', 'confirmation']))">
        <button type="button" class="su-btn" @click="stackShow(STACK_LOOSE, 'modale')">{{ t('accounts.picture.lightbox.title') }}</button>
        <AppModalBase
            :model-value="opened[`${STACK_LOOSE}::modale`] ?? false"
            :title="t('accounts.picture.lightbox.title')"
            :max-width="560"
            :scrollable="false"
            :persistent="false"
            @update:model-value="stackToggled(STACK_LOOSE, 'modale', $event)"
        >
            <div class="bench-line">
                <span class="bench-line__label">
                    Photo actuelle
                    <TaxHelpTip text="Visible par vos amis et les membres de votre foyer." />
                </span>
                <AppMenu location="bottom end" :offset="4" @update:model-value="stackToggled(STACK_LOOSE, 'menu', $event)">
                    <template #activator="{ props: menuProps }">
                        <button v-bind="menuProps" type="button" class="su-orb" :aria-label="t('common.more')">
                            <DotsIcon :size="18" stroke-width="1.75" />
                        </button>
                    </template>
                    <AppSheet class="su-menu bench-actions-menu">
                        <button type="button" class="su-menu-item" @click="note(STACK_LOOSE, 'clic:modifier')">
                            <span class="su-menu-item__icon"><PencilIcon :size="18" stroke-width="1.6" /></span>
                            <span class="su-menu-item__title">{{ t('assetsPage.actions.edit') }}</span>
                        </button>
                    </AppSheet>
                </AppMenu>
            </div>
            <AppConfirmationModal
                :model-value="opened[`${STACK_LOOSE}::confirmation`] ?? false"
                :title="t('assetsPage.deleteModal.title')"
                :message="t('assetsPage.deleteModal.body', { name: 'Volkswagen Golf' })"
                :confirm-label="t('assetsPage.actions.delete')"
                confirm-color="error"
                :persistent="false"
                @update:model-value="stackToggled(STACK_LOOSE, 'confirmation', $event)"
                @confirm="note(STACK_LOOSE, 'confirmation:confirm')"
            />
            <template #footer>
                <button type="button" class="su-btn su-btn--danger" @click="stackShow(STACK_LOOSE, 'confirmation')">
                    {{ t('assetsPage.actions.delete') }}
                </button>
            </template>
        </AppModalBase>
    </BenchCase>

    <!-- ══ AppConfirmationModal (AppDialog) ════════════════════════════════════════ -->

    <!-- couleur par défaut (primary → bouton encre) -->
    <BenchCase id="confirmation--defaut" :width="260" :value="shown(state('confirmation--defaut'))">
        <button type="button" class="su-btn" @click="show('confirmation--defaut')">{{ t('transactionsPage.envelope.remove') }}</button>
        <AppConfirmationModal
            :model-value="opened['confirmation--defaut'] ?? false"
            :title="t('transactionsPage.envelope.unlinkModal.title')"
            :message="t('transactionsPage.envelope.unlinkModal.body')"
            :confirm-label="t('transactionsPage.envelope.remove')"
            @update:model-value="toggled('confirmation--defaut', $event)"
            @confirm="note('confirmation--defaut', 'confirm')"
        />
    </BenchCase>

    <!-- suppression (confirm-color error), le cas le plus fréquent -->
    <BenchCase id="confirmation--danger" :width="260" :value="shown(state('confirmation--danger'))">
        <button type="button" class="su-btn su-btn--danger" @click="show('confirmation--danger')">
            {{ t('assetsPage.actions.delete') }}
        </button>
        <AppConfirmationModal
            :model-value="opened['confirmation--danger'] ?? false"
            :title="t('assetsPage.deleteModal.title')"
            :message="t('assetsPage.deleteModal.body', { name: 'Volkswagen Golf' })"
            :confirm-label="t('assetsPage.actions.delete')"
            confirm-color="error"
            @update:model-value="toggled('confirmation--danger', $event)"
            @confirm="note('confirmation--danger', 'confirm')"
        />
    </BenchCase>

    <!-- avertissement (confirm-color warning) -->
    <BenchCase id="confirmation--avertissement" :width="260" :value="shown(state('confirmation--avertissement'))">
        <button type="button" class="su-btn" @click="show('confirmation--avertissement')">{{ t('importsPage.actions.cancel') }}</button>
        <AppConfirmationModal
            :model-value="opened['confirmation--avertissement'] ?? false"
            :title="t('importsPage.cancelModal.title')"
            :message="t('importsPage.cancelModal.body')"
            :confirm-label="t('importsPage.actions.cancel')"
            confirm-color="warning"
            @update:model-value="toggled('confirmation--avertissement', $event)"
            @confirm="note('confirmation--avertissement', 'confirm')"
        />
    </BenchCase>

    <!-- action en cours (loading) : boutons et fermeture désactivés -->
    <BenchCase id="confirmation--chargement" :width="260" :value="shown(state('confirmation--chargement'))">
        <button type="button" class="su-btn su-btn--danger" @click="show('confirmation--chargement')">
            {{ t('budgetsPage.actions.delete') }}
        </button>
        <AppConfirmationModal
            :model-value="opened['confirmation--chargement'] ?? false"
            :title="t('budgetsPage.deleteModal.title')"
            :message="t('budgetsPage.deleteModal.body')"
            :confirm-label="t('budgetsPage.actions.delete')"
            confirm-color="error"
            loading
            @update:model-value="toggled('confirmation--chargement', $event)"
            @confirm="note('confirmation--chargement', 'confirm')"
        />
    </BenchCase>

    <!-- sans message, contenu sous le titre (CalendarEventScopeDialog) -->
    <BenchCase id="confirmation--sans-message" :width="260" :value="shown(state('confirmation--sans-message'))">
        <button type="button" class="su-btn" @click="show('confirmation--sans-message')">{{ t('calendarPage.scope.deleteTitle') }}</button>
        <AppConfirmationModal
            :model-value="opened['confirmation--sans-message'] ?? false"
            :title="t('calendarPage.scope.deleteTitle')"
            :confirm-label="t('calendarPage.form.delete')"
            confirm-color="error"
            @update:model-value="toggled('confirmation--sans-message', $event)"
            @confirm="note('confirmation--sans-message', 'confirm')"
        >
            <template #header-extra>
                <p class="bench-copy bench-copy--hint">{{ t('calendarPage.scope.occurrenceLocked') }}</p>
            </template>
        </AppConfirmationModal>
    </BenchCase>

    <!-- pied remplacé : trois boutons (FilesDirectory, fichier synchronisé) -->
    <BenchCase id="confirmation--pied-personnalise" :width="260" :value="shown(state('confirmation--pied-personnalise'))">
        <button type="button" class="su-btn su-btn--danger" @click="show('confirmation--pied-personnalise')">
            {{ t('filesPage.deleteModal.title') }}
        </button>
        <AppConfirmationModal
            :model-value="opened['confirmation--pied-personnalise'] ?? false"
            :title="t('filesPage.deleteModal.title')"
            :message="t('filesPage.sync.deleteModal.body')"
            confirm-color="error"
            @update:model-value="toggled('confirmation--pied-personnalise', $event)"
            @confirm="note('confirmation--pied-personnalise', 'confirm')"
        >
            <template #footer="{ close }">
                <button type="button" class="su-btn su-btn--ghost" @click="close">{{ t('common.cancel') }}</button>
                <button type="button" class="su-btn su-btn--ink" @click="note('confirmation--pied-personnalise', 'clic:cet-ordinateur')">
                    {{ t('filesPage.sync.deleteModal.localOnly') }}
                </button>
                <button type="button" class="su-btn su-btn--danger" @click="note('confirmation--pied-personnalise', 'clic:partout')">
                    {{ t('filesPage.sync.deleteModal.everywhere') }}
                </button>
            </template>
        </AppConfirmationModal>
    </BenchCase>

    <!-- libellés des deux boutons remplacés (AccountTab) -->
    <BenchCase id="confirmation--libelles" :width="260" :value="shown(state('confirmation--libelles'))">
        <button type="button" class="su-btn" @click="show('confirmation--libelles')">{{ t('accounts.cancelConfirmModal.confirm') }}</button>
        <AppConfirmationModal
            :model-value="opened['confirmation--libelles'] ?? false"
            :title="t('accounts.cancelConfirmModal.title')"
            :message="t('accounts.cancelConfirmModal.body')"
            :cancel-label="t('accounts.cancelConfirmModal.back')"
            :confirm-label="t('accounts.cancelConfirmModal.confirm')"
            confirm-color="error"
            @update:model-value="toggled('confirmation--libelles', $event)"
            @confirm="note('confirmation--libelles', 'confirm')"
        />
    </BenchCase>

    <!-- ══ AppBottomSheet ═════════════════════════════════════════════════════════ -->

    <!-- filtres repliés d'un plateau (AppBoard mobile-filters="sheet") -->
    <BenchCase id="panneau-bas--filtres" :width="260" :value="shown(state('panneau-bas--filtres'))">
        <button
            type="button"
            class="su-btn"
            aria-haspopup="dialog"
            :aria-expanded="opened['panneau-bas--filtres'] ?? false"
            @click="show('panneau-bas--filtres')"
        >
            <AdjustmentsHorizontalIcon :size="16" stroke-width="1.6" />
            {{ t('common.filters') }}
            <span class="su-btn__count">2</span>
        </button>
        <AppBottomSheet
            :model-value="opened['panneau-bas--filtres'] ?? false"
            :aria-label="t('common.filters')"
            @update:model-value="toggled('panneau-bas--filtres', $event)"
        >
            <div class="app-board-sheet">
                <span class="app-board-sheet__handle" aria-hidden="true" />
                <header class="app-board-sheet__head">
                    <p class="app-board-sheet__title">{{ t('common.filters') }}</p>
                    <button type="button" class="su-btn app-board-sheet__done" @click="toggled('panneau-bas--filtres', false)">
                        {{ t('common.done') }}
                    </button>
                </header>
                <div class="app-board-sheet__list">
                    <button
                        v-for="entry in filterEntries"
                        :key="entry"
                        type="button"
                        class="su-btn"
                        @click="note('panneau-bas--filtres', `clic:${entry}`)"
                    >
                        {{ entry }}
                    </button>
                </div>
            </div>
        </AppBottomSheet>
    </BenchCase>

    <!-- liste longue : le panneau plafonne à 80dvh et défile -->
    <BenchCase id="panneau-bas--liste-longue" :width="260" :value="shown(state('panneau-bas--liste-longue'))">
        <button
            type="button"
            class="su-btn"
            aria-haspopup="dialog"
            :aria-expanded="opened['panneau-bas--liste-longue'] ?? false"
            @click="show('panneau-bas--liste-longue')"
        >
            <AdjustmentsHorizontalIcon :size="16" stroke-width="1.6" />
            {{ t('common.filters') }}
        </button>
        <AppBottomSheet
            :model-value="opened['panneau-bas--liste-longue'] ?? false"
            :aria-label="`${t('common.filters')} — 12`"
            @update:model-value="toggled('panneau-bas--liste-longue', $event)"
        >
            <div class="app-board-sheet">
                <span class="app-board-sheet__handle" aria-hidden="true" />
                <header class="app-board-sheet__head">
                    <p class="app-board-sheet__title">{{ t('common.filters') }}</p>
                    <button type="button" class="su-btn app-board-sheet__done" @click="toggled('panneau-bas--liste-longue', false)">
                        {{ t('common.done') }}
                    </button>
                </header>
                <div class="app-board-sheet__list">
                    <button
                        v-for="entry in longFilterEntries"
                        :key="entry"
                        type="button"
                        class="su-btn"
                        @click="note('panneau-bas--liste-longue', `clic:${entry}`)"
                    >
                        {{ entry }}
                    </button>
                </div>
            </div>
        </AppBottomSheet>
    </BenchCase>

    <!-- ══ AppOverlay ══════════════════════════════════════════════════════════════ -->

    <!-- connexion externe en cours (AuthProcessingOverlay) : contenu dans son panneau, persistant, sans retour arrière -->
    <BenchCase
        id="surcouche--connexion"
        :width="272"
        :value="shown({ actif: authBusy, evenements: journal['surcouche--connexion'] ?? [] })"
    >
        <button type="button" class="su-btn" :aria-pressed="authBusy" @click="toggleAuth">Simuler la connexion</button>
        <section class="bench-auth" aria-label="Panneau de connexion">
            <p class="bench-auth__title">{{ t('auth.google.signIn') }}</p>
            <p class="bench-copy">Votre compte Google sert seulement à vous identifier.</p>
            <button type="button" class="su-btn su-btn--ink" @click="note('surcouche--connexion', 'clic:continuer')">
                {{ t('common.continue') }}
            </button>
            <AuthProcessingOverlay
                :active="authBusy"
                :title="t('auth.google.finalizingTitle')"
                :subtitle="t('auth.google.finalizingSubtitle')"
            />
        </section>
    </BenchCase>
    <!-- ══ barre d'onglets mobile (MobileTabBar : ajout rapide, pages de la section, modale QR) ═══════════ -->

    <!--
        Vrai composant de la coquille (AppShell), rendu seulement sous 768 px (media query du composant) : vide au-delà.
        La barre est en position fixe : la scène (transform) la contient, sans couvrir les autres cas. Hors d'une page de
        section (le banc), aucun onglet n'est actif et l'onglet Menu est surligné ; les pages d'une section se testent dans
        la démo. Les onglets de section et les actions d'ajout (sauf « Ami ») quittent le banc (router.push).
    -->
    <BenchCase
        id="barre-onglets--mobile"
        :width="272"
        :value="shown({ menu: tabBarMenu, evenements: journal['barre-onglets--mobile'] ?? [] })"
    >
        <div class="bench-tabbar">
            <MobileTabBar :menu-open="tabBarMenu" @update:menu-open="onTabBarMenu" />
        </div>
    </BenchCase>
</template>

<style scoped>
.bench-end {
    display: flex;
    justify-content: flex-end;
}

.bench-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
}

.bench-edges {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
}

.bench-edges__end {
    display: flex;
    gap: 8px;
}

/* menu d'actions : entrée « Supprimer » en rouge (comme `.asset-actions-menu` d'AssetListItem) */
.bench-actions-menu .su-menu-item:disabled {
    opacity: 0.45;
    cursor: default;
}

.bench-actions-menu .su-menu-item__icon--danger {
    background: var(--danger-soft);
    color: var(--danger);
}

.bench-actions-menu__delete .su-menu-item__title,
.bench-actions-menu__delete {
    color: var(--danger);
}

.bench-bulk-menu {
    max-width: 320px;
}

.bench-bulk-menu .su-menu-item:disabled {
    opacity: 0.45;
    cursor: default;
}

.bench-bulk-menu__hint {
    margin: 4px 10px 6px;
    color: var(--gray);
    font-size: 12px;
    line-height: 1.4;
}

.bench-due-pill {
    height: 20px;
    padding: 0;
    border: 0;
    font: inherit;
    font-size: 12.5px;
    cursor: pointer;
}

.bench-due-pill:hover,
.bench-due-pill:focus-visible,
.bench-due-pill[aria-expanded='true'] {
    color: var(--ink);
    text-decoration: underline;
    outline: none;
}

.bench-due-menu__title {
    margin: 4px 10px 6px;
    color: var(--gray);
    font-size: 12px;
}

.bench-due-menu__main {
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    min-width: 0;
}

.bench-select-trigger,
.bench-wide-trigger {
    justify-content: space-between;
    width: 240px;
}

.bench-swatch {
    width: 14px;
    height: 14px;
    background: var(--blue);
}

.bench-profile__logout {
    color: var(--danger);
}

.bench-profile__logout .su-menu-item__icon {
    background: var(--danger-soft);
    color: var(--danger);
}

.bench-copy {
    margin: 0 0 12px;
    color: var(--gray);
    font-size: 14px;
    line-height: 1.5;
}

.bench-copy--hint {
    margin: 8px 0 0;
    font-size: 13px;
}

.bench-line {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-height: 44px;
    padding: 8px 0;
    border-top: 1px solid var(--line);
    font-size: 14px;
}

.bench-line__label {
    color: var(--gray);
}

.bench-line__value {
    color: var(--ink);
    font-weight: 700;
    text-align: right;
}

.bench-document {
    display: flex;
    flex-direction: column;
    justify-content: flex-start;
    gap: 4px;
    height: 1100px;
    padding: 24px;
    border: 1px solid var(--line);
    background: var(--soft);
}

.bench-document__name {
    margin: 0;
    color: var(--ink);
    font-weight: 700;
}

.bench-document__meta {
    margin: 0;
    color: var(--gray);
    font-size: 13px;
}

.bench-avatar {
    display: grid;
    place-items: center;
    width: 240px;
    height: 240px;
    margin: 0 auto;
    background: var(--t-blue-bg);
    color: var(--t-blue-ink);
    font-size: 64px;
    font-weight: 700;
}

/* scène de la barre d'onglets : contient la barre fixe (transform), à sa hauteur */
.bench-tabbar {
    position: relative;
    height: var(--tabbar-h);
    transform: translateZ(0);
}

.bench-auth {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
    min-height: 220px;
    margin-top: 12px;
    padding: 20px;
    border: 1px solid var(--line);
    background: var(--raise);
}

.bench-auth__title {
    margin: 0 0 4px;
    color: var(--ink);
    font-size: 18px;
    font-weight: 700;
}
</style>
