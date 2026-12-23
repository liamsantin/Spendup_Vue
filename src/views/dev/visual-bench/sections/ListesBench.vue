<script setup lang="ts">
/**
 * Banc visuel — listes : AppSelectField, AppAutocomplete, AppSelect, AppDropdownFilter, AppChoiceList, AppBoardSearch,
 * sélecteurs à recherche serveur (TierPicker, BankPicker, InstrumentPicker) et listes dans une vraie modale (AppModalBase).
 * Mêmes props, classes et enveloppes que dans l'application (`.su-page`, `.su-field`, `.tax-form__*`, AppBoard…).
 * Chaque cas interactif affiche sa valeur et le journal des événements émis (`benchOutput` dans les tests).
 * Les sélecteurs à recherche serveur lisent la démo (`/api/tiers`, `/api/banks`, `/api/instruments`) : au repos ils
 * n'appellent rien (valeur affichée par `fallbackLabel` ou `modelValue.name`) ; les tests qui ouvrent leur menu
 * entrent d'abord en démo (`sessionStorage` `spendup.demo`), comme l'application en `/demo`.
 * Voir docs/runbooks/visual-bench.md.
 */
defineOptions({ name: 'ListesBench' });

import { computed, reactive } from 'vue';
import { useI18n } from 'vue-i18n';
import { BuildingBankIcon } from 'vue-tabler-icons';
import AppBoard from '@/components/shared/board/AppBoard.vue';
import AppBoardSearch from '@/components/shared/board/AppBoardSearch.vue';
import AppChoiceList from '@/components/shared/dropdown-filter/AppChoiceList.vue';
import AppDropdownFilter from '@/components/shared/dropdown-filter/AppDropdownFilter.vue';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import { CURRENCIES } from '@/features/accounts/types';
import BankPicker from '@/features/banks/components/BankPicker.vue';
import type { BankChoice } from '@/features/banks/types';
import { BUDGET_PERIODES } from '@/features/budgets/types';
import { RULE_SENS } from '@/features/categorization-rules/types';
import type { Country } from '@/features/countries';
import { IMPORT_STATUSES } from '@/features/imports/types';
import InstrumentPicker from '@/features/investments/components/forms/InstrumentPicker.vue';
import { formatPlannedAmount } from '@/features/recurring-payments/format';
import TierPicker from '@/features/tiers/components/forms/TierPicker.vue';
import { TIER_ROLES } from '@/features/tiers/types';
import BenchCase from '../BenchCase.vue';
import AppAutocomplete from '@/components/shared/autocomplete/AppAutocomplete.vue';
import AppSelectField from '@/components/shared/select-field/AppSelectField.vue';

const { t, locale } = useI18n();

/* ── données : noms propres en français, libellés de l'application traduits (passage en allemand) ── */

const accountItems = [
    { title: 'Compte courant', value: 'cpt-courant' },
    { title: 'Compte épargne', value: 'cpt-epargne' },
    { title: 'Compte joint', value: 'cpt-joint' },
    { title: 'Carte Visa', value: 'cpt-visa' },
    { title: 'Pilier 3a', value: 'cpt-3a' }
];

/** Comptes aux noms longs (banque + type) : troncature du champ et du menu. */
const longAccountItems = [
    { title: 'Compte épargne logement — Banque Cantonale Vaudoise', value: 'cpt-bcv-logement' },
    { title: 'Compte privé PostFinance — dépenses courantes du ménage', value: 'cpt-postfinance' },
    { title: 'Compte joint', value: 'cpt-joint' }
];

/** Charges du formulaire de contrat : `${nom} · ${montant prévu}` (ContractFormModal). */
const expenseItems = computed(() =>
    (
        [
            ['Abonnement Swisscom', 79, 'exp-swisscom'],
            ['Assurance ménage', 32.5, 'exp-menage'],
            ['Électricité', 64.2, 'exp-electricite'],
            ['Loyer', 1850, 'exp-loyer'],
            ['Parking', 140, 'exp-parking']
        ] as const
    ).map(([name, amount, value]) => ({ title: `${name} · ${formatPlannedAmount(amount, 'CHF', locale.value)}`, value }))
);

/** Paiements à rapprocher d'une décision de taxation (TaxAssessmentsSection, TaxInstallmentsSection). */
const paymentItems = [
    { title: 'Acompte ICC · 28.02.2026 · CHF 2’400.00', value: 'tx-icc-1' },
    { title: 'Acompte ICC · 31.03.2026 · CHF 2’400.00', value: 'tx-icc-2' },
    { title: 'Impôt fédéral direct · 15.04.2026 · CHF 1’180.50', value: 'tx-ifd' }
];

const kindItems = computed(() =>
    (['assessment', 'correction', 'intermediateStatement', 'finalStatement'] as const).map((value) => ({
        title: t(`taxPage.assessments.kind.${value}`),
        value
    }))
);

const fileItems = [
    { title: 'Décision de taxation 2025.pdf', value: 'fic-decision' },
    { title: 'Décompte final ICC 2025.pdf', value: 'fic-decompte' },
    { title: 'Bordereau IFD 2025.pdf', value: 'fic-bordereau' }
];

/** Lignes de la déclaration (écarts d'une taxation) : liste longue qui défile. */
const lineItems = [
    { title: '100 · Salaire net', value: '100' },
    { title: '110 · Activité indépendante', value: '110' },
    { title: '120 · Rentes AVS / AI', value: '120' },
    { title: '130 · Rentes LPP', value: '130' },
    { title: '140 · Indemnités de chômage', value: '140' },
    { title: '150 · Pension alimentaire reçue', value: '150' },
    { title: '160 · Revenus de titres', value: '160' },
    { title: '170 · Valeur locative', value: '170' },
    { title: '180 · Loyers encaissés', value: '180' },
    { title: '200 · Frais de déplacement', value: '200' },
    { title: '210 · Frais de repas', value: '210' },
    { title: '220 · Autres frais professionnels', value: '220' },
    { title: '230 · Cotisations 3e pilier A', value: '230' },
    { title: '240 · Rachats LPP', value: '240' },
    { title: '250 · Intérêts passifs', value: '250' },
    { title: '260 · Primes d’assurance', value: '260' },
    { title: '270 · Frais médicaux', value: '270' },
    { title: '280 · Dons', value: '280' }
];

/** Pays tels que l'API les renvoie (triés par nom), AccountPersonalCard. */
/** Liste encore vide (chargement en cours ou en échec), typée pour que `v-model` garde le type de l'identifiant. */
const NO_COUNTRIES: Country[] = [];
const COUNTRIES: Country[] = (
    [
        ['Allemagne', 'DE', 'DEU'],
        ['Autriche', 'AT', 'AUT'],
        ['Belgique', 'BE', 'BEL'],
        ['Canada', 'CA', 'CAN'],
        ['Danemark', 'DK', 'DNK'],
        ['Espagne', 'ES', 'ESP'],
        ['États-Unis', 'US', 'USA'],
        ['Finlande', 'FI', 'FIN'],
        ['France', 'FR', 'FRA'],
        ['Grèce', 'GR', 'GRC'],
        ['Irlande', 'IE', 'IRL'],
        ['Italie', 'IT', 'ITA'],
        ['Liechtenstein', 'LI', 'LIE'],
        ['Luxembourg', 'LU', 'LUX'],
        ['Norvège', 'NO', 'NOR'],
        ['Pays-Bas', 'NL', 'NLD'],
        ['Pologne', 'PL', 'POL'],
        ['Portugal', 'PT', 'PRT'],
        ['Royaume-Uni', 'GB', 'GBR'],
        ['Suède', 'SE', 'SWE'],
        ['Suisse', 'CH', 'CHE'],
        ['Tchéquie', 'CZ', 'CZE']
    ] as [string, string, string][]
).map(([name, code, codeAlpha3], index) => ({ id: index + 1, code, codeAlpha3, name }));

const SWITZERLAND_ID = COUNTRIES.find((country) => country.code === 'CH')?.id ?? null;

