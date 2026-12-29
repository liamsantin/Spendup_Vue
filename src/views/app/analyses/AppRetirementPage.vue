<script setup lang="ts">
/**
 * Page « Simulateur retraite » : compare les rentes AVS, LPP et 3a projetées à l'âge de référence au train de vie actuel.
 * Sans rente ni capital projetés du certificat, l'avoir LPP actuel est projeté au minimum légal suisse avec le salaire.
 * Le calcul est fait par l’API (`POST /api/retirement/simulate`) à chaque modification ; la saisie peut être enregistrée (un
 * profil par utilisateur). Estimation sans valeur légale : les caisses AVS et LPP font foi.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AppPageShell from '@/components/shared/page-shell/AppPageShell.vue';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import { formatAccountBalance } from '@/features/accounts/format';
import type { Currency } from '@/features/accounts/types';
import { DASHBOARD_MASKED_AMOUNT } from '@/features/dashboard/format';
import { legalParametersApi as legalApi } from '@/features/aids/api';
import { retirementApi } from '@/features/retirement/api';
import { retirementInputIssue } from '@/features/retirement/calculator';
import {
    RETIREMENT_DEFAULT_SPREAD_YEARS,
    RETIREMENT_GENDERS,
    type RetirementGender,
    type RetirementInput,
    type RetirementResult
} from '@/features/retirement/types';
import { parseTaxAmount } from '@/features/tax/format';
import { useUserSettingsStore } from '@/features/user-settings/stores/user-settings-store';
import { getErrorMessage } from '@/utils/errors/app-error';
import { vAnnounce } from '@/app/a11y/announcer';
import DocumentReadButton from '@/features/ocr/components/DocumentReadButton.vue';
import DocumentCapture from '@/features/ocr/components/DocumentCapture.vue';
import ReadValueHint from '@/features/ocr/components/ReadValueHint.vue';
import { useDocumentReading } from '@/features/ocr/useDocumentReading';
import { documentLines, readDocument } from '@/features/ocr/document';
import { readPensionText } from '@/features/ocr/readers/pension';
import { readSalaryCertificateText } from '@/features/ocr/readers/salary-certificate';
import { applyPensionReading, pensionProposalValues, type RetirementDocument } from '@/features/retirement/document-reading';
import ExchangeToolShareButton from '@/features/exchanges/components/ExchangeToolShareButton.vue';
import { clampToolLines } from '@/features/exchanges/format';
import type { ExchangeToolLine } from '@/features/exchanges/types';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';
import GlossaryTip from '@/features/glossary/components/GlossaryTip.vue';

const { t, locale } = useI18n();
const settings = useUserSettingsStore();

const birthYearText = ref('');
const gender = ref<RetirementGender>('male');
const avsText = ref('');
/** Ce que donne le certificat LPP : rente projetée, capital projeté, ou seulement l'avoir actuel (projeté par l'application). */
const lppMode = ref<'pension' | 'capital' | 'current'>('pension');
const salaryText = ref('');
const lppPensionText = ref('');
const lppCapitalText = ref('');
const lppRateText = ref('');
const lppRatePlaceholder = ref('');
const pillar3aText = ref('');
const pillar3aContributionText = ref('');
const pillar3aReturnText = ref('');
const inflationText = ref('');
/** Solde des comptes 3a, connu s'il y en a au moins un en CHF. */
const pillar3aBalance = ref<{ total: number; accountCount: number; otherCurrencyCount: number } | null>(null);
/** Durée de consommation du 3a proposée : celle des réglages (`pillar3aSpreadYears`). */
const spreadText = ref(String(settings.current.pillar3aSpreadYears ?? RETIREMENT_DEFAULT_SPREAD_YEARS));
const expensesText = ref('');
const returnText = ref('');

const result = ref<RetirementResult | null>(null);
const apiError = ref<string | null>(null);
const hasProfile = ref(false);
const busy = ref(false);
const confirmingDelete = ref(false);
const message = ref<{ kind: 'ok' | 'error'; text: string } | null>(null);

const hide = computed(() => settings.current.hideSensitiveAmounts);

