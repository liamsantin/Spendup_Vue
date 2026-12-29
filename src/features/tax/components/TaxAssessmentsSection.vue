<script setup lang="ts">
/**
 * Décision de taxation et décomptes de l'administration : la personne recopie ce que le papier indique.
 * Rien n'est calculé : l'application range les montants et les compare à ce qui a été déclaré.
 * Un PDF natif de la décision peut pré-remplir le formulaire : il est lu sur l'appareil (aucun envoi réseau),
 * seules les cases vides sont remplies, et rien n'est enregistré sans relecture.
 */
defineOptions({ name: 'TaxAssessmentsSection' });

import { computed, onMounted, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { displayFileName } from '@/features/files/file-name-display';
import { useFilesStore } from '@/features/files/stores/files-store';
import { taxApi } from '@/features/tax/api';
import { useVaultStore } from '@/features/vault/stores/vault-store';
import { proposePaymentMatches } from '@/features/tax/payment-match';
import type { AssessmentAmountField, AssessmentRead } from '@/features/tax/reader/assessment';
import { readAssessmentPdf } from '@/features/tax/reader/pdf';
import { useTaxMoney } from '@/features/tax/composables/useTaxMoney';
import { parseTaxAmount } from '@/features/tax/format';
import type {
    TaxAssessment,
    TaxAssessmentKind,
    TaxAssessmentPayload,
    TaxAssessments,
    TaxInstallmentCandidate,
    TaxStatus
} from '@/features/tax/types';
import { AppError, getErrorMessage } from '@/utils/errors/app-error';
import { resolveFormatLocale } from '@/features/user-settings/display-preferences';
import AppSelectField from '@/components/shared/select-field/AppSelectField.vue';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';
import GlossaryTip from '@/features/glossary/components/GlossaryTip.vue';

// Ids des champs : chaque <label> visible est relié à son champ (WCAG 1.3.1, 3.3.2).
const fieldId = useId();

const props = defineProps<{
    publicId: string;
    /** La déclaration est déposée : la décision ne se saisit qu'ensuite. */
    filed: boolean;
    /** Dossier commun figé ou pas encore accepté : aucune action d'écriture proposée. */
    readonly?: boolean;
    /** Déclaration commune : l'autre adulte ouvre les pièces, elles partent en clair. */
    joint?: boolean;
    /** Année du dossier : une décision lue d'une autre période fiscale est signalée. */
    year?: number;
    /** Lignes du catalogue, pour choisir celle d'un écart. */
    lines: { code: string; label: string }[];
}>();

const emit = defineEmits<{
    changed: [status: TaxStatus];
    open: [document: { filePublicId: string; fileName: string }];
}>();

const { t, locale } = useI18n();
const money = useTaxMoney();
const filesStore = useFilesStore();
const vault = useVaultStore();

const data = ref<TaxAssessments>({ items: [], status: 'deposee', settleSuggested: false });
const candidates = ref<TaxInstallmentCandidate[]>([]);
/** Revenus libres : remboursement d'un solde négatif. */
const refundCandidates = ref<TaxInstallmentCandidate[]>([]);
const picked = ref<Record<string, string | null>>({});
const saving = ref(false);
const error = ref('');

/** Champs « montant » du formulaire et leur libellé. */
const AMOUNT_LABELS = {
    taxableIncome: 'incomeLabel',
    taxableWealth: 'wealthLabel',
    totalTax: 'totalTaxLabel',
    installmentsPaid: 'installmentsLabel',
    interest: 'interestLabel',
    balance: 'balanceLabel'
} as const;

interface DeviationDraft {
    code: string;
    assessed: string;
    comment?: string | null;
}

/** Document en cours de modification ; `null` : un nouveau document. */
const editing = ref<string | null>(null);

function emptyDraft() {
    return {
        competence: 'cantonal' as 'cantonal' | 'federal',
        kind: 'assessment' as TaxAssessmentKind,
        issuedAt: '',
        taxableIncome: '',
        taxableWealth: '',
        totalTax: '',
        installmentsPaid: '',
        interest: '',
        balance: '',
        paymentDueDate: '',
        note: '',
        filePublicId: null as string | null,
        deviations: [] as DeviationDraft[]
    };
}

const draft = ref(emptyDraft());

const competenceItems = computed(() => [
    { title: t('taxPage.installments.competence.cantonal'), value: 'cantonal' },
    { title: t('taxPage.installments.competence.federal'), value: 'federal' }
]);
const kindItems = computed(() =>
    (['assessment', 'correction', 'intermediateStatement', 'finalStatement'] as TaxAssessmentKind[]).map((value) => ({
        title: t(`taxPage.assessments.kind.${value}`),
        value
    }))
);
const lineItems = computed(() => props.lines.map((line) => ({ title: line.label, value: line.code })));
const fileItems = computed(() => {
    const items = filesStore.items.map((file) => ({
        title: displayFileName(file.publicId, file.nameOriginal, t('vault.unreadable')),
        value: file.publicId
    }));
    // la pièce du document repris peut venir de l'autre adulte : elle n'est pas dans cette bibliothèque
    const current = data.value.items.find((item) => item.publicId === editing.value);
    if (current?.filePublicId && !items.some((item) => item.value === current.filePublicId)) {
        items.unshift({
            title: displayFileName(current.filePublicId, current.fileName, t('vault.unreadable')),
            value: current.filePublicId
        });
    }
    return items;
});

function formatDate(iso: string): string {
    const date = new Date(`${iso}T00:00:00`);
    return Number.isNaN(date.getTime()) ? iso : date.toLocaleDateString(resolveFormatLocale(locale.value));
}

function labelOf(code: string): string {
    return props.lines.find((line) => line.code === code)?.label ?? code;
}

const toItems = (list: TaxInstallmentCandidate[]) =>
    list.map((item) => ({
        title: `${item.label} · ${formatDate(item.date)} · ${money(item.amount)}`,
        value: item.transactionPublicId
    }));
const candidateItems = computed(() => toItems(candidates.value));
const refundItems = computed(() => toItems(refundCandidates.value));

/** Document encore ouvert : solde dû non couvert, ou remboursement pas encore reçu. */
const isOpenDue = (item: TaxAssessment) => item.balance !== null && item.balance > 0 && item.paidAmount < item.balance;
const isOpenRefund = (item: TaxAssessment) => item.balance !== null && item.balance < 0 && item.paidAmount < Math.abs(item.balance);

/** Transaction proposée d'office : même montant, date proche du délai de paiement (solde dû) ou du document (remboursement). */
const proposals = computed(() => ({
    ...proposePaymentMatches(
        data.value.items.filter(isOpenDue).map((item) => ({
            publicId: item.publicId,
            amount: (item.balance ?? 0) - item.paidAmount,
            dueDate: item.paymentDueDate ?? item.issuedAt
        })),
        candidates.value
    ),
    ...proposePaymentMatches(
        data.value.items
            .filter(isOpenRefund)
            .map((item) => ({ publicId: item.publicId, amount: Math.abs(item.balance ?? 0) - item.paidAmount, dueDate: item.issuedAt })),
        refundCandidates.value
    )
}));

watch(proposals, (found) => {
    const next = { ...picked.value };
    let changed = false;
    for (const [id, transactionPublicId] of Object.entries(found)) {
        if (next[id]) continue;
        next[id] = transactionPublicId;
        changed = true;
    }
    if (changed) picked.value = next;
});

async function loadCandidates() {
    const [due, refunds] = await Promise.all([
        taxApi.installmentCandidates(props.publicId).catch(() => [] as TaxInstallmentCandidate[]),
        taxApi.installmentCandidates(props.publicId, 'refund').catch(() => [] as TaxInstallmentCandidate[])
    ]);
    candidates.value = due;
    refundCandidates.value = refunds;
}

async function load() {
    try {
        data.value = await taxApi.assessments(props.publicId);
        await loadCandidates();
        error.value = '';
    } catch (e) {
        error.value = getErrorMessage(AppError.fromUnknown(e));
    }
}

async function run(action: () => Promise<TaxAssessments>): Promise<boolean> {
    saving.value = true;
    error.value = '';
    try {
        data.value = await action();
        await loadCandidates();
        emit('changed', data.value.status);
        return true;
    } catch (e) {
        error.value = getErrorMessage(AppError.fromUnknown(e));
        return false;
    } finally {
        saving.value = false;
    }
}

/** Libellé du premier montant illisible. L'envoyer vide effacerait en silence celui déjà enregistré. */
function unreadableAmount(): string | null {
    const isUnreadable = (raw: string) => Number.isNaN(parseTaxAmount(raw));
    for (const [field, label] of Object.entries(AMOUNT_LABELS) as [keyof typeof AMOUNT_LABELS, string][]) {
        if (isUnreadable(draft.value[field])) return t(`taxPage.assessments.${label}`);
    }
    const row = draft.value.deviations.find((item) => isUnreadable(item.assessed));
    return row ? labelOf(row.code) || t('taxPage.assessments.deviationAssessed') : null;
}

async function save() {
    if (!draft.value.issuedAt) {
        error.value = t('taxPage.assessments.invalid');
        return;
    }
    const unreadable = unreadableAmount();
    if (unreadable) {
        error.value = t('taxPage.amountInvalid', { line: unreadable });
        return;
    }
    const body: TaxAssessmentPayload = {
        competence: draft.value.competence,
        kind: draft.value.kind,
        issuedAt: draft.value.issuedAt,
        taxableIncome: parseTaxAmount(draft.value.taxableIncome),
        taxableWealth: parseTaxAmount(draft.value.taxableWealth),
        totalTax: parseTaxAmount(draft.value.totalTax),
        installmentsPaid: parseTaxAmount(draft.value.installmentsPaid),
        interest: parseTaxAmount(draft.value.interest),
        balance: parseTaxAmount(draft.value.balance),
        paymentDueDate: draft.value.paymentDueDate || null,
        note: draft.value.note.trim() || null,
        filePublicId: draft.value.filePublicId,
        deviations: draft.value.deviations
            .filter((row) => row.code && parseTaxAmount(row.assessed) !== null)
            .map((row) => ({ code: row.code, assessed: parseTaxAmount(row.assessed) ?? 0, comment: row.comment ?? null }))
    };
    const target = editing.value;
    const done = await run(() =>
        target ? taxApi.updateAssessment(props.publicId, target, body) : taxApi.createAssessment(props.publicId, body)
    );
    if (done) cancelEdit();
}

const text = (value: number | null) => (value === null ? '' : String(value));

/** Reprend un document dans le formulaire. Le solde n'est repris que s'il a été saisi : sinon il se recalcule. */
function edit(item: TaxAssessment) {
    const computedBalance = item.totalTax === null ? null : item.totalTax + (item.interest ?? 0) - (item.installmentsPaid ?? 0);
    const custom = item.balance !== null && (computedBalance === null || Math.abs(item.balance - computedBalance) > 0.004);
    editing.value = item.publicId;
    error.value = '';
    draft.value = {
        competence: item.competence,
        kind: item.kind,
        issuedAt: item.issuedAt,
        taxableIncome: text(item.taxableIncome),
        taxableWealth: text(item.taxableWealth),
        totalTax: text(item.totalTax),
        installmentsPaid: text(item.installmentsPaid),
        interest: text(item.interest),
        balance: custom ? text(item.balance) : '',
        paymentDueDate: item.paymentDueDate ?? '',
        note: item.note ?? '',
        filePublicId: item.filePublicId,
        deviations: item.deviations.map((row) => ({ code: row.code, assessed: String(row.assessed), comment: row.comment }))
    };
}

function cancelEdit() {
    editing.value = null;
    draft.value = emptyDraft();
    readNotes.value = [];
}

const reading = ref(false);
/** Compte rendu de la dernière lecture de PDF (montants lus, contrôles). */
const readNotes = ref<{ text: string; warn: boolean }[]>([]);
const pdfInput = ref<HTMLInputElement | null>(null);

const AMOUNT_FIELDS: AssessmentAmountField[] = ['taxableIncome', 'taxableWealth', 'totalTax', 'installmentsPaid', 'interest', 'balance'];

/** Remplit les cases vides du formulaire avec la lecture ; une case déjà saisie n'est jamais écrasée. */
function applyRead(read: AssessmentRead): number {
    const target = draft.value;
    let filled = 0;
    if (!editing.value) {
        if (read.competence) target.competence = read.competence;
        if (read.kind) target.kind = read.kind;
    }
    if (read.issuedAt && !target.issuedAt) target.issuedAt = read.issuedAt;
    if (read.paymentDueDate && !target.paymentDueDate) target.paymentDueDate = read.paymentDueDate;
    for (const field of AMOUNT_FIELDS) {
        const value = read.amounts[field];
        if (value === undefined || target[field].trim()) continue;
        target[field] = String(value);
        filled++;
    }
    return filled;
}

async function readPdf(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    reading.value = true;
    error.value = '';
    readNotes.value = [];
    try {
        const read = await readAssessmentPdf(file, { locale: locale.value });
        if (!read) {
            readNotes.value = [{ text: t('taxPage.assessments.read.unknown'), warn: true }];
            return;
        }
        const filled = applyRead(read);
        const notes = [{ text: t('taxPage.assessments.read.filled', { count: filled }), warn: false }];
        if (read.check === 'ok') notes.push({ text: t('taxPage.assessments.read.checkOk'), warn: false });
        if (read.check === 'mismatch') notes.push({ text: t('taxPage.assessments.read.checkMismatch'), warn: true });
        if (read.ambiguous.length) {
            const labels = read.ambiguous.map((field) => t(`taxPage.assessments.read.field.${field}`)).join(', ');
            notes.push({ text: t('taxPage.assessments.read.ambiguous', { fields: labels }), warn: true });
        }
        if (read.year !== null && props.year !== undefined && read.year !== props.year) {
            notes.push({ text: t('taxPage.assessments.read.otherYear', { year: read.year }), warn: true });
        }
        if (!read.competence && !editing.value) notes.push({ text: t('taxPage.assessments.read.noCompetence'), warn: true });
        notes.push({ text: t('taxPage.assessments.read.review'), warn: false });
        readNotes.value = notes;
        // Le PDF est rangé dans la bibliothèque et joint au document ; chiffré par le Coffre, sauf sur une déclaration commune.
        if (!draft.value.filePublicId) {
            try {
                draft.value.filePublicId = (await filesStore.uploadFile(file, undefined, { household: props.joint })).publicId;
            } catch {
                readNotes.value.push({ text: t('taxPage.assessments.read.notStored'), warn: true });
            }
        }
    } catch {
        readNotes.value = [{ text: t('taxPage.assessments.read.failed'), warn: true }];
    } finally {
        reading.value = false;
    }
}

async function link(item: TaxAssessment) {
    const transactionPublicId = picked.value[item.publicId];
    if (!transactionPublicId) return;
    await run(() => taxApi.linkAssessmentTransaction(props.publicId, item.publicId, transactionPublicId));
    picked.value = { ...picked.value, [item.publicId]: null };
}

const unlink = (item: TaxAssessment, transactionPublicId: string) =>
    run(() => taxApi.unlinkAssessmentTransaction(props.publicId, item.publicId, transactionPublicId));

const remove = (item: TaxAssessment) => run(() => taxApi.deleteAssessment(props.publicId, item.publicId));
const setStatus = (status: 'taxee' | 'soldee' | 'contestee') => run(() => taxApi.changeAssessmentStatus(props.publicId, status));

function addDeviation() {
    draft.value.deviations.push({ code: '', assessed: '' });
}

function removeDeviation(index: number) {
    draft.value.deviations.splice(index, 1);
}

function balanceText(item: TaxAssessment): string {
    if (item.balance === null) return '';
    return item.balance >= 0
        ? t('taxPage.assessments.balanceDue', { amount: money(item.balance) })
        : t('taxPage.assessments.balanceRefund', { amount: money(Math.abs(item.balance)) });
}

onMounted(() => {
    void load();
    void filesStore.loadList().catch(() => undefined);
});
watch(() => props.publicId, load);
</script>

<template>
    <section class="tax-form" data-test="tax-assessments">
        <h2 class="tax-form__legend">{{ t('taxPage.assessments.heading') }}<GlossaryTip term="taxAssessment" /></h2>
        <p class="tax-muted">{{ t('taxPage.assessments.hint') }}</p>
        <p v-if="error" class="tax-check is-toCheck" role="alert">{{ error }}</p>
        <p v-if="!filed" class="tax-muted" data-test="tax-assessments-not-filed">{{ t('taxPage.assessments.notFiled') }}</p>
        <p v-else-if="!data.items.length" class="tax-muted">{{ t('taxPage.assessments.empty') }}</p>

        <article v-for="item in data.items" :key="item.publicId" class="tax-fiche" :data-test="`tax-assessment-${item.publicId}`">
            <div>
                <p class="tax-fiche__title">
                    {{ t(`taxPage.assessments.kind.${item.kind}`) }} · {{ t(`taxPage.installments.competence.${item.competence}`) }}
                    {{ t('taxPage.assessments.issuedOn', { date: formatDate(item.issuedAt) }) }}
                </p>
                <ul class="tax-pillar3a__list">
                    <li v-if="item.taxableIncome !== null">
                        {{ t('taxPage.assessments.taxableIncome', { amount: money(item.taxableIncome) }) }}
                    </li>
                    <li v-if="item.taxableWealth !== null">
                        {{ t('taxPage.assessments.taxableWealth', { amount: money(item.taxableWealth) }) }}
                    </li>
                    <li v-if="item.totalTax !== null">{{ t('taxPage.assessments.totalTax', { amount: money(item.totalTax) }) }}</li>
                    <li v-if="item.installmentsPaid !== null">
                        {{ t('taxPage.assessments.installmentsPaid', { amount: money(item.installmentsPaid) }) }}
                    </li>
                    <li v-if="item.interest !== null">{{ t('taxPage.assessments.interest', { amount: money(item.interest) }) }}</li>
                    <li v-if="item.balance !== null" class="tax-fiche__title" data-test="tax-assessment-balance">
                        {{ balanceText(item) }}
                        <template v-if="item.paymentDueDate && item.balance > 0">
                            · {{ t('taxPage.assessments.dueBy', { date: formatDate(item.paymentDueDate) }) }}
                        </template>
                    </li>
                </ul>
                <template v-if="item.deviations.length">
                    <p class="tax-fiche__detail">{{ t('taxPage.assessments.deviationsTitle') }}</p>
                    <ul class="tax-pillar3a__list">
                        <li v-for="deviation in item.deviations" :key="deviation.code" data-test="tax-assessment-deviation">
                            {{
                                t('taxPage.assessments.deviation', {
                                    line: labelOf(deviation.code),
                                    declared:
                                        deviation.declared === null ? t('taxPage.assessments.notDeclared') : money(deviation.declared),
                                    assessed: money(deviation.assessed),
                                    difference: (deviation.difference > 0 ? '+' : '') + money(deviation.difference)
                                })
                            }}
                        </li>
                    </ul>
                </template>
                <ul v-if="item.transactions?.length" class="tax-pillar3a__list">
                    <li v-for="tx in item.transactions" :key="tx.publicId">
                        {{ tx.label }} · {{ formatDate(tx.date) }} · {{ money(tx.amount) }}
                        <button v-if="!readonly" type="button" class="su-btn" :disabled="saving" @click="unlink(item, tx.publicId)">
                            {{ t('taxPage.assessments.unlink') }}
                        </button>
                    </li>
                </ul>
                <div
                    v-if="!readonly && ((isOpenDue(item) && candidateItems.length) || (isOpenRefund(item) && refundItems.length))"
                    class="tax-form__field"
                >
                    <AppSelectField
                        v-model="picked[item.publicId]"
                        :items="isOpenRefund(item) ? refundItems : candidateItems"
                        :label="isOpenRefund(item) ? t('taxPage.assessments.pickRefund') : t('taxPage.assessments.pick')"
                        color="primary"
                        variant="outlined"
                        hide-details
                        clearable
                    />
                    <button type="button" class="su-btn" :disabled="saving || !picked[item.publicId]" @click="link(item)">
                        {{ t('taxPage.assessments.link') }}
                    </button>
                </div>
                <p
                    v-if="!readonly && proposals[item.publicId] && picked[item.publicId] === proposals[item.publicId]"
                    class="tax-fiche__detail"
                    data-test="tax-assessment-proposed"
                >
                    {{ t('taxPage.installments.proposed') }}
                </p>
                <p v-if="item.filePublicId" class="tax-fiche__detail" data-test="tax-assessment-file">
                    <button
                        type="button"
                        class="tax-fiche__open"
                        @click="emit('open', { filePublicId: item.filePublicId, fileName: item.fileName ?? '' })"
                    >
                        {{ displayFileName(item.filePublicId, item.fileName, t('vault.unreadable')) }}
                    </button>
                </p>
                <p v-if="item.note" class="tax-fiche__detail">{{ item.note }}</p>
            </div>
            <template v-if="!readonly">
                <button type="button" class="su-btn" :disabled="saving" @click="edit(item)">{{ t('taxPage.assessments.edit') }}</button>
                <button type="button" class="su-btn" :disabled="saving" @click="remove(item)">
                    {{ t('taxPage.assessments.remove') }}
                </button>
            </template>
        </article>

        <p v-if="data.settleSuggested && !readonly" class="tax-check" data-test="tax-assessments-settle-suggested">
            {{ t('taxPage.assessments.settleSuggested') }}
        </p>

        <div v-if="data.items.length && !readonly" class="tax-form__actions">
            <button v-if="data.status === 'taxee'" type="button" class="su-btn" :disabled="saving" @click="setStatus('contestee')">
                {{ t('taxPage.assessments.contest') }}
            </button>
            <button v-if="data.status === 'taxee'" type="button" class="su-btn" :disabled="saving" @click="setStatus('soldee')">
                {{ t('taxPage.assessments.settle') }}
            </button>
            <button
                v-if="data.status === 'soldee' || data.status === 'contestee'"
                type="button"
                class="su-btn"
                :disabled="saving"
                @click="setStatus('taxee')"
            >
                {{ t('taxPage.assessments.reopen') }}
            </button>
        </div>

        <form v-if="filed && !readonly" class="tax-form" @submit.prevent="save">
            <div class="tax-form__actions">
                <input
                    ref="pdfInput"
                    type="file"
                    accept="application/pdf,.pdf,image/*"
                    :aria-label="t('taxPage.assessments.read.button')"
                    class="d-none"
                    data-test="tax-assessment-pdf-input"
                    @change="readPdf"
                />
                <button type="button" class="su-btn" :disabled="saving || reading" @click="pdfInput?.click()">
                    {{ reading ? t('taxPage.assessments.read.reading') : t('taxPage.assessments.read.button') }}
                </button>
            </div>
            <p class="tax-muted">{{ t('taxPage.assessments.read.hint') }}</p>
            <ul v-if="readNotes.length" class="tax-pillar3a__list" data-test="tax-assessment-read" aria-live="polite">
                <li v-for="(note, index) in readNotes" :key="index" :class="{ 'tax-check is-toCheck': note.warn }">{{ note.text }}</li>
            </ul>
            <div class="tax-form__row">
                <label :for="`${fieldId}-kind-label`" class="tax-form__label">{{ t('taxPage.assessments.kindLabel') }}</label>
                <div class="tax-form__field">
                    <AppSelectField
                        :id="`${fieldId}-kind-label`"
                        v-model="draft.kind"
                        :items="kindItems"
                        color="primary"
                        variant="outlined"
                        hide-details
                    />
                </div>
            </div>
            <div class="tax-form__row">
                <label :for="`${fieldId}-competence-label`" class="tax-form__label">{{ t('taxPage.assessments.competenceLabel') }}</label>
                <div class="tax-form__field">
                    <AppSelectField
                        :id="`${fieldId}-competence-label`"
                        v-model="draft.competence"
                        :items="competenceItems"
                        color="primary"
                        variant="outlined"
                        hide-details
                    />
                </div>
            </div>
            <div class="tax-form__row">
                <label :for="`${fieldId}-issued-label`" class="tax-form__label">{{ t('taxPage.assessments.issuedLabel') }}</label>
                <div class="tax-form__field">
                    <AppTextField
                        :id="`${fieldId}-issued-label`"
                        v-model="draft.issuedAt"
                        type="date"
                        color="primary"
                        variant="outlined"
                        hide-details
                    />
                </div>
            </div>
            <div class="tax-form__row">
                <div class="su-label-tip">
                    <label :for="`${fieldId}-income-label`" class="tax-form__label">{{ t('taxPage.assessments.incomeLabel') }}</label
                    ><GlossaryTip term="taxableIncome" />
                </div>
                <div class="tax-form__field">
                    <AppTextField
                        :id="`${fieldId}-income-label`"
                        v-model="draft.taxableIncome"
                        inputmode="decimal"
                        color="primary"
                        variant="outlined"
                        hide-details
                    />
                </div>
            </div>
            <div class="tax-form__row">
                <label :for="`${fieldId}-wealth-label`" class="tax-form__label">{{ t('taxPage.assessments.wealthLabel') }}</label>
                <div class="tax-form__field">
                    <AppTextField
                        :id="`${fieldId}-wealth-label`"
                        v-model="draft.taxableWealth"
                        inputmode="decimal"
                        color="primary"
                        variant="outlined"
                        hide-details
                    />
                </div>
            </div>
            <div class="tax-form__row">
                <label :for="`${fieldId}-total-tax-label`" class="tax-form__label">{{ t('taxPage.assessments.totalTaxLabel') }}</label>
                <div class="tax-form__field">
                    <AppTextField
                        :id="`${fieldId}-total-tax-label`"
                        v-model="draft.totalTax"
                        inputmode="decimal"
                        color="primary"
                        variant="outlined"
                        hide-details
                    />
                </div>
            </div>
            <div class="tax-form__row">
                <label :for="`${fieldId}-installments-label`" class="tax-form__label">{{
                    t('taxPage.assessments.installmentsLabel')
                }}</label>
                <div class="tax-form__field">
                    <AppTextField
                        :id="`${fieldId}-installments-label`"
                        v-model="draft.installmentsPaid"
                        inputmode="decimal"
                        :hint="t('taxPage.assessments.installmentsHint')"
                        persistent-hint
                        color="primary"
                        variant="outlined"
                    />
                </div>
            </div>
            <div class="tax-form__row">
                <label :for="`${fieldId}-interest-label`" class="tax-form__label">{{ t('taxPage.assessments.interestLabel') }}</label>
                <div class="tax-form__field">
                    <AppTextField
                        :id="`${fieldId}-interest-label`"
                        v-model="draft.interest"
                        inputmode="decimal"
                        color="primary"
                        variant="outlined"
                        hide-details
                    />
                </div>
            </div>
            <div class="tax-form__row">
                <label :for="`${fieldId}-balance-label`" class="tax-form__label">{{ t('taxPage.assessments.balanceLabel') }}</label>
                <div class="tax-form__field">
                    <AppTextField
                        :id="`${fieldId}-balance-label`"
                        v-model="draft.balance"
                        inputmode="decimal"
                        :hint="t('taxPage.assessments.balanceHint')"
                        persistent-hint
                        color="primary"
                        variant="outlined"
                    />
                </div>
            </div>
            <div class="tax-form__row">
                <label :for="`${fieldId}-due-label`" class="tax-form__label">{{ t('taxPage.assessments.dueLabel') }}</label>
                <div class="tax-form__field">
                    <AppTextField
                        :id="`${fieldId}-due-label`"
                        v-model="draft.paymentDueDate"
                        type="date"
                        color="primary"
                        variant="outlined"
                        hide-details
                    />
                </div>
            </div>
            <div class="tax-form__row">
                <label :for="`${fieldId}-note-label`" class="tax-form__label">{{ t('taxPage.assessments.noteLabel') }}</label>
                <div class="tax-form__field">
                    <AppTextField
                        :id="`${fieldId}-note-label`"
                        v-model="draft.note"
                        maxlength="255"
                        color="primary"
                        variant="outlined"
                        hide-details
                    />
                </div>
            </div>
            <div class="tax-form__row">
                <label :for="`${fieldId}-file-label`" class="tax-form__label">{{ t('taxPage.assessments.fileLabel') }}</label>
                <div class="tax-form__field">
                    <AppSelectField
                        :id="`${fieldId}-file-label`"
                        v-model="draft.filePublicId"
                        :items="fileItems"
                        clearable
                        color="primary"
                        variant="outlined"
                        hide-details
                    />
                    <p v-if="joint && vault.exists" class="tax-fiche__detail" data-test="joint-files-note">
                        {{ t('taxPage.joint.files') }}
                    </p>
                </div>
            </div>
            <div v-for="(row, index) in draft.deviations" :key="index" class="tax-form__row">
                <label :for="`${fieldId}-deviation-line-${index}`" class="tax-form__label">{{
                    t('taxPage.assessments.deviationLine')
                }}</label>
                <div class="tax-form__field">
                    <AppSelectField
                        :id="`${fieldId}-deviation-line-${index}`"
                        v-model="row.code"
                        :items="lineItems"
                        color="primary"
                        variant="outlined"
                        hide-details
                    />
                    <AppTextField
                        v-model="row.assessed"
                        :label="t('taxPage.assessments.deviationAssessed')"
                        inputmode="decimal"
                        color="primary"
                        variant="outlined"
                        hide-details
                    />
                    <button type="button" class="su-btn" @click="removeDeviation(index)">
                        {{ t('taxPage.assessments.removeDeviation') }}
                    </button>
                </div>
            </div>
            <div class="tax-form__actions">
                <button type="button" class="su-btn" :disabled="saving" @click="addDeviation">
                    {{ t('taxPage.assessments.addDeviation') }}
                </button>
                <button v-if="editing" type="button" class="su-btn" :disabled="saving" @click="cancelEdit">
                    {{ t('taxPage.assessments.cancelEdit') }}
                </button>
                <button type="submit" class="su-btn" :disabled="saving">
                    {{ editing ? t('taxPage.assessments.update') : t('taxPage.assessments.add') }}
                </button>
            </div>
        </form>
    </section>
</template>