const assetTypeItems = computed(() =>
    (['vehicule', 'immobilier', 'crypto', 'objetValeur', 'compteEpargne', 'other'] as const).map((value) => ({
        title: t(`assetsPage.types.${value}`),
        value
    }))
);

const currencyItems = CURRENCIES.map((value) => ({ title: value, value }));

const sensItems = computed(() => RULE_SENS.map((value) => ({ title: t(`rulesPage.sens.${value}`), value })));

/** Colonnes d'un fichier importé (ImportMappingPanel) : « Aucune colonne » puis `Colonne n · en-tête`. */
const columnItems = computed(() => [
    { title: t('importsPage.mapping.noColumn'), value: '' },
    ...['Date', 'Texte', 'Débit', 'Crédit', 'Solde'].map((name, index) => ({
        title: t('importsPage.mapping.columnNamed', { n: index + 1, name }),
        value: `col-${index + 1}`
    }))
]);

/** Moyens de paiement d'un import (ImportUploadModal) : « Aucun » puis les moyens actifs du compte. */
const importPaymentMethodItems = computed(() => [
    { title: t('importsPage.upload.noPaymentMethod'), value: '' },
    { title: 'Carte Visa', value: 'pm-visa' },
    { title: 'Carte de débit PostFinance', value: 'pm-debit' },
    { title: 'TWINT', value: 'pm-twint' }
]);

/** Modèles d'import (ImportMappingPanel) : aucune entrée vide, le champ montre le texte d'aide de la recherche. */
const templateItems = computed(() => [
    { title: `PostFinance · ${t('importsPage.templates.system')}`, value: 'tpl-postfinance' },
    { title: `UBS · ${t('importsPage.templates.system')}`, value: 'tpl-ubs' },
    { title: 'Export Raiffeisen du ménage', value: 'tpl-raiffeisen' }
]);

/** Catégories avec sous-catégories (`categorySelectItems` : « ↳ » et retrait), première entrée vide. */
const CATEGORY_TREE: [string, string[]][] = [
    ['Alimentation', ['Courses', 'Restaurants']],
    ['Logement', ['Loyer', 'Énergie']],
    ['Loisirs', ['Sport', 'Sports d’hiver', 'Vacances']],
    ['Santé', ['Pharmacie']],
    ['Transports', ['Carburant', 'Transports publics']]
];

function categoryItemsWith(noneTitle: string) {
    const slug = (name: string) =>
        `cat-${name
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/[^a-z]+/g, '-')}`;
    const items: { title: string; value: string; indent?: number }[] = [{ title: noneTitle, value: '' }];
    for (const [root, children] of CATEGORY_TREE) {
        items.push({ title: root, value: slug(root), indent: 0 });
        for (const child of children) items.push({ title: `↳ ${child}`, value: slug(child), indent: 1 });
    }
    return items;
}

const categoryItems = computed(() => categoryItemsWith(t('transactionsPage.form.noCategory')));
const budgetCategoryItems = computed(() => categoryItemsWith(t('budgetsPage.filters.allCategories')));

/** Récurrences du formulaire d'écriture (TransactionFormModal) : « Aucune » puis les modèles actifs. */
const recurrenceItems = computed(() => [
    { title: t('transactionsPage.form.noRecurrence'), value: '' },
    { title: 'Assurance maladie', value: 'rec-lamal' },
    { title: 'Loyer', value: 'rec-loyer' },
    { title: 'Salaire', value: 'rec-salaire' }
]);

const periodeItems = computed(() => [
    { title: t('budgetsPage.filters.allPeriodes'), value: '' },
    ...BUDGET_PERIODES.map((value) => ({ title: t(`budgetsPage.periodes.${value}`), value }))
]);

const filterAccountItems = computed(() => [{ title: t('recurrencesPage.filters.allAccounts'), value: '' }, ...accountItems]);

const statusItems = computed(() => [
    { title: t('importsPage.filters.allStatuses'), value: '' },
    ...IMPORT_STATUSES.map((value) => ({ title: t(`importsPage.statuses.${value}`), value }))
]);

const importAccountItems = computed(() => [{ title: t('importsPage.filters.allAccounts'), value: '' }, ...accountItems]);

const roleItems = computed(() => [
    { title: t('tiersPage.filters.allRoles'), value: '' },
    ...TIER_ROLES.map((value) => ({ title: t(`tiersPage.roles.${value}`), value }))
]);

/* ── état des cas : valeur (v-model) et journal des événements, lus par les tests ── */

/* ── sélecteurs à recherche serveur (données de la démo : TIERSWC = Swisscom, TIERUBS = UBS, INSNESN = Nestlé) ── */

/** Banque « Mes banques » renommée (AccountForm) : nom choisi + nom officiel SIX en sous-titre. */
const UBS_RENAMED: BankChoice = {
    kind: 'tier',
    tierPublicId: 'TIERUBS',
    name: 'Mon UBS',
    bankPublicId: 'bank-00240',
    bankName: 'UBS Switzerland AG'
};

const m = reactive({
    'v-select--puces-vide': [] as string[],
    'v-select--puces-une': ['cpt-courant'] as string[],
    'v-select--puces-plusieurs': ['cpt-courant', 'cpt-epargne', 'cpt-joint', 'cpt-3a'] as string[],
    'v-select--puces-desactive': ['cpt-courant', 'cpt-joint'] as string[],
    'v-select--puces-modale': ['exp-loyer', 'exp-swisscom'] as string[],
    'v-select--libelle-vide': null as string | null,
    'v-select--libelle-valeur': 'tx-icc-1' as string | null,
    'v-select--sans-libelle': 'assessment' as string | null,
    'v-select--effacable-vide': null as string | null,
    'v-select--effacable-valeur': 'fic-decision' as string | null,
    'v-select--liste-longue': '230' as string | null,
    'v-autocomplete--vide': null as number | null,
    'v-autocomplete--valeur': SWITZERLAND_ID as number | null,
    'v-autocomplete--chargement': SWITZERLAND_ID as number | null,
    'v-autocomplete--desactive': null as number | null,
    'v-autocomplete--erreur-chargement': null as number | null,
    'app-select--vide': '' as string,
    'app-select--valeur': 'vehicule' as string,
    'app-select--desactive': 'CHF' as string,
    'app-select--erreur': '' as string,
    'app-select--aide': 'cpt-courant' as string,
    'app-select--libelle-flottant': 'debit' as string,
    'app-select--libelle-flottant-erreur': '' as string,
    'app-select--libelle-flottant-desactive': '' as string,
    'app-select--libelle-flottant-recherche': '' as string,
    'app-select--recherche': '' as string,
    'app-select--aucun-resultat': '' as string,
    'app-select--creation-budget': '' as string,
    'app-select--sans-libelle': 'CHF' as string,
    'app-select--texte-long': 'cpt-bcv-logement' as string,
    'app-select--filtre-tous': '' as string,
    'app-dropdown-filter--defaut': { periode: '', categorie: '' },
    'app-dropdown-filter--compteur': { periode: 'mensuel', categorie: 'cat-loisirs' },
    'app-dropdown-filter--icone': '' as string,
    'app-dropdown-filter--plateau': { statut: 'aValider', compte: '' },
    'app-dropdown-filter--panneau': { compte: 'cpt-courant', categorie: '', periode: '' },
    'app-choice-list--courte-tous': '' as string,
    'app-choice-list--courte-choix': 'aValider' as string,
    'app-choice-list--longue': 'banque' as string,
    'app-board-search--vide': '' as string,
    'app-board-search--valeur': 'Swisscom' as string,
    'app-board-search--telephone': '' as string,
    'app-board-search--telephone-valeur': 'Swisscom' as string,
    'tier-picker--vide': '' as string,
    'tier-picker--valeur': 'TIERSWC' as string,
    'tier-picker--erreur': '' as string,
    'tier-picker--desactive': 'TIERSWC' as string,
    'bank-picker--vide': null as BankChoice | null,
    'bank-picker--sous-titre': UBS_RENAMED as BankChoice | null,
    'bank-picker--mes-banques': null as BankChoice | null,
    'bank-picker--erreur': null as BankChoice | null,
    'bank-picker--desactive': UBS_RENAMED as BankChoice | null,
    'instrument-picker--vide': '' as string,
    'instrument-picker--valeur': 'INSNESN' as string,
    'instrument-picker--erreur': '' as string,
    'instrument-picker--desactive': 'INSNESN' as string,
    'modale--listes': {
        ouverte: false,
        depenses: ['exp-loyer'] as string[],
        categorie: '' as string,
        pays: SWITZERLAND_ID as number | null,
        tiers: '' as string
    }
});