// --- Lecture d'un certificat LPP, d'une attestation 3a ou d'une estimation AVS (lot 4) : sur l'appareil seulement.
const pensionInput = ref<HTMLInputElement | null>(null);
const pensionReading = useDocumentReading<File, RetirementDocument>(async (file, signal) => {
    const lines = documentLines(await readDocument(file, { locale: locale.value, signal }));
    const pension = readPensionText(lines);
    if (pension) return pension;
    const gross = readSalaryCertificateText(lines)?.boxes['8'];
    return gross ? { kind: 'salary', annualSalary: gross } : null;
});

function onPensionPicked(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) void pensionReading.read(file);
}

const pensionProposal = computed(() => {
    const found = pensionReading.result.value;
    if (!found) return null;
    const values = pensionProposalValues(found)
        .map((v) => t(`retirement.read.values.${v.key}`, { amount: money(v.amount) }))
        .join(' · ');
    return t('retirement.read.found', { document: t(`retirement.read.kinds.${found.kind}`), values });
});

function applyPension() {
    const found = pensionReading.result.value;
    if (!found) return;
    const next = applyPensionReading(
        {
            avs: avsText.value,
            lppMode: lppMode.value,
            lppPension: lppPensionText.value,
            lppCapital: lppCapitalText.value,
            lppRate: lppRateText.value,
            pillar3a: pillar3aText.value,
            salary: salaryText.value
        },
        found
    );
    avsText.value = next.avs;
    lppMode.value = next.lppMode;
    lppPensionText.value = next.lppPension;
    lppCapitalText.value = next.lppCapital;
    lppRateText.value = next.lppRate;
    pillar3aText.value = next.pillar3a;
    salaryText.value = next.salary;
    pensionReading.clear();
}
const currency = computed<Currency>(() => (result.value?.currency ?? settings.current.defaultCurrency) as Currency);

/** Champ vide = 0, valeur illisible = NaN (refusée par la validation). */
function amountOf(text: string): number {
    if (text.trim() === '') return 0;
    return parseTaxAmount(text) ?? Number.NaN;
}

const input = computed<RetirementInput>(() => ({
    birthYear: birthYearText.value.trim() === '' ? 0 : Number(birthYearText.value),
    gender: gender.value,
    avsMonthlyPension: amountOf(avsText.value),
    lppAnnualPension: lppMode.value === 'pension' ? amountOf(lppPensionText.value) : 0,
    lppCapital: lppMode.value === 'pension' ? 0 : amountOf(lppCapitalText.value),
    lppConversionRatePercent: lppMode.value === 'pension' ? 0 : amountOf(lppRateText.value),
    pillar3aCapital: amountOf(pillar3aText.value),
    pillar3aSpreadYears: spreadText.value.trim() === '' ? null : Number(spreadText.value),
    monthlyExpensesOverride: expensesText.value.trim() === '' ? null : amountOf(expensesText.value),
    expectedReturnPercent: amountOf(returnText.value),
    annualSalary: amountOf(salaryText.value),
    pillar3aAnnualContribution: amountOf(pillar3aContributionText.value),
    pillar3aReturnPercent: amountOf(pillar3aReturnText.value),
    inflationPercent: amountOf(inflationText.value),
    lppCapitalIsCurrent: lppMode.value === 'current'
}));

const untouched = computed(() => birthYearText.value.trim() === '');
const hasIssue = computed(() => !untouched.value && retirementInputIssue(input.value, new Date()) !== null);

const genderItems = computed(() => RETIREMENT_GENDERS.map((value) => ({ title: t(`retirement.gender.${value}`), value })));
const lppModeItems = computed(() => [
    { title: t('retirement.lppMode.pension'), value: 'pension' },
    { title: t('retirement.lppMode.capital'), value: 'capital' },
    { title: t('retirement.lppMode.current'), value: 'current' }
]);

function money(amount: number): string {
    if (hide.value) return DASHBOARD_MASKED_AMOUNT;
    return formatAccountBalance(amount, currency.value, locale.value);
}

const asText = (value: number): string => (value === 0 ? '' : String(value));

