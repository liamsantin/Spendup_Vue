<script setup lang="ts">
/**
 * Choix du compte + fichier (+ modèle et moyen de paiement par défaut optionnels) → `POST /api/imports`.
 * N’écrit aucune transaction : ouvre ensuite l’écran de mapping ou de revue.
 */
import { computed, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { CloudUploadIcon, FileSpreadsheetIcon, FileTextIcon, LockIcon, XIcon } from 'vue-tabler-icons';
import { vAnnounce } from '@/app/a11y/announcer';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import { getErrorMessage } from '@/utils/errors/app-error';
import { useAccountsStore } from '@/features/accounts/stores/accounts-store';
import { fileSizeParts } from '@/features/files/format';
import { usePaymentMethodsStore } from '@/features/payment-methods/stores/payment-methods-store';
import { canWriteTransactions } from '@/features/transactions/rights';
import { validateImportFile } from '@/features/imports/format';
import { IMPORT_PDF_ACCEPT, IMPORT_PDF_MAX_BYTES, isPdfFileName, pdfStatementImportFile } from '@/features/imports/pdf-statement';
import { readStatement } from '@/features/ocr/readers/account-statement';
import { useDocumentReading } from '@/features/ocr/useDocumentReading';
import { selectableTemplates } from '@/features/imports/mapping';
import { useImportsStore } from '@/features/imports/stores/imports-store';
import { IMPORT_ACCEPT, IMPORT_ACCEPT_DEMO, type Import, type ImportMapping, type ImportSourceType } from '@/features/imports/types';
import { demoActive } from '@/features/demo/session';
import GlossaryTip from '@/features/glossary/components/GlossaryTip.vue';

const props = defineProps<{
    modelValue: boolean;
    defaultAccountPublicId?: string | null;
}>();

const emit = defineEmits<{
    'update:modelValue': [value: boolean];
    created: [item: Import];
}>();

const { t, locale } = useI18n();
const store = useImportsStore();
const accountsStore = useAccountsStore();
const paymentMethodsStore = usePaymentMethodsStore();

const accountPublicId = ref('');
const templatePublicId = ref('');
const paymentMethodPublicId = ref('');
const file = ref<File | null>(null);
const sourceType = ref<ImportSourceType | null>(null);
const fileError = ref<string | null>(null);
const localError = ref<string | null>(null);
const dragging = ref(false);
const inputRef = ref<HTMLInputElement | null>(null);
/** Erreur de fichier : annoncée à son apparition et reliée au bouton du fichier (WCAG 3.3.1). */
const fileErrorId = useId();

/**
 * Relevé PDF (lot 4, phase 6) : lu sur l'appareil, ses opérations deviennent un CSV en mémoire envoyé avec un mapping
 * fixe. Le PDF n'est jamais envoyé ; les lignes passent par la même revue qu'un CSV.
 */
type PdfStatementImport = { file: File; mapping: ImportMapping; count: number; doubtful: number };
const pdfReading = useDocumentReading<File, PdfStatementImport>(async (pdf, signal) => {
    const statement = await readStatement(pdf, { locale: locale.value, signal });
    if (!statement) return null;
    const { file: csv, mapping } = pdfStatementImportFile(statement, pdf.name);
    return { file: csv, mapping, count: statement.rows.length, doubtful: statement.rows.filter((row) => row.doubtful).length };
});
const isPdf = computed(() => !!file.value && isPdfFileName(file.value.name));
const accept = computed(() => `${demoActive.value ? IMPORT_ACCEPT_DEMO : IMPORT_ACCEPT},${IMPORT_PDF_ACCEPT}`);

watch(pdfReading.failed, (failed) => {
    if (failed && isPdf.value) fileError.value = t('importsPage.upload.pdf.nothing');
});

const open = computed({
    get: () => props.modelValue,
    set: (value: boolean) => emit('update:modelValue', value)
});

const writableAccounts = computed(() => accountsStore.accounts.filter((account) => canWriteTransactions(account)));
const accountItems = computed(() => writableAccounts.value.map((account) => ({ title: account.name, value: account.publicId })));

const templateItems = computed(() => [
    { title: t('importsPage.upload.autoDetect'), value: '' },
    ...selectableTemplates(store.templates, sourceType.value).map((item) => ({
        title: item.isSystem ? `${item.name} · ${t('importsPage.templates.system')}` : item.name,
        value: item.publicId
    }))
]);

/** Relevé camt : son IBAN désigne le compte. Un choix fait à la main l'emporte. */
const isCamt = computed(() => sourceType.value === 'camt');
const accountChosen = ref(false);
const accountChoice = computed({
    get: () => accountPublicId.value,
    set: (value: string) => {
        accountChosen.value = true;
        accountPublicId.value = value;
    }
});
const accountChoices = computed(() => [
    ...(isCamt.value ? [{ title: t('importsPage.upload.camt.account'), value: '' }] : []),
    ...accountItems.value
]);

/** Moyens actifs du compte choisi (relevé de carte : tout le fichier est payé avec la même carte). */
const paymentMethodItems = computed(() => [
    { title: t('importsPage.upload.noPaymentMethod'), value: '' },
    ...paymentMethodsStore.items
        .filter((item) => item.accountPublicId === accountPublicId.value && item.isActive)
        .map((item) => ({ title: item.label, value: item.publicId }))
]);

const fileSizeLabel = computed(() => {
    if (!file.value) return '';
    const parts = fileSizeParts(file.value.size);
    return t(`filesPage.size.${parts.unit}`, { n: parts.n });
});

const canSubmit = computed(
    () =>
        !!file.value &&
        !fileError.value &&
        (!!accountPublicId.value || isCamt.value) &&
        !store.acting &&
        (!isPdf.value || (!!pdfReading.result.value && !pdfReading.reading.value))
);

function defaultAccount(): string {
    const preferred = props.defaultAccountPublicId?.trim();
    if (preferred && writableAccounts.value.some((account) => account.publicId === preferred)) return preferred;
    return (writableAccounts.value.find((account) => account.isPrimary) ?? writableAccounts.value[0])?.publicId ?? '';
}

function resetForm() {
    accountPublicId.value = defaultAccount();
    accountChosen.value = false;
    templatePublicId.value = '';
    paymentMethodPublicId.value = '';
    file.value = null;
    sourceType.value = null;
    fileError.value = null;
    localError.value = null;
    dragging.value = false;
}

watch(
    () => props.modelValue,
    async (value) => {
        if (!value) return;
        resetForm();
        await Promise.all([accountsStore.loadAccounts().catch(() => undefined), store.loadTemplates().catch(() => undefined)]);
        if (!accountPublicId.value && !isCamt.value) accountPublicId.value = defaultAccount();
        // Même compte qu’à la dernière ouverture : le watch du compte ne se redéclenche pas.
        loadPaymentMethods(accountPublicId.value);
    }
);

function loadPaymentMethods(value: string) {
    if (value) void paymentMethodsStore.loadList({ accountPublicId: value }).catch(() => undefined);
}

watch(accountPublicId, (value) => {
    // Un moyen d’un autre compte → 400 : on le retire au changement de compte.
    paymentMethodPublicId.value = '';
    if (open.value) loadPaymentMethods(value);
});

function fileErrorText(code: string, maxBytes?: number): string {
    if (code === 'tooLarge' && maxBytes) {
        const parts = fileSizeParts(maxBytes);
        return t('importsPage.upload.errors.tooLarge', { max: t(`filesPage.size.${parts.unit}`, { n: parts.n }) });
    }
    return t(`importsPage.upload.errors.${code}`);
}

/** Le compte prérempli ne vaut pas pour un relevé camt, qui dit lui-même duquel il vient. */
watch(isCamt, (camt) => {
    if (accountChosen.value && accountPublicId.value) return;
    accountPublicId.value = camt ? '' : defaultAccount();
    accountChosen.value = false;
});

function pick(next: File | null) {
    localError.value = null;
    pdfReading.clear();
    if (next && isPdfFileName(next.name)) {
        file.value = next;
        sourceType.value = null;
        templatePublicId.value = '';
        if (next.size === 0) fileError.value = t('importsPage.upload.errors.empty');
        else if (next.size > IMPORT_PDF_MAX_BYTES) fileError.value = fileErrorText('tooLarge', IMPORT_PDF_MAX_BYTES);
        else {
            fileError.value = null;
            void pdfReading.read(next);
        }
        return;
    }
    const check = validateImportFile(next, { noExcel: demoActive.value });
    file.value = next;
    if (!check.ok) {
        sourceType.value = null;
        fileError.value = next ? fileErrorText(check.code, check.maxBytes) : null;
        return;
    }
    fileError.value = null;
    // Un modèle d’un autre type → 400 : on le retire si le format change.
    if (sourceType.value !== check.sourceType) templatePublicId.value = '';
    sourceType.value = check.sourceType;
}

function onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const selected = input.files?.[0] ?? null;
    input.value = '';
    pick(selected);
}

