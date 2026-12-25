<script setup lang="ts">
/**
 * Banc visuel — navigation : AppBaseTabs, KitTab, AppWindow, AppWindowItem (via AppBaseTabs et seuls), AppTabsShell,
 * AppPageBodyScroll, AppTopBar + AppToolbar (en-tête du site public), AppNavigationDrawer (temporary, left, 300).
 *
 * - AppBaseTabs / KitTab ne sont utilisés que par AppBaseTabs (mode « pilled » par défaut : indicateur glissant, flèches
 *   maison quand les onglets débordent, density comfortable, sans onde ; sinon presets simples : basic, stacked,
 *   center-active, custom-icons, align-center, align-end, icon, disabled, colors). AppBaseTabs n'a aucun usage dans
 *   les pages aujourd'hui (seuls ses types sont repris par AppModalTabs) : chaque preset est montré tel que le code
 *   le rend.
 * - AppWindow seul : FriendQrModal (deux panneaux « QR » / « Ajouter » pilotés par une barre de boutons).
 * - AppTabsShell (pages Comptes et Amis : hide-actions, onglets texte, compteur, barre d'outils) dans un cadre de hauteur
 *   fixe ; son corps est un AppPageBodyScroll (perfect-scrollbar dès md, défilement natif en dessous).
 * - AppTopBar + AppToolbar : Header.vue du site public, recopié (le vrai composant applique la langue du visiteur au
 *   montage et écoute le défilement de la fenêtre) ; AppNavigationDrawer : tiroir de Header.vue (désactivé dans
 *   l'application, `useDrawerNav = false`). Les deux sont dans un `AppLayout` imbriqué : leurs positions deviennent
 *   absolues et restent dans la scène au lieu de s'inscrire dans le AppRoot du banc.
 * - AppRoot et AppLocaleProvider enveloppent déjà toute page du banc (VisualBenchPage) : pas de cas dédié.
 * - AppModalTabs : couvert par SuperpositionsBench (`modale--onglets`).
 *
 * Les cas interactifs affichent leur valeur et leur journal sous la scène (`value`), lus par
 * `visual/behavior/navigation.spec.ts`. Voir docs/runbooks/visual-bench.md.
 */
defineOptions({ name: 'NavigationBench' });

import { reactive } from 'vue';
import { useI18n } from 'vue-i18n';
import {
    ArchiveIcon,
    ArrowRightIcon,
    BellPlusIcon,
    BuildingBankIcon,
    ChartPieIcon,
    Menu2Icon,
    PlusIcon,
    ShieldLockIcon,
    UserHeartIcon,
    UsersIcon
} from 'vue-tabler-icons';
import AppPageBodyScroll from '@/components/shared/page-shell/AppPageBodyScroll.vue';
import AppBaseTabs, { type AppBaseTabsItem } from '@/components/shared/tabs/AppBaseTabs.vue';
import AppTabsShell, { type ShellTab } from '@/components/shared/tabs/AppTabsShell.vue';
import Logo from '@/layouts/full/logo/Logo.vue';
import BenchCase from '../BenchCase.vue';
import AppButton from '@/components/shared/button/AppButton.vue';
import AppContainer from '@/components/shared/grid/AppContainer.vue';
import AppLayout from '@/components/shared/layout/AppLayout.vue';
import AppNavigationDrawer from '@/components/shared/navigation-drawer/AppNavigationDrawer.vue';
import AppToolbar from '@/components/shared/toolbar/AppToolbar.vue';
import AppTopBar from '@/components/shared/top-bar/AppTopBar.vue';
import AppWindow from '@/components/shared/window/AppWindow.vue';
import AppWindowItem from '@/components/shared/window/AppWindowItem.vue';

const { t } = useI18n();

/* ── valeurs et journaux : v-model de chaque cas interactif, événements émis dans l'ordre ── */