function applyInput(i: RetirementInput) {
    birthYearText.value = String(i.birthYear);
    gender.value = i.gender;
    avsText.value = asText(i.avsMonthlyPension);
    salaryText.value = asText(i.annualSalary);
    if (i.lppCapitalIsCurrent || (i.lppAnnualPension === 0 && i.lppCapital > 0)) {
        lppMode.value = i.lppCapitalIsCurrent ? 'current' : 'capital';
        lppCapitalText.value = asText(i.lppCapital);
        lppRateText.value = asText(i.lppConversionRatePercent);
        lppPensionText.value = '';
    } else {
        lppMode.value = 'pension';
        lppPensionText.value = asText(i.lppAnnualPension);
        lppCapitalText.value = '';
        lppRateText.value = '';
    }
    pillar3aText.value = asText(i.pillar3aCapital);
    pillar3aContributionText.value = asText(i.pillar3aAnnualContribution);
    pillar3aReturnText.value = asText(i.pillar3aReturnPercent);
    inflationText.value = asText(i.inflationPercent);
    spreadText.value = i.pillar3aSpreadYears === null ? '' : String(i.pillar3aSpreadYears);
    expensesText.value = i.monthlyExpensesOverride === null ? '' : String(i.monthlyExpensesOverride);
    returnText.value = asText(i.expectedReturnPercent);
}

/* ── Calcul : on attend la fin de la frappe, et on ignore les réponses périmées ── */
let timer: ReturnType<typeof setTimeout> | undefined;
let sequence = 0;

async function simulate() {
    const mine = ++sequence;
    try {
        const next = await retirementApi.simulate(input.value);
        if (mine !== sequence) return;
        result.value = next;
        apiError.value = null;
    } catch (e: unknown) {
        if (mine !== sequence) return;
        result.value = null;
        apiError.value = getErrorMessage(e) || t('retirement.simulateFailed');
    }
}

watch(
    input,
    () => {
        clearTimeout(timer);
        sequence++;
        if (untouched.value || hasIssue.value) {
            result.value = null;
            apiError.value = null;
            return;
        }
        timer = setTimeout(() => void simulate(), 350);
    },
    { deep: true }
);

onBeforeUnmount(() => clearTimeout(timer));

function usePillar3aBalance() {
    if (pillar3aBalance.value) pillar3aText.value = asText(pillar3aBalance.value.total);
}

onMounted(async () => {
    retirementApi
        .pillar3aBalance()
        .then((balance) => {
            pillar3aBalance.value = balance.accountCount > 0 ? balance : null;
        })
        .catch(() => {
            /* Sans solde, le champ reste une saisie libre. */
        });
    /* Taux minimal légal LPP (M0) affiché en exemple dans le champ : jamais écrit en dur. */
    legalApi
        .get()
        .then((legal) => {
            const rate = legal.items.find((item) => item.key === 'lppMinConversionRate')?.value;
            lppRatePlaceholder.value = rate == null ? '' : String(rate);
        })
        .catch(() => {
            /* Sans paramètres légaux, le champ n'a pas d'exemple. */
        });
    try {
        const profile = await retirementApi.getProfile();
        if (profile.input) {
            hasProfile.value = true;
            applyInput(profile.input);
        }
    } catch {
        /* Profil illisible : la page reste utilisable avec une saisie vide. */
    }
});

async function save() {
    message.value = null;
    if (untouched.value || hasIssue.value) return;
    busy.value = true;
    try {
        await retirementApi.saveProfile(input.value);
        hasProfile.value = true;
        message.value = { kind: 'ok', text: t('retirement.savedOk') };
    } catch (e: unknown) {
        message.value = { kind: 'error', text: getErrorMessage(e) || t('retirement.saveFailed') };
    } finally {
        busy.value = false;
    }
}

async function remove() {
    if (!confirmingDelete.value) {
        confirmingDelete.value = true;
        return;
    }
    busy.value = true;
    try {
        await retirementApi.removeProfile();
        hasProfile.value = false;
        message.value = { kind: 'ok', text: t('retirement.deletedOk') };
    } catch (e: unknown) {
        message.value = { kind: 'error', text: getErrorMessage(e) || t('retirement.saveFailed') };
    } finally {
        confirmingDelete.value = false;
        busy.value = false;
    }
}

const coveragePercent = computed(() => {
    const rate = result.value?.coverageRate;
    return rate === null || rate === undefined ? null : Math.round(rate * 100);
});