function onDrop(event: DragEvent) {
    dragging.value = false;
    const dropped = event.dataTransfer?.files?.[0] ?? null;
    if (dropped) pick(dropped);
}

function clearFile() {
    pick(null);
}

/** Démo : relevé d'exemple fabriqué dans l'onglet. */
async function useSample() {
    const { demoSampleStatementFile } = await import('@/features/demo/imports/sample');
    pick(demoSampleStatementFile(t('importsPage.upload.demo.sampleName')));
}

/** Démo : relevé camt d'exemple du compte courant, avec ses soldes. */
async function useCamtSample() {
    const { demoSampleCamtFile } = await import('@/features/demo/imports/sample-camt');
    pick(demoSampleCamtFile(t('importsPage.upload.demo.camtSampleName')));
}

/** Démo : relevé PDF d'exemple (mêmes opérations), lu sur l'appareil comme un vrai (lot 4, principe 8). */
async function usePdfSample() {
    const { demoOcrSampleFile } = await import('@/features/demo/ocr-samples/documents');
    pick(demoOcrSampleFile('statement', t('ocr.demoSample.fileName')));
}

async function downloadSample() {
    const { downloadDemoSampleStatement } = await import('@/features/demo/imports/sample');
    downloadDemoSampleStatement(t('importsPage.upload.demo.sampleName'));
}