const valeurs = reactive<Record<string, string>>({
    'app-base-tabs--pilled': 'comptes',
    'app-base-tabs--pilled-debordement': 'apercu',
    'app-base-tabs--pilled-actif-hors-vue': 'fichiers',
    'app-base-tabs--basic': 'comptes',
    'app-base-tabs--center-active': 'regles',
    'app-base-tabs--custom-icons': 'apercu',
    'v-window--ami-qr': 'Qr',
    'app-tabs-shell--comptes': 'Accounts',
    'app-tabs-shell--amis': 'Friends'
});

const journal = reactive<Record<string, string[]>>({});

function choisir(id: string, valeur: string): void {
    valeurs[id] = valeur;
    (journal[id] ??= []).push(`update:modelValue ${valeur}`);
}

function etat(id: string) {
    return { valeur: valeurs[id], evenements: journal[id] ?? [] };
}

/* ── onglets ── */

/** Comptes : deux onglets à icône, compteur d'invitations, un onglet désactivé avec infobulle native. */
const ongletsComptes: AppBaseTabsItem[] = [
    { value: 'comptes', label: 'Comptes', icon: BuildingBankIcon },
    { value: 'invitations', label: 'Invitations', icon: BellPlusIcon, chip: 3 },
    { value: 'archives', label: 'Archives', icon: ArchiveIcon, disabled: true, title: 'Bientôt disponible' }
];

/** Sept onglets texte : débordent d'une scène de 320 px. */
const ongletsFinances: AppBaseTabsItem[] = [
    { value: 'apercu', label: 'Vue d’ensemble' },
    { value: 'transactions', label: 'Transactions' },
    { value: 'budgets', label: 'Budgets' },
    { value: 'categories', label: 'Catégories' },
    { value: 'regles', label: 'Règles' },
    { value: 'tiers', label: 'Tiers' },
    { value: 'fichiers', label: 'Fichiers' }
];

const ongletsIcones: AppBaseTabsItem[] = [
    { value: 'comptes', icon: BuildingBankIcon, title: 'Comptes' },
    { value: 'repartition', icon: ChartPieIcon, title: 'Répartition' },
    { value: 'archives', icon: ArchiveIcon, title: 'Archives' }
];

const ongletsCouleurs: AppBaseTabsItem[] = [
    { value: 'revenus', label: 'Revenus', color: 'success' },
    { value: 'depenses', label: 'Dépenses', color: 'error' },
    { value: 'epargne', label: 'Épargne', color: 'warning' }
];

/* ── AppTabsShell ── */

const ongletsShellComptes: ShellTab[] = [
    { value: 'Accounts', label: t('comptesPage.tabs.accounts'), icon: BuildingBankIcon },
    { value: 'Invitations', label: t('comptesPage.tabs.invitations'), icon: BellPlusIcon, chip: 2 }
];

const ongletsShellAmis: ShellTab[] = [
    { value: 'Friends', label: t('friendsPage.tabs.friends'), icon: UsersIcon },
    { value: 'Requests', label: t('friendsPage.tabs.requests'), icon: BellPlusIcon, chip: 4 },
    { value: 'Discover', label: t('friendsPage.tabs.discover'), icon: UserHeartIcon },
    { value: 'Blocked', label: t('friendsPage.tabs.blocked'), icon: ShieldLockIcon }
];

const comptes = [
    ['Compte privé', 'UBS Switzerland AG', '12 480.35 CHF'],
    ['Compte épargne', 'UBS Switzerland AG', '48 210.00 CHF'],
    ['Compte courant', 'PostFinance SA', '3 145.90 CHF'],
    ['Carte de crédit', 'Cornèr Banca SA', '−642.15 CHF'],
    ['Pilier 3a', 'VIAC', '31 870.40 CHF'],
    ['Compte commun', 'Banque Cantonale Vaudoise', '5 020.00 CHF'],
    ['Compte titres', 'Swissquote Bank SA', '22 315.75 CHF'],
    ['Compte en euros', 'PostFinance SA', '1 204.60 EUR']
] as const;