/** Résultat envoyé pour information (roadmap Échanges, phase 8) : montants en clair, sans l'historique ni les documents. */
const shareLines = computed<{ params: ExchangeToolLine[]; results: ExchangeToolLine[] }>(() => {
    const value = result.value;
    if (!value) return { params: [], results: [] };
    const plain = (amount: number) => formatAccountBalance(amount, currency.value, locale.value);
    const results: ExchangeToolLine[] = [
        { label: t('retirement.totalMonthly'), value: plain(value.totalMonthly) },
        { label: t('retirement.rowAvs'), value: plain(value.avsMonthly) },
        { label: t('retirement.rowLpp'), value: plain(value.lppMonthly) },
        { label: t('retirement.rowPillar3a', { years: value.input.pillar3aSpreadYears }), value: plain(value.pillar3aMonthly) },
        { label: t('retirement.monthlyExpenses'), value: plain(value.monthlyExpenses) }
    ];
    if (value.monthlyExpenses > 0) {
        results.push({
            label: value.gap > 0 ? t('retirement.shortfall') : t('retirement.surplus'),
            value: plain(Math.abs(value.gap))
        });
    }
    return {
        params: clampToolLines([
            { label: t('retirement.birthYearLabel'), value: String(value.input.birthYear) },
            { label: t('retirement.referenceAge', { age: ageText.value }).replace(/[.:]\s*$/, ''), value: ageText.value }
        ]),
        results: clampToolLines(results)
    };
});

const ageText = computed(() => {
    const age = result.value?.referenceAge;
    if (!age) return '';
    return age.extraMonths > 0
        ? t('retirement.ageWithMonths', { years: age.years, months: age.extraMonths })
        : t('retirement.ageYears', { years: age.years });
});
</script>