async function onSubmit() {
    if (!canSubmit.value || !file.value) return;
    localError.value = null;
    try {
        const pdf = isPdf.value ? pdfReading.result.value : null;
        if (isPdf.value && !pdf) return;
        const created = await store.uploadImport({
            file: pdf ? pdf.file : file.value,
            mapping: pdf ? pdf.mapping : null,
            accountPublicId: accountPublicId.value || null,
            importTemplatePublicId: pdf ? null : templatePublicId.value || null,
            paymentMethodPublicId: paymentMethodPublicId.value || null
        });
        emit('created', created);
        open.value = false;
    } catch (e: unknown) {
        localError.value = getErrorMessage(e);
    }
}
</script>

<template>
    <AppModalBase
        v-model="open"
        :title="t('importsPage.upload.title')"
        :subtitle="t('importsPage.upload.subtitle')"
        :max-width="560"
        :height="680"
    >
        <AppAlert v-if="localError" type="error" class="mb-4" closable @dismiss="localError = null">{{ localError }}</AppAlert>
        <AppAlert v-if="!writableAccounts.length && accountsStore.accounts.length" type="info" class="mb-4">
            {{ t('importsPage.upload.noWritableAccount') }}
        </AppAlert>

        <div class="import-upload">
            <AppSelect
                v-model="accountChoice"
                :items="accountChoices"
                :label="t('importsPage.upload.account')"
                :disabled="store.acting || !accountItems.length"
                :hint="isCamt ? t('importsPage.upload.camt.hint') : undefined"
                :persistent-hint="isCamt"
                :hide-details="!isCamt"
                float-label
            />

            <!-- eslint-disable-next-line vuejs-accessibility/no-static-element-interactions -- zone de dépôt ; au clavier, le bouton Parcourir -->
            <div
                class="import-upload__drop"
                :class="{ 'is-dragging': dragging, 'has-file': !!file, 'has-error': !!fileError }"
                @dragenter.prevent="dragging = true"
                @dragover.prevent="dragging = true"
                @dragleave.prevent="dragging = false"
                @drop.prevent="onDrop"
            >
                <template v-if="file">
                    <span class="import-upload__file-icon">
                        <FileSpreadsheetIcon v-if="sourceType === 'excel'" :size="18" stroke-width="1.7" />
                        <FileTextIcon v-else :size="18" stroke-width="1.7" />
                    </span>
                    <span class="import-upload__file">
                        <span class="import-upload__file-name">{{ file.name }}</span>
                        <span class="import-upload__file-size">{{ fileSizeLabel }}</span>
                    </span>
                    <button
                        type="button"
                        class="su-orb"
                        :disabled="store.acting"
                        :aria-label="t('importsPage.upload.clearFile')"
                        :aria-describedby="fileError ? fileErrorId : undefined"
                        @click="clearFile"
                    >
                        <XIcon :size="16" stroke-width="1.7" />
                    </button>
                </template>
                <button v-else type="button" class="import-upload__pick" :disabled="store.acting" @click="inputRef?.click()">
                    <CloudUploadIcon :size="24" stroke-width="1.5" />
                    <span class="import-upload__pick-title">{{ t('importsPage.upload.pick') }}</span>
                    <span class="import-upload__pick-hint">{{
                        demoActive ? t('importsPage.upload.formatsDemo') : t('importsPage.upload.formats')
                    }}</span>
                </button>
                <input
                    ref="inputRef"
                    tabindex="-1"
                    aria-hidden="true"
                    type="file"
                    class="d-none"
                    :accept="accept"
                    @change="onFileSelected"
                />
            </div>
            <p v-if="fileError" :id="fileErrorId" v-announce="'assertive'" class="import-upload__error">{{ fileError }}</p>
            <AppAlert v-if="isPdf && pdfReading.reading.value" type="info">{{ t('ocr.reading') }}</AppAlert>
            <AppAlert v-else-if="isPdf && pdfReading.result.value" type="info">
                {{ t('importsPage.upload.pdf.found', { n: pdfReading.result.value.count }, pdfReading.result.value.count) }}
                <template v-if="pdfReading.result.value.doubtful">
                    {{ t('importsPage.upload.pdf.doubtful', { n: pdfReading.result.value.doubtful }, pdfReading.result.value.doubtful) }}
                </template>
            </AppAlert>

            <div v-if="demoActive" class="import-upload__demo">
                <p class="import-upload__promise">
                    <LockIcon :size="16" stroke-width="1.7" />
                    <span>{{ t('importsPage.upload.demo.promise') }}</span>
                </p>
                <p v-if="!file" class="import-upload__sample">
                    {{ t('importsPage.upload.demo.sample') }}
                    <button type="button" class="su-link" :disabled="store.acting" @click="useSample">
                        {{ t('importsPage.upload.demo.useSample') }}
                    </button>
                    {{ ' ' }}
                    <button type="button" class="su-link" :disabled="store.acting" @click="useCamtSample">
                        {{ t('importsPage.upload.demo.useCamtSample') }}
                    </button>
                    {{ ' ' }}
                    <button type="button" class="su-link" :disabled="store.acting" @click="usePdfSample">
                        {{ t('importsPage.upload.demo.usePdfSample') }}
                    </button>
                    ·
                    <button type="button" class="su-link" @click="downloadSample">{{ t('importsPage.upload.demo.downloadSample') }}</button>
                </p>
            </div>

            <AppSelect
                v-if="!isCamt"
                v-model="templatePublicId"
                :items="templateItems"
                :label="t('importsPage.upload.template')"
                :disabled="store.acting || !sourceType"
                :hint="
                    isPdf
                        ? t('importsPage.upload.pdf.templateHint')
                        : sourceType
                          ? t('importsPage.upload.templateHint')
                          : t('importsPage.upload.templateNeedsFile')
                "
                persistent-hint
                float-label
                searchable
                :search-placeholder="t('importsPage.upload.templateSearch')"
            />

            <AppSelect
                v-if="accountPublicId || !isCamt"
                v-model="paymentMethodPublicId"
                :items="paymentMethodItems"
                :label="t('importsPage.upload.paymentMethod')"
                :disabled="store.acting || !accountPublicId"
                :hint="t('importsPage.upload.paymentMethodHint')"
                persistent-hint
                float-label
                searchable
                :search-placeholder="t('importsPage.lines.edit.paymentMethodSearch')"
            />

            <ul class="import-upload__notes">
                <li>{{ t('importsPage.upload.notes.noWrite') }}</li>
                <li>{{ t('importsPage.upload.notes.camt') }}<GlossaryTip term="camt053" /></li>
                <li>{{ t('importsPage.upload.notes.limits') }}</li>
                <li>{{ t('importsPage.upload.notes.transfers') }}</li>
                <li v-if="demoActive">{{ t('importsPage.upload.demo.reload') }}</li>
            </ul>
        </div>

        <template #footer="{ close }">
            <button type="button" class="su-btn su-btn--ghost" :disabled="store.acting" @click="close">{{ t('common.cancel') }}</button>
            <button type="button" class="su-btn su-btn--ink" :disabled="!canSubmit" @click="onSubmit">
                <span v-if="store.acting" class="su-spin" />
                {{ t('importsPage.upload.submit') }}
            </button>
        </template>
    </AppModalBase>