type CaseId = keyof typeof m;

const journal = reactive<Partial<Record<CaseId, string[]>>>({});

/** Note un événement émis : `nom` ou `nom <charge JSON>`. */
function note(id: CaseId, event: string, payload?: unknown) {
    const entry = payload === undefined ? event : `${event} ${JSON.stringify(payload)}`;
    (journal[id] ??= []).push(entry);
}

function out(id: CaseId) {
    return { valeur: m[id], evenements: journal[id] ?? [] };
}

/* ── filtres (mêmes calculs que les pages) ── */

const budgetFilterCount = (filters: { periode: string; categorie: string }) => (filters.periode ? 1 : 0) + (filters.categorie ? 1 : 0);

function resetBudgetFilters(id: 'app-dropdown-filter--defaut' | 'app-dropdown-filter--compteur') {
    note(id, 'reset');
    m[id].periode = '';
    m[id].categorie = '';
}

const selectedAccountName = computed(() => accountItems.find((item) => item.value === m['app-dropdown-filter--icone'])?.title);

const statusLabel = computed(() => {
    const status = m['app-dropdown-filter--plateau'].statut;
    return status ? t(`importsPage.statuses.${status}`) : t('importsPage.filters.status');
});

const importAccountLabel = computed(
    () => accountItems.find((item) => item.value === m['app-dropdown-filter--plateau'].compte)?.title ?? t('importsPage.filters.account')
);

const panelFilterCount = computed(() => Object.values(m['app-dropdown-filter--panneau']).filter(Boolean).length);

function resetPanelFilters() {
    note('app-dropdown-filter--panneau', 'reset');
    m['app-dropdown-filter--panneau'] = { compte: '', categorie: '', periode: '' };
}

/* ── recherche de plateau ── */

type BoardSearchId =
    | 'app-board-search--vide'
    | 'app-board-search--valeur'
    | 'app-board-search--telephone'
    | 'app-board-search--telephone-valeur';

const BOARD_SEARCH_MAX = 60;

function onSearchInput(id: BoardSearchId, value: string) {
    m[id] = value;
    note(id, 'update:modelValue', value);
}

function onSearchClear(id: BoardSearchId) {
    m[id] = '';
    note(id, 'clear');
}

/* ── listes dans une vraie modale (ContractFormModal : AppModalBase, AppDialog persistante) ── */

function setModalOpen(value: boolean) {
    m['modale--listes'].ouverte = value;
    note('modale--listes', 'modale:update:modelValue', value);
}
</script>

