<script setup lang="ts">
/**
 * Banc visuel — surfaces : AppContainer, AppRow, AppCol, AppCard, AppCardText, AppSheet, AppList, AppListItem,
 * AppListItemTitle, AppExpansionPanels (panel, title, text), AppVirtualScroll, AppDataTable, AppBoard.
 *
 * Composants réels de l'application chaque fois que possible (mêmes props, mêmes classes) :
 * - grille : SpendupAboutProjectNotice (AppRow justify, AppCol cols 12 / md 8 / md 6, AppCard elevation 2 rounded xl,
 *   AppList lines two, AppListItemTitle text-wrap), Packages (AppCol cols 12 / md 6 / lg 3, AppList bg-transparent,
 *   AppListItemTitle opacity-50), SpendupWindowsDownloadSection (AppRow align center, AppCol md 8 / md 4),
 *   TextBannerCard (AppContainer). Ces sections publiques sont rendues dans `.front-wraper` (règles « Swiss ») ;
 *   `min-height: 0` neutralise la hauteur d'écran de `.front-wraper`. Les paliers md / lg de AppCol dépendent de la
 *   largeur de la fenêtre (media queries) et non de la scène : à 1280 px, lg s'applique même dans une scène étroite.
 * - listes : menu d'actions d'un compte (AccountDetail : density compact, min-width 220, élément désactivé avec
 *   sous-titre, élément text-error), FriendListItem (AppListItem link, rounded md, bg-lightprimary si mis en avant).
 * - panneaux dépliables : SpendupExpansionPanels (réel), et la même structure recopiée avec un v-model pour montrer
 *   les états ouverts sans interaction.
 * - défilement virtuel : AccountsTab (height 520, item-height 196, AccountListItem).
 * - AppBoard + AppDataTable : PaymentMethodTable (tri par colonne), plateau vide (`.su-empty`) et en chargement
 *   (`.su-loading`). AppDataTable n'a ni pagination ni état vide ou chargement propres : ce sont les pages qui les
 *   affichent à la place du tableau.
 *
 * Les cas interactifs affichent leur journal sous la scène (`value`), lu par `visual/behavior/surfaces.spec.ts`.
 * Voir docs/runbooks/visual-bench.md.
 */
defineOptions({ name: 'SurfacesBench' });