</template>

<style scoped>
/* Zone de dépôt : cadre 1 px noir en pointillés, carré, sans fond ; fichier choisi = cadre plein. */
.import-upload {
    display: flex;
    flex-direction: column;
    gap: 20px;
}

.import-upload__drop {
    display: flex;
    align-items: center;
    gap: 14px;
    min-height: 132px;
    padding: 14px;
    border: 1px dashed var(--ink);
    border-radius: 0;
    background: transparent;
    transition:
        border-color 0.15s var(--ease),
        background 0.15s var(--ease);
}

.import-upload__drop.is-dragging {
    border-color: var(--blue-btn);
    background: var(--blue-soft);
}

.import-upload__drop.has-file {
    min-height: 72px;
    border-style: solid;
}

.import-upload__drop.has-error {
    border-color: var(--danger);
}

.import-upload__pick {
    appearance: none;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    width: 100%;
    min-height: 100px;
    border: 0;
    background: transparent;
    color: var(--ink);
    font: inherit;
    cursor: pointer;
}

.import-upload__pick:focus-visible {
    outline: 2px solid var(--ink);
    outline-offset: 2px;
}

.import-upload__pick:disabled {
    cursor: default;
    opacity: 0.6;
}

.import-upload__pick-title {
    font-size: 14px;
    font-weight: 700;
    color: var(--ink);
}