<template>
    <AppPageShell :title="t('retirement.title')" :subtitle="t('retirement.subtitle')">
        <div class="retire">
            <p class="retire__intro">{{ t('retirement.intro') }}</p>
            <p class="retire__notice" role="note">{{ t('retirement.estimateNote') }}</p>

            <!-- ── 1. Votre situation ── -->
            <section class="su-section">
                <header class="su-section__head">
                    <h2>{{ t('retirement.stepPerson') }}</h2>
                </header>
                <div class="retire__grid">
                    <div class="su-field">
                        <label for="retire-birth" class="su-field__label">{{ t('retirement.birthYearLabel') }}</label>
                        <AppTextField
                            id="retire-birth"
                            v-model="birthYearText"
                            inputmode="numeric"
                            color="primary"
                            variant="outlined"
                            hide-details
                            placeholder="1970"
                        />
                    </div>
                    <div class="su-field">
                        <label for="retire-gender" class="su-field__label">{{ t('retirement.genderLabel') }}</label>
                        <AppSelect id="retire-gender" v-model="gender" :items="genderItems" hide-details />
                        <p class="retire__muted">{{ t('retirement.genderHint') }}</p>
                    </div>
                    <div class="su-field">
                        <label for="retire-salary" class="su-field__label">{{ t('retirement.salaryLabel') }}</label>
                        <AppTextField
                            id="retire-salary"
                            v-model="salaryText"
                            inputmode="decimal"
                            color="primary"
                            variant="outlined"
                            hide-details
                            :suffix="currency"
                        />
                        <p class="retire__muted">{{ t('retirement.salaryHint') }}</p>
                    </div>
                </div>
            </section>

            <!-- ── 2. Vos rentes connues ── -->
            <section class="su-section">
                <header class="su-section__head">
                    <h2>{{ t('retirement.stepPensions') }}</h2>
                </header>
                <div class="retire__read">
                    <DocumentReadButton
                        :reading="pensionReading.reading.value"
                        :label="t('retirement.read.button')"
                        @read="pensionInput?.click()"
                    />
                    <DocumentCapture :disabled="pensionReading.reading.value" @pick="(file) => void pensionReading.read(file)" />
                    <span class="retire__muted">{{ t('retirement.read.hint') }}</span>
                    <input
                        ref="pensionInput"
                        type="file"
                        accept="image/*,application/pdf"
                        hidden
                        :aria-label="t('retirement.read.button')"
                        @change="onPensionPicked"
                    />
                </div>
                <ReadValueHint
                    :reading="pensionReading.reading.value"
                    :found="pensionProposal"
                    :failed="pensionReading.failed.value"
                    :reading-text="t('ocr.reading')"
                    :nothing-text="t('retirement.read.nothing')"
                    @apply="applyPension"
                    @dismiss="pensionReading.clear()"
                />
                <div class="retire__grid">
                    <div class="su-field">
                        <label for="retire-avs" class="su-field__label">{{ t('retirement.avsLabel') }}</label>
                        <AppTextField
                            id="retire-avs"
                            v-model="avsText"
                            inputmode="decimal"
                            color="primary"
                            variant="outlined"
                            hide-details
                            :suffix="currency"
                        />
                        <p class="retire__muted">{{ t('retirement.avsHint') }}</p>
                    </div>
                    <div class="su-field">
                        <div class="su-label-tip">
                            <label for="retire-lpp-mode" class="su-field__label">{{ t('retirement.lppModeLabel') }}</label>
                            <GlossaryTip term="pensionCertificate" />
                        </div>
                        <AppSelect id="retire-lpp-mode" v-model="lppMode" :items="lppModeItems" hide-details />
                    </div>
                    <div v-if="lppMode === 'pension'" class="su-field">
                        <label for="retire-lpp-pension" class="su-field__label">{{ t('retirement.lppPensionLabel') }}</label>
                        <AppTextField
                            id="retire-lpp-pension"
                            v-model="lppPensionText"
                            inputmode="decimal"
                            color="primary"
                            variant="outlined"
                            hide-details
                            :suffix="currency"
                        />
                        <p class="retire__muted">{{ t('retirement.lppPensionHint') }}</p>
                    </div>
                    <template v-else>
                        <div class="su-field">
                            <div class="su-label-tip">
                                <label for="retire-lpp-capital" class="su-field__label">
                                    {{ lppMode === 'current' ? t('retirement.lppCurrentCapitalLabel') : t('retirement.lppCapitalLabel') }}
                                </label>
                                <GlossaryTip term="retirementAssets" />
                            </div>
                            <AppTextField
                                id="retire-lpp-capital"
                                v-model="lppCapitalText"
                                inputmode="decimal"
                                color="primary"
                                variant="outlined"
                                hide-details
                                :suffix="currency"
                            />
                            <p class="retire__muted">
                                {{ lppMode === 'current' ? t('retirement.lppCurrentCapitalHint') : t('retirement.lppCapitalHint') }}
                            </p>
                        </div>
                        <div class="su-field">
                            <div class="su-label-tip">
                                <label for="retire-lpp-rate" class="su-field__label">{{ t('retirement.lppRateLabel') }}</label>
                                <GlossaryTip term="conversionRate" />
                            </div>
                            <AppTextField
                                id="retire-lpp-rate"
                                v-model="lppRateText"
                                inputmode="decimal"
                                color="primary"
                                variant="outlined"
                                hide-details
                                :placeholder="lppRatePlaceholder"
                            />
                            <p class="retire__muted">
                                {{ lppMode === 'current' ? t('retirement.lppRateCurrentHint') : t('retirement.lppRateHint') }}
                            </p>
                        </div>
                    </template>
                    <div class="su-field">
                        <div class="su-label-tip">
                            <label for="retire-3a" class="su-field__label">{{ t('retirement.pillar3aLabel') }}</label>
                            <GlossaryTip term="pillar3a" />
                        </div>
                        <AppTextField
                            id="retire-3a"
                            v-model="pillar3aText"
                            inputmode="decimal"
                            color="primary"
                            variant="outlined"
                            hide-details
                            :suffix="currency"
                        />
                        <p class="retire__muted">{{ t('retirement.pillar3aHint') }}</p>
                        <p v-if="pillar3aBalance" class="retire__muted">
                            <button type="button" class="su-link" @click="usePillar3aBalance()">
                                {{ t('retirement.pillar3aUseBalance', { amount: money(pillar3aBalance.total) }) }}
                            </button>
                            <template v-if="pillar3aBalance.otherCurrencyCount > 0">
                                {{
                                    t(
                                        'retirement.pillar3aOtherCurrency',
                                        { count: pillar3aBalance.otherCurrencyCount },
                                        pillar3aBalance.otherCurrencyCount
                                    )
                                }}
                            </template>
                        </p>
                    </div>
                    <div class="su-field">
                        <label for="retire-3a-contribution" class="su-field__label">{{ t('retirement.pillar3aContributionLabel') }}</label>
                        <AppTextField
                            id="retire-3a-contribution"
                            v-model="pillar3aContributionText"
                            inputmode="decimal"
                            color="primary"
                            variant="outlined"
                            hide-details
                            :suffix="currency"
                        />
                        <p class="retire__muted">{{ t('retirement.pillar3aContributionHint') }}</p>
                    </div>
                    <div class="su-field">
                        <label for="retire-3a-return" class="su-field__label">{{ t('retirement.pillar3aReturnLabel') }}</label>
                        <AppTextField
                            id="retire-3a-return"
                            v-model="pillar3aReturnText"
                            inputmode="decimal"
                            color="primary"
                            variant="outlined"
                            hide-details
                            placeholder="0"
                        />
                        <p class="retire__muted">{{ t('retirement.pillar3aReturnHint') }}</p>
                    </div>
                    <div class="su-field">
                        <label for="retire-spread" class="su-field__label">{{ t('retirement.spreadLabel') }}</label>
                        <AppTextField
                            id="retire-spread"
                            v-model="spreadText"
                            inputmode="numeric"
                            color="primary"
                            variant="outlined"
                            hide-details
                        />
                        <p class="retire__muted">{{ t('retirement.spreadHint') }}</p>
                    </div>
                </div>

                <h3 class="retire__subhead">{{ t('retirement.optionsTitle') }}</h3>
                <div class="retire__grid">
                    <div class="su-field">
                        <label for="retire-expenses" class="su-field__label">{{ t('retirement.expensesLabel') }}</label>
                        <AppTextField
                            id="retire-expenses"
                            v-model="expensesText"
                            inputmode="decimal"
                            color="primary"
                            variant="outlined"
                            hide-details
                            :suffix="currency"
                            :placeholder="t('retirement.expensesPlaceholder')"
                        />
                        <p class="retire__muted">{{ t('retirement.expensesHint') }}</p>
                    </div>
                    <div class="su-field">
                        <label for="retire-return" class="su-field__label">{{ t('retirement.returnLabel') }}</label>
                        <AppTextField
                            id="retire-return"
                            v-model="returnText"
                            inputmode="decimal"
                            color="primary"
                            variant="outlined"
                            hide-details
                            placeholder="0"
                        />
                        <p class="retire__muted">{{ t('retirement.returnHint') }}</p>
                    </div>
                    <div class="su-field">
                        <label for="retire-inflation" class="su-field__label">{{ t('retirement.inflationLabel') }}</label>
                        <AppTextField
                            id="retire-inflation"
                            v-model="inflationText"
                            inputmode="decimal"
                            color="primary"
                            variant="outlined"
                            hide-details
                            placeholder="0"
                        />
                        <p class="retire__muted">{{ t('retirement.inflationHint') }}</p>
                    </div>
                </div>

                <p v-if="hasIssue" class="retire__error" role="alert">{{ t('retirement.issue') }}</p>
                <p v-else-if="apiError" class="retire__error" role="alert">{{ apiError }}</p>
            </section>

            <!-- ── 3. Le résultat ── -->
            <section class="su-section" aria-live="polite">
                <header class="su-section__head">
                    <h2>{{ t('retirement.stepResult') }}</h2>
                    <ExchangeToolShareButton
                        v-if="result"
                        tool="retirement"
                        :title="t('retirement.title')"
                        :params="shareLines.params"
                        :results="shareLines.results"
                    />
                </header>

                <p v-if="!result" class="retire__muted">{{ t('retirement.waiting') }}</p>

                <template v-else>
                    <p class="retire__muted">
                        {{ t('retirement.referenceAge', { age: ageText }) }}<GlossaryTip term="referenceAge" />
                        <template v-if="result.alreadyRetired"> {{ t('retirement.alreadyRetired') }}</template>
                    </p>

                    <ul v-if="result.warnings.length" class="retire__warnings">
                        <li v-for="code in result.warnings" :key="code">
                            {{
                                t(`retirement.warning.${code}`, {
                                    min: money(result.avsPensionMin),
                                    max: money(result.avsPensionMax),
                                    rate: result.lppMinConversionRatePercent,
                                    contribution: money(result.pillar3aProjection?.annualContribution ?? 0)
                                })
                            }}
                        </li>
                    </ul>

                    <div class="su-figs retire__figs">
                        <div class="su-fig">
                            <p class="su-fig__label">{{ t('retirement.totalMonthly') }}</p>
                            <p class="su-fig__num su-pos">{{ money(result.totalMonthly) }}</p>
                            <p class="su-fig__note">{{ t('retirement.totalNote') }}</p>
                        </div>
                        <div class="su-fig">
                            <p class="su-fig__label">{{ t('retirement.monthlyExpenses') }}</p>
                            <p class="su-fig__num">{{ money(result.monthlyExpenses) }}</p>
                            <p class="su-fig__note">
                                {{ t(`retirement.expensesSource.${result.expensesSource}`, { months: result.expensesMonthsUsed }) }}
                            </p>
                        </div>
                        <div v-if="result.monthlyExpenses > 0" class="su-fig">
                            <p class="su-fig__label">{{ result.gap > 0 ? t('retirement.shortfall') : t('retirement.surplus') }}</p>
                            <p class="su-fig__num" :class="result.gap > 0 ? 'su-neg' : 'su-pos'">{{ money(Math.abs(result.gap)) }}</p>
                            <p v-if="coveragePercent !== null" class="su-fig__note">
                                {{ t('retirement.coverage', { share: coveragePercent }) }}
                            </p>
                        </div>
                    </div>

                    <h3 class="retire__subhead">{{ t('retirement.breakdownTitle') }}<GlossaryTip term="threePillars" /></h3>
                    <div class="su-table-wrap">
                        <table class="su-table">
                            <tbody>
                                <tr>
                                    <td>{{ t('retirement.rowAvs') }}<GlossaryTip term="avs13" /></td>
                                    <td class="is-num">{{ money(result.avsMonthly) }}</td>
                                </tr>
                                <tr>
                                    <td>{{ t('retirement.rowLpp') }}<GlossaryTip term="lpp" /></td>
                                    <td class="is-num">{{ money(result.lppMonthly) }}</td>
                                </tr>
                                <tr>
                                    <td>{{ t('retirement.rowPillar3a', { years: result.input.pillar3aSpreadYears }) }}</td>
                                    <td class="is-num">{{ money(result.pillar3aMonthly) }}</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                    <p v-if="result.lppProjection" class="retire__muted" data-test="retire-lpp-projection">
                        {{
                            t('retirement.lppProjectionLine', {
                                capital: money(result.lppProjection.projectedCapital),
                                salary: money(result.lppProjection.coordinatedSalary),
                                interest: result.lppProjection.interestRatePercent,
                                conversion: result.lppProjection.conversionRatePercent
                            })
                        }}<GlossaryTip term="coordinationDeduction" />
                    </p>
                    <p v-if="result.pillar3aProjection" class="retire__muted" data-test="retire-3a-projection">
                        {{
                            t('retirement.pillar3aProjectionLine', {
                                capital: money(result.pillar3aProjection.projectedCapital),
                                contribution: money(result.pillar3aProjection.annualContribution),
                                rate: result.pillar3aProjection.returnPercent
                            })
                        }}
                    </p>
                    <p v-if="result.input.inflationPercent > 0" class="retire__muted">
                        {{ t('retirement.amountsTodayNote', { rate: result.input.inflationPercent }) }}
                    </p>

                    <template v-if="result.limits.length">
                        <h3 class="retire__subhead">{{ t('retirement.limitsTitle') }}</h3>
                        <ul class="retire__how" data-test="retire-limits">
                            <li v-for="code in result.limits" :key="code">{{ t(`retirement.limit.${code}`) }}</li>
                        </ul>
                    </template>

                    <template v-if="result.savings">
                        <h3 class="retire__subhead">{{ t('retirement.savingsTitle') }}</h3>
                        <p class="retire__text">
                            {{
                                t('retirement.savingsCapital', {
                                    capital: money(result.savings.requiredCapital),
                                    years: result.input.pillar3aSpreadYears
                                })
                            }}
                        </p>
                        <p v-if="result.savings.monthlySavings !== null" class="retire__text">
                            {{
                                t('retirement.savingsMonthly', {
                                    amount: money(result.savings.monthlySavings),
                                    months: result.savings.monthsToRetirement,
                                    rate: result.savings.returnPercent
                                })
                            }}
                        </p>
                    </template>
                </template>
            </section>

            <!-- ── 4. Enregistrer ── -->
            <section class="su-section">
                <header class="su-section__head">
                    <h2>{{ t('retirement.stepSave') }}</h2>
                </header>
                <p class="retire__muted">{{ t('retirement.saveHint') }}</p>
                <div class="retire__actions">
                    <button type="button" class="su-btn su-btn--ink" :disabled="busy || untouched || hasIssue" @click="save">
                        {{ hasProfile ? t('retirement.update') : t('retirement.save') }}
                    </button>
                    <template v-if="hasProfile">
                        <button type="button" class="su-btn su-btn--danger" :disabled="busy" @click="remove">
                            {{ confirmingDelete ? t('retirement.deleteConfirm') : t('retirement.delete') }}
                        </button>
                        <button v-if="confirmingDelete" type="button" class="su-link" @click="confirmingDelete = false">
                            {{ t('retirement.cancel') }}
                        </button>
                    </template>
                </div>
                <p v-if="message" v-announce :class="message.kind === 'error' ? 'retire__error' : 'retire__ok'">
                    {{ message.text }}
                </p>
            </section>

            <!-- ── Méthode ── -->
            <section class="su-section">
                <header class="su-section__head">
                    <h2>{{ t('retirement.howTitle') }}</h2>
                </header>
                <ul class="retire__how">
                    <li>{{ t('retirement.howTotal') }}</li>
                    <li>{{ t('retirement.howLpp') }}</li>
                    <li>{{ t('retirement.howExpenses') }}</li>
                    <li>{{ t('retirement.howSavings') }}</li>
                    <li>{{ t('retirement.howNotCounted') }}</li>
                </ul>
                <p class="retire__muted">{{ t('retirement.estimateNote') }}</p>
            </section>
        </div>
    </AppPageShell>