import { computed, reactive, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import AppBoard from '@/components/shared/board/AppBoard.vue';
import AppDataTable, { type AppDataTableColumn, type AppDataTableSort } from '@/components/shared/data-table/AppDataTable.vue';
import SpendupAboutProjectNotice from '@/components/frontpages/about/SpendupAboutProjectNotice.vue';
import SpendupExpansionPanels from '@/components/frontpages/home/sections/SpendupExpansionPanels.vue';
import SpendupWindowsDownloadSection from '@/components/frontpages/home/sections/SpendupWindowsDownloadSection.vue';
import Packages from '@/components/frontpages/pricing/Packages.vue';
import TextBannerCard from '@/components/frontpages/shared/TextBannerCard.vue';
import AccountListItem from '@/features/accounts/components/list/AccountListItem.vue';
import type { Account, AccountType } from '@/features/accounts/types';
import FriendListItem from '@/features/friends/components/FriendListItem.vue';
import PaymentMethodTable from '@/features/payment-methods/components/list/PaymentMethodTable.vue';
import type { PaymentMethodSort } from '@/features/payment-methods/format';
import type { PaymentMethod } from '@/features/payment-methods/types';
import BenchCase from '../BenchCase.vue';
import AppCard from '@/components/shared/card/AppCard.vue';
import AppCardText from '@/components/shared/card/AppCardText.vue';
import AppExpansionPanel from '@/components/shared/expansion-panels/AppExpansionPanel.vue';
import AppExpansionPanels from '@/components/shared/expansion-panels/AppExpansionPanels.vue';
import AppExpansionPanelText from '@/components/shared/expansion-panels/AppExpansionPanelText.vue';
import AppExpansionPanelTitle from '@/components/shared/expansion-panels/AppExpansionPanelTitle.vue';
import AppList from '@/components/shared/list/AppList.vue';
import AppListItem from '@/components/shared/list/AppListItem.vue';
import AppSheet from '@/components/shared/sheet/AppSheet.vue';
import AppVirtualScroll from '@/components/shared/virtual-scroll/AppVirtualScroll.vue';

const { t } = useI18n();

/* ── journaux : événements émis par chaque cas interactif, dans l'ordre ── */

const journal = reactive<Record<string, string[]>>({
    'list--menu-compte': [],
    'virtual--comptes': [],
    'app-board--tableau': [],
    'app-data-table--sans-tri': []
});

function noter(id: string, evenement: string): void {
    journal[id].push(evenement);
}

/* ── panneaux dépliables ── */

const faq = [
    {
        key: 'gratuit',
        titre: 'Spend.Up est-il gratuit ?',
        texte: "Oui. L'application est gratuite, sans publicité ni revente de données."
    },
    {
        key: 'banques',
        titre: 'Puis-je importer les relevés de ma banque ?',
        texte: 'Importez un fichier CAMT.053, CSV ou PDF : les opérations sont reconnues, puis classées par vos règles.'
    },
    {
        key: 'partage',
        titre: 'Peut-on partager un compte avec son foyer ?',
        texte: 'Invitez un proche en lecture ou en édition ; vous choisissez les champs masqués (solde, IBAN, numéro).'
    }
];
const faqAvecDesactive = faq.map((item, index) => ({ ...item, disabled: index === 1 }));

const panneauOuvert = ref<number[]>([0]);
const panneauxOuverts = ref<number[]>([0, 2]);

/* ── amis (FriendListItem) ── */

const amie = { publicId: 'USRCHLOE', username: 'chloe.m', firstName: 'Chloé', name: 'Martin', profilePicture: null };
const amiNomLong = {
    publicId: 'USRMARCA',
    username: 'marc-antoine.de-la-fontaine-rochefort',
    firstName: 'Marc-Antoine Alexandre',
    name: 'de la Fontaine-Rochefort-Montmorency',
    profilePicture: null
};

/* ── défilement virtuel : comptes (AccountsTab) ── */

const TYPES: AccountType[] = ['courant', 'epargne', 'credit', 'cash', 'investissement'];
const COULEURS = ['#2563EB', '#8B5CF6', '#F59E0B', '#10B981', '#EF4444'];

const comptes: Account[] = Array.from({ length: 30 }, (_, index) => ({
    publicId: `ACCV${String(index + 1).padStart(3, '0')}`,
    name: `Compte n° ${index + 1}`,
    type: TYPES[index % TYPES.length],
    currency: 'CHF',
    initialBalance: 0,
    currentBalance: 1250 + index * 317.45,
    iban: null,
    accountNumber: null,
    color: COULEURS[index % COULEURS.length],
    institutionTierPublicId: null,
    institutionName: null,
    bank: null,
    isPrimary: index === 0,
    isActive: true,
    createdAt: '2026-03-02T10:00:00.000Z',
    updatedAt: null,
    isOwned: true,
    myRole: 'owner',
    hiddenFields: []
}));

/* ── AppDataTable : moyens de paiement (PaymentMethodTable) ── */

const moyens: PaymentMethod[] = [
    {
        publicId: 'PM1',
        accountPublicId: 'ACC1',
        type: 'carte',
        label: 'Visa Postfinance',
        reference: 'Carte principale',
        lastFourDigits: '4821',
        expirationDate: '2028-09-30',
        isActive: true,
        createdAt: '2026-01-10T10:00:00.000Z',
        updatedAt: null
    },
    {
        publicId: 'PM2',
        accountPublicId: 'ACC2',
        type: 'twint',
        label: 'Twint',
        reference: null,
        lastFourDigits: null,
        expirationDate: null,
        isActive: true,
        createdAt: '2026-01-11T10:00:00.000Z',
        updatedAt: null
    },
    {
        publicId: 'PM3',
        accountPublicId: 'ACC1',
        type: 'carte',
        label: 'Mastercard UBS',
        reference: null,
        lastFourDigits: '1093',
        expirationDate: '2025-04-30',
        isActive: true,
        createdAt: '2026-01-12T10:00:00.000Z',
        updatedAt: null
    },
    {
        publicId: 'PM4',
        accountPublicId: 'ACC2',
        type: 'prelevement',
        label: 'Prélèvement assurance',
        reference: 'LSV+ Helvetia',
        lastFourDigits: null,
        expirationDate: null,
        isActive: false,
        createdAt: '2026-01-13T10:00:00.000Z',
        updatedAt: null
    }
];

const NOMS_COMPTES: Record<string, string> = { ACC1: 'Compte courant', ACC2: 'Compte ménage' };
const nomCompte = (id: string) => NOMS_COMPTES[id] ?? id;

const triTableau = ref<PaymentMethodSort>('labelAsc');

const CLES_TRI: Record<string, (m: PaymentMethod) => string> = {
    label: (m) => m.label,
    type: (m) => m.type,
    account: (m) => nomCompte(m.accountPublicId),
    expiration: (m) => m.expirationDate ?? ''
};

const moyensTries = computed(() => {
    const match = /^(label|type|account|expiration)(Asc|Desc)$/.exec(triTableau.value);
    if (!match) return moyens;
    const cle = CLES_TRI[match[1]];
    const sens = match[2] === 'Asc' ? 1 : -1;
    return [...moyens].sort((a, b) => cle(a).localeCompare(cle(b), 'fr') * sens);
});

function onTriTableau(valeur: PaymentMethodSort): void {
    triTableau.value = valeur;
    noter('app-board--tableau', `sort:${valeur}`);
}

/* ── AppDataTable seul : colonnes non triables, aucun tri actif, colonne d'actions ── */

const colonnesSimples: AppDataTableColumn[] = [
    { key: 'nom', label: 'Catégorie', sortable: true, width: '45%' },
    { key: 'type', label: 'Type', width: '25%' },
    { key: 'montant', label: 'Montant', sortable: true, align: 'right', width: '30%' }
];
const lignesSimples = [
    { nom: 'Alimentation', type: 'Dépense', montant: '-1 284.35' },
    { nom: 'Salaire', type: 'Revenu', montant: '7 950.00' },
    { nom: 'Logement', type: 'Dépense', montant: '-2 150.00' }
];
const triSimple = ref<AppDataTableSort | null>(null);

function onTriSimple(valeur: AppDataTableSort): void {
    triSimple.value = valeur;
    noter('app-data-table--sans-tri', `sort:${valeur.key}:${valeur.direction}`);
}

const sortie = (id: string, extra: Record<string, unknown> = {}) => ({ ...extra, evenements: journal[id] });
</script>

<template>
    <!-- ── grille : AppContainer / AppRow / AppCol (sections du site public) ── -->
    <BenchCase id="grille--notice-projet" :width="1100">
        <div class="front-wraper bench-front">
            <SpendupAboutProjectNotice />
        </div>
    </BenchCase>
    <BenchCase id="grille--notice-projet-etroite" :width="360">
        <div class="front-wraper bench-front">
            <SpendupAboutProjectNotice />
        </div>
    </BenchCase>
    <BenchCase id="grille--tarifs" :width="1100">
        <div class="front-wraper bench-front">
            <Packages header-title="Des forfaits simples, sans surprise" />
        </div>
    </BenchCase>
    <BenchCase id="grille--tarifs-etroite" :width="520">
        <div class="front-wraper bench-front">
            <Packages :show-header="false" />
        </div>
    </BenchCase>
    <BenchCase id="grille--telechargement" :width="1000">
        <div class="front-wraper bench-front">
            <SpendupWindowsDownloadSection />
        </div>
    </BenchCase>
    <BenchCase id="grille--telechargement-etroite" :width="360">
        <div class="front-wraper bench-front">
            <SpendupWindowsDownloadSection />
        </div>
    </BenchCase>
    <BenchCase id="container--bandeau" :width="900">
        <div class="front-wraper bench-front">
            <TextBannerCard caption="Confidentialité" title="Protection des données" />
        </div>
    </BenchCase>

    <!-- ── AppCard / AppCardText, AppSheet ── -->
    <BenchCase id="card--texte" :width="360">
        <AppCard elevation="0" rounded="md" class="border">
            <AppCardText>Votre budget « Alimentation » est utilisé à 82 % ce mois-ci.</AppCardText>
        </AppCard>
    </BenchCase>
    <BenchCase id="card--elevation-arrondi-xl" :width="360">
        <AppCard elevation="2" rounded="xl" class="border pa-1">
            <AppCardText>Carte élevée, arrondi xl, bordure (cartes du site public).</AppCardText>
        </AppCard>
    </BenchCase>
    <BenchCase id="sheet--defaut" :width="360">
        <AppSheet class="pa-4">Surface par défaut (v-sheet sans prop).</AppSheet>
    </BenchCase>
    <BenchCase id="sheet--menu-largeur" :width="360">
        <AppSheet rounded="0" width="300" elevation="0" class="su-menu">
            <div class="pa-4">Menu de 300 px : nouvelle transaction, nouveau budget, nouveau compte.</div>
        </AppSheet>
    </BenchCase>
    <BenchCase id="sheet--arrondi-xl" :width="360">
        <AppSheet rounded="xl" class="bg-lightprimary pa-6">Encadré arrondi xl (cartes de domaine du site public).</AppSheet>
    </BenchCase>

    <!-- ── AppList / AppListItem ── -->
    <BenchCase id="list--menu-compte" :width="280" :value="sortie('list--menu-compte')">
        <AppList density="compact" min-width="220">
            <AppListItem disabled :title="t('comptesPage.actions.archive')" :subtitle="t('comptesPage.hints.primaryNoArchive')" />
            <AppListItem :title="t('comptesPage.actions.restore')" @click="noter('list--menu-compte', 'click:restore')" />
            <AppListItem class="text-error" :title="t('comptesPage.actions.delete')" @click="noter('list--menu-compte', 'click:delete')" />
            <AppListItem class="text-error" :title="t('comptesPage.actions.leave')" @click="noter('list--menu-compte', 'click:leave')" />
        </AppList>
    </BenchCase>
    <BenchCase id="list-item--ami" :width="420">
        <FriendListItem :user="amie" variant="default" friendship-public-id="FSCHLOE" subtitle="Amie depuis mars 2026" />
    </BenchCase>
    <BenchCase id="list-item--ami-mis-en-avant" :width="420">
        <FriendListItem :user="amie" variant="default" highlight subtitle="Amie depuis mars 2026" />
    </BenchCase>
    <BenchCase id="list-item--ami-nom-long" :width="320">
        <FriendListItem :user="amiNomLong" variant="default" nickname="Marc-Antoine, collègue du bureau de Lausanne" />
    </BenchCase>

    <!-- ── AppExpansionPanels ── -->
    <BenchCase id="expansion--ferme" :width="640">
        <div class="front-wraper bench-front">
            <SpendupExpansionPanels :items="faq">
                <template #title="{ item }">{{ faq.find((f) => f.key === item.key)?.titre }}</template>
                <template #text="{ item }">{{ faq.find((f) => f.key === item.key)?.texte }}</template>
            </SpendupExpansionPanels>
        </div>
    </BenchCase>
    <BenchCase id="expansion--multiple" :width="640">
        <div class="front-wraper bench-front">
            <SpendupExpansionPanels :items="faq" multiple>
                <template #title="{ item }">{{ faq.find((f) => f.key === item.key)?.titre }}</template>
                <template #text="{ item }">{{ faq.find((f) => f.key === item.key)?.texte }}</template>
            </SpendupExpansionPanels>
        </div>
    </BenchCase>
    <BenchCase id="expansion--desactive" :width="640">
        <div class="front-wraper bench-front">
            <SpendupExpansionPanels :items="faqAvecDesactive">
                <template #title="{ item }">{{ faq.find((f) => f.key === item.key)?.titre }}</template>
                <template #text="{ item }">{{ faq.find((f) => f.key === item.key)?.texte }}</template>
            </SpendupExpansionPanels>
        </div>
    </BenchCase>
    <!-- même structure que SpendupExpansionPanels, avec un v-model : états ouverts au repos -->
    <BenchCase id="expansion--ouvert" :width="640" :value="{ ouverts: panneauOuvert }">
        <div class="front-wraper bench-front">
            <div class="lp-faq spendup-expansion-panels">
                <AppExpansionPanels v-model="panneauOuvert" elevation="0" multiple>
                    <AppExpansionPanel v-for="(item, index) in faq" :key="item.key" :value="index" :elevation="10" class="mb-4">
                        <AppExpansionPanelTitle class="text-h6" collapse-icon="$minus" expand-icon="$plus">{{
                            item.titre
                        }}</AppExpansionPanelTitle>
                        <AppExpansionPanelText class="text-subtitle-1 text-medium-emphasis">{{ item.texte }}</AppExpansionPanelText>
                    </AppExpansionPanel>
                </AppExpansionPanels>
            </div>
        </div>
    </BenchCase>
    <BenchCase id="expansion--plusieurs-ouverts" :width="640" :value="{ ouverts: panneauxOuverts }">
        <div class="front-wraper bench-front">
            <div class="lp-faq spendup-expansion-panels">
                <AppExpansionPanels v-model="panneauxOuverts" elevation="0" multiple>
                    <AppExpansionPanel v-for="(item, index) in faq" :key="item.key" :value="index" :elevation="10" class="mb-4">
                        <AppExpansionPanelTitle class="text-h6" collapse-icon="$minus" expand-icon="$plus">{{
                            item.titre
                        }}</AppExpansionPanelTitle>
                        <AppExpansionPanelText class="text-subtitle-1 text-medium-emphasis">{{ item.texte }}</AppExpansionPanelText>
                    </AppExpansionPanel>
                </AppExpansionPanels>
            </div>
        </div>
    </BenchCase>

    <!-- ── AppVirtualScroll (AccountsTab) ── -->
    <BenchCase id="virtual--comptes" :width="420" :value="sortie('virtual--comptes')">
        <div class="accounts-list">
            <AppVirtualScroll :items="comptes" height="520" :item-height="196" class="py-0">
                <template #default="{ item }">
                    <AccountListItem
                        :account="item"
                        class="accounts-list__virtual-item"
                        @open="noter('virtual--comptes', `open:${$event.publicId}`)"
                        @edit="noter('virtual--comptes', `edit:${$event.publicId}`)"
                    />
                </template>
            </AppVirtualScroll>
        </div>
    </BenchCase>

    <!-- ── AppBoard + AppDataTable ── -->
    <BenchCase id="app-board--tableau" :width="960" :value="sortie('app-board--tableau', { tri: triTableau })">
        <AppBoard>
            <template #bar>
                <span class="su-toolbar__count app-board__count">{{ t('paymentMethodsPage.count', { count: 4 }, 4) }}</span>
            </template>
            <template #actions>
                <button type="button" class="su-btn su-btn--ink" :aria-label="t('paymentMethodsPage.actions.export')">
                    <span class="app-board__label">{{ t('paymentMethodsPage.actions.export') }}</span>
                </button>
                <button type="button" class="su-btn su-btn--ink app-board__primary" :aria-label="t('paymentMethodsPage.actions.create')">
                    <span class="app-board__label">{{ t('paymentMethodsPage.actions.create') }}</span>
                </button>
            </template>
            <PaymentMethodTable
                :items="moyensTries"
                :sort="triTableau"
                :account-name="nomCompte"
                :can-write="() => true"
                @sort="onTriTableau"
                @edit="noter('app-board--tableau', `edit:${$event.publicId}`)"
                @delete="noter('app-board--tableau', `delete:${$event.publicId}`)"
            />
        </AppBoard>
    </BenchCase>
    <BenchCase id="app-data-table--sans-tri" :width="560" :value="sortie('app-data-table--sans-tri', { tri: triSimple })">
        <AppDataTable
            caption="Dépenses par catégorie"
            :columns="colonnesSimples"
            :sort-key="triSimple?.key ?? null"
            :sort-direction="triSimple?.direction ?? null"
            sort-asc-label="croissant"
            sort-desc-label="décroissant"
            @sort="onTriSimple"
        >
            <tr v-for="ligne in lignesSimples" :key="ligne.nom" class="app-data-table__row">
                <td>
                    <span class="app-data-table__title">{{ ligne.nom }}</span>
                </td>
                <td>{{ ligne.type }}</td>
                <td class="text-right">{{ ligne.montant }}</td>
            </tr>
        </AppDataTable>
    </BenchCase>
    <BenchCase id="app-data-table--etroit" :width="360">
        <PaymentMethodTable :items="moyens" sort="labelAsc" :account-name="nomCompte" :can-write="() => false" />
    </BenchCase>
    <BenchCase id="app-board--vide" :width="560">
        <AppBoard>
            <template #actions>
                <button type="button" class="su-btn su-btn--ink app-board__primary" :aria-label="t('paymentMethodsPage.actions.create')">
                    <span class="app-board__label">{{ t('paymentMethodsPage.actions.create') }}</span>
                </button>
            </template>
            <div class="su-empty">
                <p>Aucun moyen de paiement pour l’instant.</p>
            </div>
        </AppBoard>
    </BenchCase>
    <!-- en chargement, l'encoche reste affichée (export désactivé tant que la liste est vide) -->
    <BenchCase id="app-board--chargement" :width="560">
        <AppBoard>
            <template #actions>
                <button type="button" class="su-btn su-btn--ink" disabled :aria-label="t('paymentMethodsPage.actions.export')">
                    <span class="app-board__label">{{ t('paymentMethodsPage.actions.export') }}</span>
                </button>
            </template>
            <div class="su-loading">
                <span class="su-spin" />
            </div>
        </AppBoard>
    </BenchCase>
</template>

<style scoped>
/* `.front-wraper` occupe toute la hauteur de l'écran sur le site public : neutralisé dans le banc. */
.bench-front {
    min-height: 0;
}

/* Mêmes règles que AccountsTab (styles scopés de la page, recopiés). */
.accounts-list {
    overflow-x: clip;
}

.accounts-list__virtual-item {
    box-sizing: border-box;
    height: 196px;
}
</style>