.import-upload__pick-hint {
    font-size: 13px;
    color: var(--gray);
}

/* pictogramme du fichier dans un carré 36 px teinté */
.import-upload__file-icon {
    display: grid;
    place-items: center;
    flex: none;
    width: 36px;
    height: 36px;
    border-radius: 0;
    background: var(--t-blue-bg);
    color: var(--t-blue-ink);
}

.import-upload__file {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-width: 0;
}

.import-upload__file-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 700;
}

.import-upload__file-size {
    font-size: 13px;
    color: var(--gray);
}

.import-upload__error {
    margin: -12px 0 0;
    color: var(--danger);
    font-size: 12.5px;
}

/* Démo : la promesse, puis le relevé d'exemple. */
.import-upload__demo {
    display: flex;
    flex-direction: column;
    gap: 6px;
}

.import-upload__promise {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    margin: 0;
    color: var(--ink);
    font-size: 13.5px;
    font-weight: 600;
    line-height: 1.45;
}

.import-upload__promise svg {
    flex: none;
    margin-top: 1px;
}

.import-upload__sample {
    margin: 0;
    color: var(--gray);
    font-size: 13px;
}

.import-upload__sample button.su-link {
    appearance: none;
    border: 0;
    background: none;
    padding: 0;
    cursor: pointer;
}

.import-upload__notes {
    margin: 0;
    padding-left: 18px;
    font-size: 13px;
    line-height: 1.5;
    color: var(--gray);
}
</style>