</template>

<style scoped>
.retire {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 24px;
}

.retire__intro {
    margin: 0;
    max-width: 44rem;
    font-size: 14px;
    line-height: 1.5;
}

.retire__notice {
    margin: 0;
    max-width: 44rem;
    padding: 10px 14px;
    border-left: 3px solid var(--gray);
    color: var(--gray);
    font-size: 13px;
    line-height: 1.4;
}

.retire__read {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
    margin-bottom: 16px;
}

.retire__read .retire__muted {
    margin: 0;
}

.retire__muted {
    margin: 4px 0 0;
    color: var(--gray);
    font-size: 13px;
    line-height: 1.4;
}

.retire__text {
    margin: 0 0 8px;
    font-size: 14px;
    line-height: 1.5;
}

.retire__grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    align-items: start;
    gap: 16px;
    margin-bottom: 16px;
}

.retire__subhead {
    margin: 24px 0 12px;
    font-size: 14px;
    font-weight: 700;
}

.retire__figs {
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    margin-bottom: 16px;
}

.retire__warnings {
    display: grid;
    gap: 6px;
    margin: 0 0 16px;
    padding-left: 1.25rem;
    color: var(--ink);
    font-size: 13px;
    line-height: 1.4;
}

.retire__actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px;
    margin-top: 12px;
}

.retire__how {
    display: grid;
    gap: 8px;
    margin: 0 0 12px;
    padding-left: 1.25rem;
    color: var(--gray);
    font-size: 13px;
    line-height: 1.4;
}

.retire__error {
    margin: 8px 0 0;
    color: var(--danger);
    font-size: 13px;
}

.retire__ok {
    margin: 8px 0 0;
    color: var(--ink);
    font-size: 13px;
}
</style>