/* ── tiroir de navigation ── */

const tiroir = reactive({ ouvert: false, evenements: [] as string[] });

function basculerTiroir(): void {
    tiroir.ouvert = !tiroir.ouvert;
}

function tiroirChange(valeur: boolean): void {
    tiroir.ouvert = valeur;
    tiroir.evenements.push(`update:modelValue ${valeur}`);
}

const liensPublics = ['Fonctionnalités', 'Tarifs', 'À propos', 'Contact'];
</script>

<template>
    <!-- ══ AppBaseTabs, mode « pilled » (défaut) ═══════════════════════════════════ -->

    <!-- icônes, compteur, onglet désactivé (title), panneaux AppWindow -->
    <BenchCase id="app-base-tabs--pilled" :width="480" :value="etat('app-base-tabs--pilled')">
        <AppBaseTabs
            :model-value="valeurs['app-base-tabs--pilled']"
            :tabs="ongletsComptes"
            @update:model-value="choisir('app-base-tabs--pilled', $event)"
        >
            <template #panel-comptes>4 comptes actifs dans 2 banques.</template>
            <template #panel-invitations>3 invitations en attente de réponse.</template>
        </AppBaseTabs>
    </BenchCase>

    <BenchCase id="app-base-tabs--pilled-grow" :width="480">
        <AppBaseTabs model-value="invitations" :tabs="ongletsComptes" grow />
    </BenchCase>

    <BenchCase id="app-base-tabs--pilled-centre" :width="480">
        <AppBaseTabs model-value="comptes" :tabs="ongletsComptes" align-tabs="center" :show-panels="false" />
    </BenchCase>

    <BenchCase id="app-base-tabs--pilled-fin" :width="480">
        <AppBaseTabs model-value="comptes" :tabs="ongletsComptes" align-tabs="end" :show-panels="false" />
    </BenchCase>

    <BenchCase id="app-base-tabs--pilled-icones" :width="360">
        <AppBaseTabs model-value="repartition" :tabs="ongletsIcones" :show-panels="false" />
    </BenchCase>

    <!-- débordement : flèches maison « Onglets précédents » / « Onglets suivants » -->
    <BenchCase id="app-base-tabs--pilled-debordement" :width="320" :value="etat('app-base-tabs--pilled-debordement')">
        <AppBaseTabs
            :model-value="valeurs['app-base-tabs--pilled-debordement']"
            :tabs="ongletsFinances"
            :show-panels="false"
            @update:model-value="choisir('app-base-tabs--pilled-debordement', $event)"
        />
    </BenchCase>

    <!-- débordement, onglet actif (le dernier) hors de la partie visible au montage -->
    <BenchCase id="app-base-tabs--pilled-actif-hors-vue" :width="320" :value="etat('app-base-tabs--pilled-actif-hors-vue')">
        <AppBaseTabs
            :model-value="valeurs['app-base-tabs--pilled-actif-hors-vue']"
            :tabs="ongletsFinances"
            :show-panels="false"
            @update:model-value="choisir('app-base-tabs--pilled-actif-hors-vue', $event)"
        />
    </BenchCase>

    <!-- ══ AppBaseTabs, presets simples (pilled = false) ═══════════════════════════ -->

    <BenchCase id="app-base-tabs--basic" :width="480" :value="etat('app-base-tabs--basic')">
        <AppBaseTabs
            :model-value="valeurs['app-base-tabs--basic']"
            :tabs="ongletsComptes"
            :pilled="false"
            @update:model-value="choisir('app-base-tabs--basic', $event)"
        >
            <template #panel-comptes>4 comptes actifs dans 2 banques.</template>
            <template #panel-invitations>3 invitations en attente de réponse.</template>
        </AppBaseTabs>
    </BenchCase>

    <BenchCase id="app-base-tabs--stacked" :width="480">
        <AppBaseTabs model-value="comptes" :tabs="ongletsComptes" :pilled="false" preset="stacked" />
    </BenchCase>

    <!-- center-active : sans panneaux, onglet actif au milieu de la liste qui déborde -->
    <BenchCase id="app-base-tabs--center-active" :width="320" :value="etat('app-base-tabs--center-active')">
        <AppBaseTabs
            :model-value="valeurs['app-base-tabs--center-active']"
            :tabs="ongletsFinances"
            :pilled="false"
            preset="center-active"
            @update:model-value="choisir('app-base-tabs--center-active', $event)"
        />
    </BenchCase>

    <!-- custom-icons : flèches intégrées (show-arrows) quand les onglets débordent, sans panneaux -->
    <BenchCase id="app-base-tabs--custom-icons" :width="320" :value="etat('app-base-tabs--custom-icons')">
        <AppBaseTabs
            :model-value="valeurs['app-base-tabs--custom-icons']"
            :tabs="ongletsFinances"
            :pilled="false"
            preset="custom-icons"
            @update:model-value="choisir('app-base-tabs--custom-icons', $event)"
        />
    </BenchCase>

    <BenchCase id="app-base-tabs--align-center" :width="480">
        <AppBaseTabs model-value="invitations" :tabs="ongletsComptes" :pilled="false" preset="align-center" />
    </BenchCase>

    <BenchCase id="app-base-tabs--align-end" :width="480">
        <AppBaseTabs model-value="comptes" :tabs="ongletsComptes" :pilled="false" preset="align-end" />
    </BenchCase>

    <BenchCase id="app-base-tabs--icon" :width="360">
        <AppBaseTabs model-value="repartition" :tabs="ongletsIcones" :pilled="false" preset="icon" />
    </BenchCase>

    <BenchCase id="app-base-tabs--disabled" :width="480">
        <AppBaseTabs model-value="comptes" :tabs="ongletsComptes" :pilled="false" preset="disabled" />
    </BenchCase>

    <BenchCase id="app-base-tabs--colors" :width="480">
        <AppBaseTabs model-value="depenses" :tabs="ongletsCouleurs" :pilled="false" preset="colors" :show-panels="false" />
    </BenchCase>

    <BenchCase id="app-base-tabs--grow" :width="480">
        <AppBaseTabs model-value="invitations" :tabs="ongletsComptes" :pilled="false" grow :show-panels="false" />
    </BenchCase>

    <!-- ══ AppWindow seul (FriendQrModal : « QR » / « Ajouter ») ════════════════════ -->

    <BenchCase id="v-window--ami-qr" :width="360" :value="etat('v-window--ami-qr')">
        <div class="d-flex ga-2 mb-3">
            <button
                v-for="vue in ['Qr', 'Add']"
                :key="vue"
                type="button"
                class="su-btn"
                :class="{ 'su-btn--ink': valeurs['v-window--ami-qr'] === vue }"
                :aria-current="valeurs['v-window--ami-qr'] === vue ? 'page' : undefined"
                @click="choisir('v-window--ami-qr', vue)"
            >
                {{ vue === 'Qr' ? t('friendsPage.qr.tabs.qr') : t('friendsPage.qr.tabs.add') }}
            </button>
        </div>
        <AppWindow :model-value="valeurs['v-window--ami-qr']">
            <AppWindowItem value="Qr">
                <div class="d-flex flex-column align-center text-center ga-3 py-2">
                    <p>{{ t('friendsPage.qr.showHint') }}</p>
                    <div class="bench-qr" aria-hidden="true" />
                    <p>{{ t('friendsPage.qr.yourId', { id: 'SU-4F7K-2Q9M' }) }}</p>
                </div>
            </AppWindowItem>
            <AppWindowItem value="Add">
                <div class="d-flex flex-column align-center ga-3 py-2">
                    <p class="text-center">{{ t('friendsPage.qr.scanHint') }}</p>
                    <button type="button" class="su-btn su-btn--ink">{{ t('friendsPage.qr.enableCamera') }}</button>
                </div>
            </AppWindowItem>
        </AppWindow>
    </BenchCase>

    <!-- ══ AppTabsShell + AppPageBodyScroll ═══════════════════════════════════════ -->

    <!-- page Comptes : hide-actions, sous-titre, barre d'outils, corps plus haut que le cadre -->
    <BenchCase id="app-tabs-shell--comptes" :width="720" :value="etat('app-tabs-shell--comptes')">
        <div class="bench-frame">
            <AppTabsShell
                :model-value="valeurs['app-tabs-shell--comptes']"
                :tabs="ongletsShellComptes"
                :title="t('comptesPage.title')"
                subtitle="8 comptes · 6 banques"
                hide-actions
                class="comptes-page"
                @update:model-value="choisir('app-tabs-shell--comptes', $event)"
            >
                <template #toolbar>
                    <div class="su-toolbar__actions">
                        <button type="button" class="su-btn su-btn--ink">
                            <PlusIcon :size="16" stroke-width="1.6" />
                            {{ t('comptesPage.actions.create') }}
                        </button>
                    </div>
                </template>
                <div v-for="[nom, banque, solde] in comptes" :key="nom" class="bench-row">
                    <span>
                        <strong>{{ nom }}</strong>
                        <br />
                        {{ banque }}
                    </span>
                    <span>{{ solde }}</span>
                </div>
            </AppTabsShell>
        </div>
    </BenchCase>

    <!-- page Amis : quatre onglets, compteur des demandes -->
    <BenchCase id="app-tabs-shell--amis" :width="720" :value="etat('app-tabs-shell--amis')">
        <div class="bench-frame bench-frame--court">
            <AppTabsShell
                :model-value="valeurs['app-tabs-shell--amis']"
                :tabs="ongletsShellAmis"
                :title="t('friendsPage.title')"
                :subtitle="t('friendsPage.subtitle')"
                hide-actions
                class="friends-page-shell"
                @update:model-value="choisir('app-tabs-shell--amis', $event)"
            >
                <p>Léa Martin, Noah Favre et 3 autres amis.</p>
            </AppTabsShell>
        </div>
    </BenchCase>

    <!-- AppPageBodyScroll seul : contenu plus haut que le cadre -->
    <BenchCase id="app-page-body-scroll--long" :width="360">
        <div class="bench-frame bench-frame--court d-flex flex-column">
            <AppPageBodyScroll>
                <div v-for="[nom, banque, solde] in comptes" :key="nom" class="bench-row">
                    <span>{{ nom }} — {{ banque }}</span>
                    <span>{{ solde }}</span>
                </div>
            </AppPageBodyScroll>
        </div>
    </BenchCase>

    <!-- ══ AppTopBar + AppToolbar (Header.vue du site public) ═════════════════════ -->

    <BenchCase id="v-app-bar--entete-public" :width="1180">
        <div class="front-wraper bench-layout bench-layout--entete" style="min-height: 0">
            <AppLayout>
                <div class="front-header">
                    <AppTopBar :height="80" class="front-lp-header" color="transparent" flat fixed elevation="0">
                        <AppContainer class="py-0 max-content">
                            <AppToolbar class="d-flex align-center">
                                <div class="flex-shrink-0">
                                    <Logo plain />
                                </div>
                                <div class="header-actions ms-auto d-flex align-center ga-2">
                                    <AppButton
                                        class="header-login d-md-flex d-none text-none h-43 px-4 flex-shrink-0"
                                        variant="text"
                                        color="textPrimary"
                                    >
                                        Démo
                                    </AppButton>
                                    <AppButton
                                        class="header-login d-md-flex d-none text-none h-43 px-4 flex-shrink-0"
                                        variant="text"
                                        color="textPrimary"
                                    >
                                        Se connecter
                                    </AppButton>
                                    <AppButton class="header-cta d-md-flex d-none text-none h-43 px-5 flex-shrink-0" color="primary" flat>
                                        Créer un compte
                                        <ArrowRightIcon size="17" class="ms-2" />
                                    </AppButton>
                                    <AppButton
                                        variant="text"
                                        class="front-nav-burger d-lg-none flex-shrink-0"
                                        icon
                                        aria-label="Ouvrir le menu"
                                        :aria-expanded="false"
                                    >
                                        <Menu2Icon size="24" stroke-width="1.6" />
                                    </AppButton>
                                </div>
                            </AppToolbar>
                        </AppContainer>
                    </AppTopBar>
                </div>
            </AppLayout>
        </div>
    </BenchCase>

    <!-- page défilée ou menu ouvert : fond blanc, filet encre -->
    <BenchCase id="v-app-bar--entete-public-defile" :width="1180">
        <div class="front-wraper bench-layout bench-layout--entete" style="min-height: 0">
            <AppLayout>
                <div class="front-header">
                    <AppTopBar :height="80" class="front-lp-header front-lp-header--scrolled" color="white" flat fixed elevation="0">
                        <AppContainer class="py-0 max-content">
                            <AppToolbar class="d-flex align-center">
                                <div class="flex-shrink-0">
                                    <Logo plain />
                                </div>
                                <div class="header-actions ms-auto d-flex align-center ga-2">
                                    <AppButton
                                        class="header-login d-md-flex d-none text-none h-43 px-4 flex-shrink-0"
                                        variant="text"
                                        color="textPrimary"
                                    >
                                        Démo
                                    </AppButton>
                                    <AppButton class="header-cta d-md-flex d-none text-none h-43 px-5 flex-shrink-0" color="primary" flat>
                                        Créer un compte
                                        <ArrowRightIcon size="17" class="ms-2" />
                                    </AppButton>
                                </div>
                            </AppToolbar>
                        </AppContainer>
                    </AppTopBar>
                </div>
            </AppLayout>
        </div>
    </BenchCase>

    <!-- ══ AppNavigationDrawer (tiroir de Header.vue : temporary, location left, width 300) ═══ -->

    <BenchCase id="v-navigation-drawer--temporaire" :width="520" :value="tiroir">
        <div class="bench-layout bench-layout--tiroir">
            <AppLayout>
                <AppNavigationDrawer
                    :model-value="tiroir.ouvert"
                    class="lp-drawer"
                    location="left"
                    temporary
                    width="300"
                    @update:model-value="tiroirChange"
                >
                    <nav class="pa-4" aria-label="Menu du site">
                        <a v-for="lien in liensPublics" :key="lien" class="bench-drawer-link" href="#">{{ lien }}</a>
                    </nav>
                </AppNavigationDrawer>
                <div class="pa-4">
                    <AppButton variant="text" icon aria-label="Ouvrir le menu latéral" @click.stop="basculerTiroir">
                        <Menu2Icon size="22" stroke-width="1.5" />
                    </AppButton>
                    <p class="mt-2">Spend.Up — vos finances en clair.</p>
                </div>
            </AppLayout>
        </div>
    </BenchCase>
</template>

<style scoped>
.bench-qr {
    width: 160px;
    height: 160px;
    border: 1px solid currentColor;
    background: repeating-linear-gradient(45deg, transparent 0 8px, rgba(0, 0, 0, 0.12) 8px 16px);
}

.bench-frame {
    display: flex;
    flex-direction: column;
    height: 380px;
    overflow: hidden;
}

.bench-frame--court {
    height: 260px;
}

.bench-row {
    display: flex;
    justify-content: space-between;
    gap: 16px;
    padding: 12px 0;
    border-bottom: 1px solid rgba(0, 0, 0, 0.08);
}

.bench-layout {
    position: relative;
    overflow: hidden;
}

.bench-layout > .app-layout {
    height: 100%;
}

.bench-layout--entete {
    height: 96px;
}

.bench-layout--tiroir {
    height: 320px;
}

.bench-drawer-link {
    display: block;
    padding: 8px 0;
}
</style>