<template>
    <!-- ── AppSelectField : multiple + puces (CalendarSourcesSettings, ContractFormModal) ── -->
    <BenchCase id="v-select--puces-vide" :width="272" :value="out('v-select--puces-vide')">
        <div class="su-page su-page--embedded">
            <div class="su-field">
                <label class="su-field__label" for="listes-puces-vide">{{ t('calendarPage.settings.sourceFilters.accounts') }}</label>
                <AppSelectField
                    id="listes-puces-vide"
                    v-model="m['v-select--puces-vide']"
                    :items="accountItems"
                    multiple
                    chips
                    closable-chips
                    :placeholder="t('calendarPage.settings.sourceFilters.allAccounts')"
                    color="primary"
                    variant="outlined"
                    hide-details
                    @update:model-value="note('v-select--puces-vide', 'update:modelValue', $event)"
                />
            </div>
        </div>
    </BenchCase>
    <BenchCase id="v-select--puces-une" :width="272" :value="out('v-select--puces-une')">
        <div class="su-page su-page--embedded">
            <div class="su-field">
                <label class="su-field__label" for="listes-puces-une">{{ t('calendarPage.settings.sourceFilters.accounts') }}</label>
                <AppSelectField
                    id="listes-puces-une"
                    v-model="m['v-select--puces-une']"
                    :items="accountItems"
                    multiple
                    chips
                    closable-chips
                    :placeholder="t('calendarPage.settings.sourceFilters.allAccounts')"
                    color="primary"
                    variant="outlined"
                    hide-details
                    @update:model-value="note('v-select--puces-une', 'update:modelValue', $event)"
                />
            </div>
        </div>
    </BenchCase>
    <BenchCase id="v-select--puces-plusieurs" :width="272" :value="out('v-select--puces-plusieurs')">
        <div class="su-page su-page--embedded">
            <div class="su-field">
                <label class="su-field__label" for="listes-puces-plusieurs">{{ t('calendarPage.settings.sourceFilters.accounts') }}</label>
                <AppSelectField
                    id="listes-puces-plusieurs"
                    v-model="m['v-select--puces-plusieurs']"
                    :items="accountItems"
                    multiple
                    chips
                    closable-chips
                    :placeholder="t('calendarPage.settings.sourceFilters.allAccounts')"
                    color="primary"
                    variant="outlined"
                    hide-details
                    @update:model-value="note('v-select--puces-plusieurs', 'update:modelValue', $event)"
                />
            </div>
        </div>
    </BenchCase>
    <BenchCase id="v-select--puces-desactive" :width="272" :value="out('v-select--puces-desactive')">
        <div class="su-page su-page--embedded">
            <div class="su-field">
                <label class="su-field__label" for="listes-puces-desactive">{{ t('calendarPage.settings.sourceFilters.accounts') }}</label>
                <AppSelectField
                    id="listes-puces-desactive"
                    v-model="m['v-select--puces-desactive']"
                    :items="accountItems"
                    multiple
                    chips
                    closable-chips
                    :placeholder="t('calendarPage.settings.sourceFilters.allAccounts')"
                    color="primary"
                    variant="outlined"
                    hide-details
                    disabled
                    @update:model-value="note('v-select--puces-desactive', 'update:modelValue', $event)"
                />
            </div>
        </div>
    </BenchCase>
    <BenchCase id="v-select--puces-modale" :width="400" :value="out('v-select--puces-modale')">
        <div class="su-modal">
            <label class="su-field__label" for="listes-puces-modale">{{ t('contractsPage.form.fields.expenses') }}</label>
            <AppSelectField
                id="listes-puces-modale"
                v-model="m['v-select--puces-modale']"
                :items="expenseItems"
                multiple
                chips
                closable-chips
                :placeholder="t('contractsPage.form.noExpense')"
                color="primary"
                variant="outlined"
                hide-details
                @update:model-value="note('v-select--puces-modale', 'update:modelValue', $event)"
            />
            <p class="text-caption mb-0 mt-1">{{ t('contractsPage.form.expensesHint') }}</p>
        </div>
    </BenchCase>

    <!-- ── AppSelectField : simple (impôts) ── -->
    <BenchCase id="v-select--libelle-vide" :width="400" :value="out('v-select--libelle-vide')">
        <div class="su-page su-page--embedded">
            <div class="tax-form__field">
                <AppSelectField
                    v-model="m['v-select--libelle-vide']"
                    :items="paymentItems"
                    :label="t('taxPage.assessments.pick')"
                    color="primary"
                    variant="outlined"
                    hide-details
                    clearable
                    @update:model-value="note('v-select--libelle-vide', 'update:modelValue', $event)"
                />
            </div>
        </div>
    </BenchCase>
    <BenchCase id="v-select--libelle-valeur" :width="400" :value="out('v-select--libelle-valeur')">
        <div class="su-page su-page--embedded">
            <div class="tax-form__field">
                <AppSelectField
                    v-model="m['v-select--libelle-valeur']"
                    :items="paymentItems"
                    :label="t('taxPage.assessments.pick')"
                    color="primary"
                    variant="outlined"
                    hide-details
                    clearable
                    @update:model-value="note('v-select--libelle-valeur', 'update:modelValue', $event)"
                />
            </div>
        </div>
    </BenchCase>
    <BenchCase id="v-select--sans-libelle" :width="560" :value="out('v-select--sans-libelle')">
        <div class="su-page su-page--embedded">
            <div class="tax-form__row">
                <label for="listes-kind-label" class="tax-form__label">{{ t('taxPage.assessments.kindLabel') }}</label>
                <div class="tax-form__field">
                    <AppSelectField
                        id="listes-kind-label"
                        v-model="m['v-select--sans-libelle']"
                        :items="kindItems"
                        color="primary"
                        variant="outlined"
                        hide-details
                        @update:model-value="note('v-select--sans-libelle', 'update:modelValue', $event)"
                    />
                </div>
            </div>
        </div>
    </BenchCase>
    <BenchCase id="v-select--effacable-vide" :width="560" :value="out('v-select--effacable-vide')">
        <div class="su-page su-page--embedded">
            <div class="tax-form__row">
                <label for="listes-file-vide" class="tax-form__label">{{ t('taxPage.assessments.fileLabel') }}</label>
                <div class="tax-form__field">
                    <AppSelectField
                        id="listes-file-vide"
                        v-model="m['v-select--effacable-vide']"
                        :items="fileItems"
                        clearable
                        color="primary"
                        variant="outlined"
                        hide-details
                        @update:model-value="note('v-select--effacable-vide', 'update:modelValue', $event)"
                    />
                </div>
            </div>
        </div>
    </BenchCase>
    <BenchCase id="v-select--effacable-valeur" :width="560" :value="out('v-select--effacable-valeur')">
        <div class="su-page su-page--embedded">
            <div class="tax-form__row">
                <label for="listes-file-valeur" class="tax-form__label">{{ t('taxPage.assessments.fileLabel') }}</label>
                <div class="tax-form__field">
                    <AppSelectField
                        id="listes-file-valeur"
                        v-model="m['v-select--effacable-valeur']"
                        :items="fileItems"
                        clearable
                        color="primary"
                        variant="outlined"
                        hide-details
                        @update:model-value="note('v-select--effacable-valeur', 'update:modelValue', $event)"
                    />
                </div>
            </div>
        </div>
    </BenchCase>
    <BenchCase id="v-select--liste-longue" :width="560" :value="out('v-select--liste-longue')">
        <div class="su-page su-page--embedded">
            <div class="tax-form__row">
                <label for="listes-deviation-line" class="tax-form__label">{{ t('taxPage.assessments.deviationLine') }}</label>
                <div class="tax-form__field">
                    <AppSelectField
                        id="listes-deviation-line"
                        v-model="m['v-select--liste-longue']"
                        :items="lineItems"
                        color="primary"
                        variant="outlined"
                        hide-details
                        @update:model-value="note('v-select--liste-longue', 'update:modelValue', $event)"
                    />
                </div>
            </div>
        </div>
    </BenchCase>

    <!-- ── AppAutocomplete : pays (AccountPersonalCard) ── -->
    <BenchCase id="v-autocomplete--vide" :width="272" :value="out('v-autocomplete--vide')">
        <div class="su-page su-page--embedded">
            <div class="su-field">
                <label class="su-field__label" for="listes-country-vide">{{ t('accounts.personal.fields.country') }}</label>
                <AppAutocomplete
                    id="listes-country-vide"
                    v-model="m['v-autocomplete--vide']"
                    :items="COUNTRIES"
                    item-title="name"
                    item-value="id"
                    color="primary"
                    variant="outlined"
                    hide-details
                    clearable
                    auto-select-first
                    :loading="false"
                    :disabled="false"
                    :no-data-text="t('accounts.personal.noCountries')"
                    @update:model-value="note('v-autocomplete--vide', 'update:modelValue', $event)"
                />
            </div>
        </div>
    </BenchCase>
    <BenchCase id="v-autocomplete--valeur" :width="272" :value="out('v-autocomplete--valeur')">
        <div class="su-page su-page--embedded">
            <div class="su-field">
                <label class="su-field__label" for="listes-country-valeur">{{ t('accounts.personal.fields.country') }}</label>
                <AppAutocomplete
                    id="listes-country-valeur"
                    v-model="m['v-autocomplete--valeur']"
                    :items="COUNTRIES"
                    item-title="name"
                    item-value="id"
                    color="primary"
                    variant="outlined"
                    hide-details
                    clearable
                    auto-select-first
                    :loading="false"
                    :disabled="false"
                    :no-data-text="t('accounts.personal.noCountries')"
                    @update:model-value="note('v-autocomplete--valeur', 'update:modelValue', $event)"
                />
            </div>
        </div>
    </BenchCase>
    <BenchCase id="v-autocomplete--chargement" :width="272" :value="out('v-autocomplete--chargement')">
        <div class="su-page su-page--embedded">
            <div class="su-field">
                <label class="su-field__label" for="listes-country-chargement">{{ t('accounts.personal.fields.country') }}</label>
                <AppAutocomplete
                    id="listes-country-chargement"
                    v-model="m['v-autocomplete--chargement']"
                    :items="COUNTRIES"
                    item-title="name"
                    item-value="id"
                    color="primary"
                    variant="outlined"
                    hide-details
                    clearable
                    auto-select-first
                    :loading="true"
                    :disabled="false"
                    :no-data-text="t('accounts.personal.noCountries')"
                    @update:model-value="note('v-autocomplete--chargement', 'update:modelValue', $event)"
                />
            </div>
        </div>
    </BenchCase>
    <BenchCase id="v-autocomplete--desactive" :width="272" :value="out('v-autocomplete--desactive')">
        <div class="su-page su-page--embedded">
            <div class="su-field">
                <label class="su-field__label" for="listes-country-desactive">{{ t('accounts.personal.fields.country') }}</label>
                <!-- liste pas encore chargée : désactivé pendant le chargement (`countriesLoading && !countries.length`) -->
                <AppAutocomplete
                    id="listes-country-desactive"
                    v-model="m['v-autocomplete--desactive']"
                    :items="NO_COUNTRIES"
                    item-title="name"
                    item-value="id"
                    color="primary"
                    variant="outlined"
                    hide-details
                    clearable
                    auto-select-first
                    :loading="true"
                    :disabled="true"
                    :no-data-text="t('accounts.personal.noCountries')"
                    @update:model-value="note('v-autocomplete--desactive', 'update:modelValue', $event)"
                />
            </div>
        </div>
    </BenchCase>
    <BenchCase id="v-autocomplete--erreur-chargement" :width="272" :value="out('v-autocomplete--erreur-chargement')">
        <div class="su-page su-page--embedded">
            <div class="su-field">
                <label class="su-field__label" for="listes-country-erreur">{{ t('accounts.personal.fields.country') }}</label>
                <!-- chargement en échec : liste vide, texte « impossible de charger » -->
                <AppAutocomplete
                    id="listes-country-erreur"
                    v-model="m['v-autocomplete--erreur-chargement']"
                    :items="NO_COUNTRIES"
                    item-title="name"
                    item-value="id"
                    color="primary"
                    variant="outlined"
                    hide-details
                    clearable
                    auto-select-first
                    :loading="false"
                    :disabled="false"
                    :no-data-text="t('accounts.personal.countriesLoadFailed')"
                    @update:model-value="note('v-autocomplete--erreur-chargement', 'update:modelValue', $event)"
                />
            </div>
        </div>
    </BenchCase>

    <!-- ── AppSelect : formulaires et filtres ── -->
    <BenchCase id="app-select--vide" :width="272" :value="out('app-select--vide')">
        <div class="su-field">
            <label class="su-field__label" for="listes-asset-type-vide">{{ t('assetsPage.form.fields.type') }}</label>
            <AppSelect
                id="listes-asset-type-vide"
                v-model="m['app-select--vide']"
                :items="assetTypeItems"
                :label="t('assetsPage.form.fields.type')"
                hide-details="auto"
                @update:model-value="note('app-select--vide', 'update:modelValue', $event)"
                @create="note('app-select--vide', 'create', $event)"
            />
        </div>
    </BenchCase>
    <BenchCase id="app-select--valeur" :width="272" :value="out('app-select--valeur')">
        <div class="su-field">
            <label class="su-field__label" for="listes-asset-type-valeur">{{ t('assetsPage.form.fields.type') }}</label>
            <AppSelect
                id="listes-asset-type-valeur"
                v-model="m['app-select--valeur']"
                :items="assetTypeItems"
                :label="t('assetsPage.form.fields.type')"
                hide-details="auto"
                @update:model-value="note('app-select--valeur', 'update:modelValue', $event)"
            />
        </div>
    </BenchCase>
    <BenchCase id="app-select--desactive" :width="272" :value="out('app-select--desactive')">
        <div class="su-field">
            <label class="su-field__label" for="listes-currency-desactive">{{ t('comptesPage.form.fields.currency') }}</label>
            <AppSelect
                id="listes-currency-desactive"
                v-model="m['app-select--desactive']"
                :items="currencyItems"
                :label="t('comptesPage.form.fields.currency')"
                hide-details="auto"
                required
                disabled
                :hint="t('comptesPage.form.currencyLockedHint')"
                persistent-hint
                @update:model-value="note('app-select--desactive', 'update:modelValue', $event)"
            />
        </div>
    </BenchCase>
    <BenchCase id="app-select--erreur" :width="272" :value="out('app-select--erreur')">
        <div class="su-field">
            <label class="su-field__label" for="listes-account-erreur">{{ t('transactionsPage.form.fields.account') }}</label>
            <AppSelect
                id="listes-account-erreur"
                v-model="m['app-select--erreur']"
                :items="accountItems"
                :label="t('transactionsPage.form.fields.account')"
                hide-details="auto"
                :error="true"
                :error-messages="t('transactionsPage.form.errors.accountRequired')"
                @update:model-value="note('app-select--erreur', 'update:modelValue', $event)"
            />
        </div>
    </BenchCase>
    <BenchCase id="app-select--aide" :width="272" :value="out('app-select--aide')">
        <div class="su-field">
            <label class="su-field__label" for="listes-reference">{{ t('calendarPage.settings.referenceAccount') }}</label>
            <AppSelect
                id="listes-reference"
                v-model="m['app-select--aide']"
                :items="accountItems"
                item-title="title"
                item-value="value"
                :label="t('calendarPage.settings.referenceAccount')"
                :hint="t('calendarPage.settings.referenceAccountHint')"
                persistent-hint
                @update:model-value="note('app-select--aide', 'update:modelValue', $event)"
            />
        </div>
    </BenchCase>
    <BenchCase id="app-select--libelle-flottant" :width="272" :value="out('app-select--libelle-flottant')">
        <AppSelect
            v-model="m['app-select--libelle-flottant']"
            :items="sensItems"
            :label="t('rulesPage.form.sens')"
            float-label
            hide-details="auto"
            @update:model-value="note('app-select--libelle-flottant', 'update:modelValue', $event)"
        />
    </BenchCase>
    <BenchCase id="app-select--libelle-flottant-erreur" :width="272" :value="out('app-select--libelle-flottant-erreur')">
        <!-- ImportMappingPanel : colonne obligatoire non associée, libellé flottant en rouge -->
        <AppSelect
            v-model="m['app-select--libelle-flottant-erreur']"
            :items="columnItems"
            :label="`${t('importsPage.fields.operationDate')} *`"
            float-label
            hide-details="auto"
            :error="true"
            :error-messages="t('importsPage.mapping.errors.operationDateRequired')"
            @update:model-value="note('app-select--libelle-flottant-erreur', 'update:modelValue', $event)"
        />
    </BenchCase>
    <BenchCase id="app-select--libelle-flottant-desactive" :width="272" :value="out('app-select--libelle-flottant-desactive')">
        <!-- ImportUploadModal : moyen de paiement inactif tant qu'aucun compte n'est choisi -->
        <AppSelect
            v-model="m['app-select--libelle-flottant-desactive']"
            :items="importPaymentMethodItems"
            :label="t('importsPage.upload.paymentMethod')"
            disabled
            :hint="t('importsPage.upload.paymentMethodHint')"
            persistent-hint
            float-label
            searchable
            :search-placeholder="t('importsPage.lines.edit.paymentMethodSearch')"
            @update:model-value="note('app-select--libelle-flottant-desactive', 'update:modelValue', $event)"
        />
    </BenchCase>
    <BenchCase id="app-select--libelle-flottant-recherche" :width="272" :value="out('app-select--libelle-flottant-recherche')">
        <!-- ImportMappingPanel : « Appliquer un modèle », sans entrée vide : le texte d'aide de la recherche s'affiche -->
        <AppSelect
            :model-value="m['app-select--libelle-flottant-recherche']"
            :items="templateItems"
            :label="t('importsPage.mapping.applyTemplate')"
            float-label
            hide-details
            searchable
            :search-placeholder="t('importsPage.upload.templateSearch')"
            @update:model-value="
                m['app-select--libelle-flottant-recherche'] = '';
                note('app-select--libelle-flottant-recherche', 'update:modelValue', $event);
            "
        />
    </BenchCase>
    <BenchCase id="app-select--recherche" :width="272" :value="out('app-select--recherche')">
        <div class="su-field">
            <label class="su-field__label" for="listes-category">{{ t('transactionsPage.form.fields.category') }}</label>
            <AppSelect
                id="listes-category"
                v-model="m['app-select--recherche']"
                :items="categoryItems"
                :label="t('transactionsPage.form.fields.category')"
                hide-details="auto"
                searchable
                :search-placeholder="t('transactionsPage.form.categorySearchPlaceholder')"
                :no-results-label="t('transactionsPage.form.categoryNoResults')"
                :create-label="t('transactionsPage.form.categoryCreateNew')"
                :create-named-label="t('transactionsPage.form.categoryCreate', { name: '{name}' })"
                @update:model-value="note('app-select--recherche', 'update:modelValue', $event)"
                @create="note('app-select--recherche', 'create', $event)"
            />
        </div>
    </BenchCase>
    <BenchCase id="app-select--aucun-resultat" :width="272" :value="out('app-select--aucun-resultat')">
        <div class="su-field">
            <label class="su-field__label" for="listes-recurrence">{{ t('transactionsPage.form.fields.recurrence') }}</label>
            <AppSelect
                id="listes-recurrence"
                v-model="m['app-select--aucun-resultat']"
                :items="recurrenceItems"
                :label="t('transactionsPage.form.fields.recurrence')"
                hide-details="auto"
                searchable
                :search-placeholder="t('transactionsPage.form.recurrenceSearchPlaceholder')"
                :no-results-label="t('transactionsPage.form.recurrenceNoResults')"
                @update:model-value="note('app-select--aucun-resultat', 'update:modelValue', $event)"
            />
        </div>
    </BenchCase>
    <BenchCase id="app-select--creation-budget" :width="272" :value="out('app-select--creation-budget')">
        <div class="su-field">
            <label class="su-field__label" for="listes-budget-category">{{ t('budgetsPage.form.fields.category') }}</label>
            <!-- BudgetForm : `create-named-label` sans paramètre `name` (le libellé n'a plus de « {name} ») -->
            <AppSelect
                id="listes-budget-category"
                v-model="m['app-select--creation-budget']"
                :items="budgetCategoryItems"
                :label="t('budgetsPage.form.fields.category')"
                searchable
                hide-details="auto"
                :create-label="t('budgetsPage.form.createCategory')"
                :create-named-label="t('budgetsPage.form.createCategoryNamed')"
                @update:model-value="note('app-select--creation-budget', 'update:modelValue', $event)"
                @create="note('app-select--creation-budget', 'create', $event)"
            />
        </div>
    </BenchCase>
    <BenchCase id="app-select--sans-libelle" :width="272" :value="out('app-select--sans-libelle')">
        <div class="su-field">
            <label class="su-field__label" for="listes-projection-currency">{{ t('assetsPage.form.fields.currency') }}</label>
            <AppSelect
                id="listes-projection-currency"
                v-model="m['app-select--sans-libelle']"
                :items="currencyItems"
                hide-details
                @update:model-value="note('app-select--sans-libelle', 'update:modelValue', $event)"
            />
        </div>
    </BenchCase>
    <BenchCase id="app-select--texte-long" :width="272" :value="out('app-select--texte-long')">
        <div class="su-field">
            <label class="su-field__label" for="listes-account-long">{{ t('transactionsPage.form.fields.account') }}</label>
            <AppSelect
                id="listes-account-long"
                v-model="m['app-select--texte-long']"
                :items="longAccountItems"
                :label="t('transactionsPage.form.fields.account')"
                hide-details="auto"
                @update:model-value="note('app-select--texte-long', 'update:modelValue', $event)"
            />
        </div>
    </BenchCase>
    <BenchCase id="app-select--filtre-tous" :width="272" :value="out('app-select--filtre-tous')">
        <div class="pa-3 d-flex flex-column ga-3">
            <AppSelect
                v-model="m['app-select--filtre-tous']"
                :items="filterAccountItems"
                :label="t('recurrencesPage.filters.account')"
                hide-details
                @update:model-value="note('app-select--filtre-tous', 'update:modelValue', $event)"
            />
        </div>
    </BenchCase>

    <!-- ── AppDropdownFilter : barre d'outils, plateau, panneau du bas ── -->
    <BenchCase id="app-dropdown-filter--defaut" :width="360" :value="out('app-dropdown-filter--defaut')">
        <div class="su-toolbar__actions">
            <AppDropdownFilter
                :label="t('budgetsPage.actions.filter')"
                :min-width="280"
                :count="budgetFilterCount(m['app-dropdown-filter--defaut'])"
                :reset-disabled="!m['app-dropdown-filter--defaut'].periode && !m['app-dropdown-filter--defaut'].categorie"
                @reset="resetBudgetFilters('app-dropdown-filter--defaut')"
            >
                <div class="pa-3 d-flex flex-column ga-3">
                    <AppSelect
                        v-model="m['app-dropdown-filter--defaut'].periode"
                        :items="periodeItems"
                        :label="t('budgetsPage.filters.periode')"
                        hide-details
                        @update:model-value="note('app-dropdown-filter--defaut', 'update:periode', $event)"
                    />
                    <AppSelect
                        v-model="m['app-dropdown-filter--defaut'].categorie"
                        :items="budgetCategoryItems"
                        :label="t('budgetsPage.filters.category')"
                        searchable
                        hide-details
                        @update:model-value="note('app-dropdown-filter--defaut', 'update:categorie', $event)"
                    />
                </div>
            </AppDropdownFilter>
        </div>
    </BenchCase>
    <BenchCase id="app-dropdown-filter--compteur" :width="360" :value="out('app-dropdown-filter--compteur')">
        <div class="su-toolbar__actions">
            <AppDropdownFilter
                :label="t('budgetsPage.actions.filter')"
                :min-width="280"
                :count="budgetFilterCount(m['app-dropdown-filter--compteur'])"
                :reset-disabled="!m['app-dropdown-filter--compteur'].periode && !m['app-dropdown-filter--compteur'].categorie"
                @reset="resetBudgetFilters('app-dropdown-filter--compteur')"
            >
                <div class="pa-3 d-flex flex-column ga-3">
                    <AppSelect
                        v-model="m['app-dropdown-filter--compteur'].periode"
                        :items="periodeItems"
                        :label="t('budgetsPage.filters.periode')"
                        hide-details
                        @update:model-value="note('app-dropdown-filter--compteur', 'update:periode', $event)"
                    />
                    <AppSelect
                        v-model="m['app-dropdown-filter--compteur'].categorie"
                        :items="budgetCategoryItems"
                        :label="t('budgetsPage.filters.category')"
                        searchable
                        hide-details
                        @update:model-value="note('app-dropdown-filter--compteur', 'update:categorie', $event)"
                    />
                </div>
            </AppDropdownFilter>
        </div>
    </BenchCase>
    <BenchCase id="app-dropdown-filter--icone" :width="360" :value="out('app-dropdown-filter--icone')">
        <div class="su-toolbar__actions">
            <AppDropdownFilter
                :label="selectedAccountName || t('recurrencesPage.filters.account')"
                :icon="BuildingBankIcon"
                :min-width="260"
                :count="m['app-dropdown-filter--icone'] ? 1 : 0"
                :reset-disabled="!m['app-dropdown-filter--icone']"
                close-on-content-click
                @reset="
                    note('app-dropdown-filter--icone', 'reset');
                    m['app-dropdown-filter--icone'] = '';
                "
            >
                <AppChoiceList
                    v-model="m['app-dropdown-filter--icone']"
                    :items="filterAccountItems"
                    :label="t('recurrencesPage.filters.account')"
                    @update:model-value="note('app-dropdown-filter--icone', 'update:modelValue', $event)"
                />
            </AppDropdownFilter>
        </div>
    </BenchCase>
    <BenchCase id="app-dropdown-filter--plateau" :width="560" :value="out('app-dropdown-filter--plateau')">
        <AppBoard>
            <template #filters>
                <AppDropdownFilter
                    :label="statusLabel"
                    :min-width="240"
                    :count="m['app-dropdown-filter--plateau'].statut ? 1 : 0"
                    :reset-disabled="!m['app-dropdown-filter--plateau'].statut"
                    close-on-content-click
                    @reset="
                        note('app-dropdown-filter--plateau', 'reset:statut');
                        m['app-dropdown-filter--plateau'].statut = '';
                    "
                >
                    <AppChoiceList
                        v-model="m['app-dropdown-filter--plateau'].statut"
                        :items="statusItems"
                        :label="t('importsPage.filters.status')"
                        @update:model-value="note('app-dropdown-filter--plateau', 'update:statut', $event)"
                    />
                </AppDropdownFilter>
                <AppDropdownFilter
                    :label="importAccountLabel"
                    :min-width="260"
                    :count="m['app-dropdown-filter--plateau'].compte ? 1 : 0"
                    :reset-disabled="!m['app-dropdown-filter--plateau'].compte"
                    close-on-content-click
                    @reset="
                        note('app-dropdown-filter--plateau', 'reset:compte');
                        m['app-dropdown-filter--plateau'].compte = '';
                    "
                >
                    <AppChoiceList
                        v-model="m['app-dropdown-filter--plateau'].compte"
                        :items="importAccountItems"
                        :label="t('importsPage.filters.account')"
                        @update:model-value="note('app-dropdown-filter--plateau', 'update:compte', $event)"
                    />
                </AppDropdownFilter>
            </template>
        </AppBoard>
    </BenchCase>
    <BenchCase id="app-dropdown-filter--panneau" :width="272" :value="out('app-dropdown-filter--panneau')">
        <div class="su-toolbar__actions">
            <AppDropdownFilter
                :label="t('common.filters')"
                :min-width="520"
                :count="panelFilterCount"
                :reset-disabled="!panelFilterCount"
                mobile-sheet
                @reset="resetPanelFilters"
            >
                <div class="pa-3 d-flex flex-column ga-3">
                    <AppSelect
                        v-model="m['app-dropdown-filter--panneau'].compte"
                        :items="filterAccountItems"
                        :label="t('recurrencesPage.filters.account')"
                        hide-details
                        @update:model-value="note('app-dropdown-filter--panneau', 'update:compte', $event)"
                    />
                    <AppSelect
                        v-model="m['app-dropdown-filter--panneau'].categorie"
                        :items="budgetCategoryItems"
                        :label="t('budgetsPage.filters.category')"
                        searchable
                        hide-details
                        @update:model-value="note('app-dropdown-filter--panneau', 'update:categorie', $event)"
                    />
                    <AppSelect
                        v-model="m['app-dropdown-filter--panneau'].periode"
                        :items="periodeItems"
                        :label="t('budgetsPage.filters.periode')"
                        hide-details
                        @update:model-value="note('app-dropdown-filter--panneau', 'update:periode', $event)"
                    />
                </div>
            </AppDropdownFilter>
        </div>
    </BenchCase>

    <!-- ── AppChoiceList : liste de choix d'un menu de filtre ── -->
    <BenchCase id="app-choice-list--courte-tous" :width="272" :value="out('app-choice-list--courte-tous')">
        <AppChoiceList
            v-model="m['app-choice-list--courte-tous']"
            :items="statusItems"
            :label="t('importsPage.filters.status')"
            @update:model-value="note('app-choice-list--courte-tous', 'update:modelValue', $event)"
        />
    </BenchCase>
    <BenchCase id="app-choice-list--courte-choix" :width="272" :value="out('app-choice-list--courte-choix')">
        <AppChoiceList
            v-model="m['app-choice-list--courte-choix']"
            :items="statusItems"
            :label="t('importsPage.filters.status')"
            @update:model-value="note('app-choice-list--courte-choix', 'update:modelValue', $event)"
        />
    </BenchCase>
    <BenchCase id="app-choice-list--longue" :width="272" :value="out('app-choice-list--longue')">
        <AppChoiceList
            v-model="m['app-choice-list--longue']"
            :items="roleItems"
            :label="t('tiersPage.filters.role')"
            @update:model-value="note('app-choice-list--longue', 'update:modelValue', $event)"
        />
    </BenchCase>

    <!-- ── AppBoardSearch : champ complet (≥ 1200 px), icône + popover en dessous ── -->
    <BenchCase id="app-board-search--vide" :width="560" :value="out('app-board-search--vide')">
        <AppBoard>
            <template #bar>
                <AppBoardSearch
                    :model-value="m['app-board-search--vide']"
                    :maxlength="BOARD_SEARCH_MAX"
                    :placeholder="t('contractsPage.searchPlaceholder')"
                    :search-label="t('contractsPage.actions.search')"
                    :clear-label="t('contractsPage.actions.clearSearch')"
                    @update:model-value="onSearchInput('app-board-search--vide', $event)"
                    @clear="onSearchClear('app-board-search--vide')"
                />
            </template>
        </AppBoard>
    </BenchCase>
    <BenchCase id="app-board-search--valeur" :width="560" :value="out('app-board-search--valeur')">
        <AppBoard>
            <template #bar>
                <AppBoardSearch
                    :model-value="m['app-board-search--valeur']"
                    :maxlength="BOARD_SEARCH_MAX"
                    :placeholder="t('contractsPage.searchPlaceholder')"
                    :search-label="t('contractsPage.actions.search')"
                    :clear-label="t('contractsPage.actions.clearSearch')"
                    @update:model-value="onSearchInput('app-board-search--valeur', $event)"
                    @clear="onSearchClear('app-board-search--valeur')"
                />
            </template>
        </AppBoard>
    </BenchCase>
    <BenchCase id="app-board-search--telephone" :width="272" :value="out('app-board-search--telephone')">
        <AppBoard>
            <template #bar>
                <AppBoardSearch
                    :model-value="m['app-board-search--telephone']"
                    :maxlength="BOARD_SEARCH_MAX"
                    :placeholder="t('tiersPage.searchPlaceholder')"
                    :search-label="t('tiersPage.actions.search')"
                    :clear-label="t('tiersPage.actions.clearSearch')"
                    @update:model-value="onSearchInput('app-board-search--telephone', $event)"
                    @clear="onSearchClear('app-board-search--telephone')"
                />
            </template>
        </AppBoard>
    </BenchCase>
    <BenchCase id="app-board-search--telephone-valeur" :width="272" :value="out('app-board-search--telephone-valeur')">
        <AppBoard>
            <template #bar>
                <AppBoardSearch
                    :model-value="m['app-board-search--telephone-valeur']"
                    :maxlength="BOARD_SEARCH_MAX"
                    :placeholder="t('tiersPage.searchPlaceholder')"
                    :search-label="t('tiersPage.actions.search')"
                    :clear-label="t('tiersPage.actions.clearSearch')"
                    @update:model-value="onSearchInput('app-board-search--telephone-valeur', $event)"
                    @clear="onSearchClear('app-board-search--telephone-valeur')"
                />
            </template>
        </AppBoard>
    </BenchCase>

    <!-- ── TierPicker : contrepartie (ContractFormModal, VehicleMaintenanceFormModal, RuleFormModal…) ── -->
    <BenchCase id="tier-picker--vide" :width="272" :value="out('tier-picker--vide')">
        <div class="su-field">
            <label class="su-field__label" for="listes-tier-vide">{{ t('contractsPage.form.fields.tier') }}</label>
            <TierPicker
                id="listes-tier-vide"
                v-model="m['tier-picker--vide']"
                :label="t('contractsPage.form.fields.tier')"
                :none-label="t('contractsPage.form.noTier')"
                hide-details="auto"
                @update:model-value="note('tier-picker--vide', 'update:modelValue', $event)"
            />
        </div>
    </BenchCase>
    <BenchCase id="tier-picker--valeur" :width="272" :value="out('tier-picker--valeur')">
        <div class="su-field">
            <label class="su-field__label" for="listes-tier-valeur">{{ t('assetsPage.maintenances.fields.garage') }}</label>
            <TierPicker
                id="listes-tier-valeur"
                v-model="m['tier-picker--valeur']"
                :label="t('assetsPage.maintenances.fields.garage')"
                :none-label="t('assetsPage.maintenances.noGarage')"
                fallback-label="Swisscom"
                hide-details="auto"
                @update:model-value="note('tier-picker--valeur', 'update:modelValue', $event)"
            />
        </div>
    </BenchCase>
    <BenchCase id="tier-picker--erreur" :width="272" :value="out('tier-picker--erreur')">
        <div class="su-field">
            <label class="su-field__label" for="listes-tier-erreur">{{ t('assetsPage.maintenances.fields.garage') }}</label>
            <TierPicker
                id="listes-tier-erreur"
                v-model="m['tier-picker--erreur']"
                :label="t('assetsPage.maintenances.fields.garage')"
                :none-label="t('assetsPage.maintenances.noGarage')"
                hide-details="auto"
                error
                :error-messages="t('auth.login.errors.required')"
                @update:model-value="note('tier-picker--erreur', 'update:modelValue', $event)"
            />
        </div>
    </BenchCase>
    <BenchCase id="tier-picker--desactive" :width="272" :value="out('tier-picker--desactive')">
        <div class="su-field">
            <label class="su-field__label" for="listes-tier-desactive">{{ t('contractsPage.form.fields.tier') }}</label>
            <TierPicker
                id="listes-tier-desactive"
                v-model="m['tier-picker--desactive']"
                :label="t('contractsPage.form.fields.tier')"
                fallback-label="Swisscom"
                hide-details="auto"
                disabled
                @update:model-value="note('tier-picker--desactive', 'update:modelValue', $event)"
            />
        </div>
    </BenchCase>

    <!-- ── BankPicker : banque (AccountForm, ImportTemplateFormModal, FamilySharedResources) ── -->
    <BenchCase id="bank-picker--vide" :width="272" :value="out('bank-picker--vide')">
        <div class="su-field">
            <label class="su-field__label" for="listes-bank-vide">{{ t('comptesPage.form.fields.bank') }}</label>
            <BankPicker
                id="listes-bank-vide"
                v-model="m['bank-picker--vide']"
                :label="t('comptesPage.form.fields.bank')"
                :none-label="t('comptesPage.form.noBank')"
                :placeholder="t('comptesPage.form.bankPlaceholder')"
                @update:model-value="note('bank-picker--vide', 'update:modelValue', $event)"
            />
        </div>
    </BenchCase>
    <BenchCase id="bank-picker--sous-titre" :width="272" :value="out('bank-picker--sous-titre')">
        <div class="su-field">
            <label class="su-field__label" for="listes-bank-sous-titre">{{ t('comptesPage.form.fields.bank') }}</label>
            <BankPicker
                id="listes-bank-sous-titre"
                v-model="m['bank-picker--sous-titre']"
                :label="t('comptesPage.form.fields.bank')"
                :none-label="t('comptesPage.form.noBank')"
                :placeholder="t('comptesPage.form.bankPlaceholder')"
                @update:model-value="note('bank-picker--sous-titre', 'update:modelValue', $event)"
            />
        </div>
    </BenchCase>
    <BenchCase id="bank-picker--mes-banques" :width="272" :value="out('bank-picker--mes-banques')">
        <BankPicker
            v-model="m['bank-picker--mes-banques']"
            :label="t('importsPage.templateForm.fields.bank')"
            :show-registry="false"
            :none-label="t('importsPage.templateForm.noBank')"
            :hint="t('importsPage.templateForm.bankHint')"
            persistent-hint
            hide-details="auto"
            @update:model-value="note('bank-picker--mes-banques', 'update:modelValue', $event)"
        />
    </BenchCase>
    <BenchCase id="bank-picker--erreur" :width="272" :value="out('bank-picker--erreur')">
        <div class="su-field">
            <label class="su-field__label" for="listes-bank-erreur">{{ t('comptesPage.form.fields.bank') }}</label>
            <BankPicker
                id="listes-bank-erreur"
                v-model="m['bank-picker--erreur']"
                :label="t('comptesPage.form.fields.bank')"
                :allow-none="false"
                :none-label="t('comptesPage.form.noBank')"
                :placeholder="t('comptesPage.form.bankPlaceholder')"
                :error-messages="t('comptesPage.form.errors.bankRequired')"
                :hint="t('comptesPage.form.bankRequiredHint')"
                @update:model-value="note('bank-picker--erreur', 'update:modelValue', $event)"
            />
        </div>
    </BenchCase>
    <BenchCase id="bank-picker--desactive" :width="272" :value="out('bank-picker--desactive')">
        <BankPicker
            v-model="m['bank-picker--desactive']"
            :label="t('familyPage.shared.bank')"
            :show-my-banks="false"
            :allow-none="false"
            hide-details
            disabled
            @update:model-value="note('bank-picker--desactive', 'update:modelValue', $event)"
        />
    </BenchCase>

    <!-- ── InstrumentPicker : instrument d'une opération (OperationFormModal) ── -->
    <BenchCase id="instrument-picker--vide" :width="272" :value="out('instrument-picker--vide')">
        <div class="su-field">
            <label class="su-field__label" for="listes-instrument-vide">{{ t('investmentsPage.operationForm.fields.instrument') }}</label>
            <InstrumentPicker
                id="listes-instrument-vide"
                v-model="m['instrument-picker--vide']"
                :label="t('investmentsPage.operationForm.fields.instrument')"
                default-currency="CHF"
                @update:model-value="note('instrument-picker--vide', 'update:modelValue', $event)"
                @created="note('instrument-picker--vide', 'created', $event.publicId)"
            />
        </div>
    </BenchCase>
    <BenchCase id="instrument-picker--valeur" :width="272" :value="out('instrument-picker--valeur')">
        <div class="su-field">
            <label class="su-field__label" for="listes-instrument-valeur">{{ t('investmentsPage.operationForm.fields.instrument') }}</label>
            <InstrumentPicker
                id="listes-instrument-valeur"
                v-model="m['instrument-picker--valeur']"
                :label="t('investmentsPage.operationForm.fields.instrument')"
                fallback-label="NESN · Nestlé"
                default-currency="CHF"
                @update:model-value="note('instrument-picker--valeur', 'update:modelValue', $event)"
                @created="note('instrument-picker--valeur', 'created', $event.publicId)"
            />
        </div>
    </BenchCase>
    <BenchCase id="instrument-picker--erreur" :width="272" :value="out('instrument-picker--erreur')">
        <div class="su-field">
            <label class="su-field__label" for="listes-instrument-erreur">{{ t('investmentsPage.operationForm.fields.instrument') }}</label>
            <InstrumentPicker
                id="listes-instrument-erreur"
                v-model="m['instrument-picker--erreur']"
                :label="t('investmentsPage.operationForm.fields.instrument')"
                :error-messages="t('investmentsPage.errors.instrumentRequired')"
                default-currency="CHF"
                @update:model-value="note('instrument-picker--erreur', 'update:modelValue', $event)"
            />
        </div>
    </BenchCase>
    <BenchCase id="instrument-picker--desactive" :width="272" :value="out('instrument-picker--desactive')">
        <div class="su-field">
            <label class="su-field__label" for="listes-instrument-desactive">{{
                t('investmentsPage.operationForm.fields.instrument')
            }}</label>
            <InstrumentPicker
                id="listes-instrument-desactive"
                v-model="m['instrument-picker--desactive']"
                :label="t('investmentsPage.operationForm.fields.instrument')"
                fallback-label="NESN · Nestlé"
                disabled
                @update:model-value="note('instrument-picker--desactive', 'update:modelValue', $event)"
            />
        </div>
    </BenchCase>

    <!-- ── listes dans une vraie modale (AppModalBase → AppDialog persistante, plein écran sur téléphone) ── -->
    <BenchCase id="modale--listes" :width="272" :value="out('modale--listes')">
        <button type="button" class="su-btn su-btn--ink" @click="setModalOpen(true)">{{ t('contractsPage.form.createTitle') }}</button>
        <AppModalBase
            :model-value="m['modale--listes'].ouverte"
            :title="t('contractsPage.form.createTitle')"
            :subtitle="t('contractsPage.form.subtitle')"
            :max-width="640"
            :height="820"
            scrollable
            mobile-layout="fullscreen"
            @update:model-value="setModalOpen"
        >
            <div class="su-field">
                <label class="su-field__label" for="listes-modale-depenses">{{ t('contractsPage.form.fields.expenses') }}</label>
                <AppSelectField
                    id="listes-modale-depenses"
                    v-model="m['modale--listes'].depenses"
                    :items="expenseItems"
                    multiple
                    chips
                    closable-chips
                    :placeholder="t('contractsPage.form.noExpense')"
                    color="primary"
                    variant="outlined"
                    hide-details
                    @update:model-value="note('modale--listes', 'depenses', $event)"
                />
                <p class="text-caption mb-0 mt-1">{{ t('contractsPage.form.expensesHint') }}</p>
            </div>
            <div class="su-field mt-4">
                <label class="su-field__label" for="listes-modale-categorie">{{ t('transactionsPage.form.fields.category') }}</label>
                <AppSelect
                    id="listes-modale-categorie"
                    v-model="m['modale--listes'].categorie"
                    :items="categoryItems"
                    :label="t('transactionsPage.form.fields.category')"
                    hide-details="auto"
                    searchable
                    :search-placeholder="t('transactionsPage.form.categorySearchPlaceholder')"
                    :no-results-label="t('transactionsPage.form.categoryNoResults')"
                    @update:model-value="note('modale--listes', 'categorie', $event)"
                />
            </div>
            <div class="su-field mt-4">
                <label class="su-field__label" for="listes-modale-pays">{{ t('accounts.personal.fields.country') }}</label>
                <AppAutocomplete
                    id="listes-modale-pays"
                    v-model="m['modale--listes'].pays"
                    :items="COUNTRIES"
                    item-title="name"
                    item-value="id"
                    color="primary"
                    variant="outlined"
                    hide-details
                    clearable
                    auto-select-first
                    :no-data-text="t('accounts.personal.noCountries')"
                    @update:model-value="note('modale--listes', 'pays', $event)"
                />
            </div>
            <div class="su-field mt-4">
                <label class="su-field__label" for="listes-modale-tiers">{{ t('contractsPage.form.fields.tier') }}</label>
                <TierPicker
                    id="listes-modale-tiers"
                    v-model="m['modale--listes'].tiers"
                    :label="t('contractsPage.form.fields.tier')"
                    :none-label="t('contractsPage.form.noTier')"
                    hide-details="auto"
                    @update:model-value="note('modale--listes', 'tiers', $event)"
                />
            </div>
            <template #footer="{ close }">
                <button type="button" class="su-btn" @click="close">{{ t('common.cancel') }}</button>
            </template>
        </AppModalBase>
    </BenchCase>
</template>
