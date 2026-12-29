<script setup lang="ts">
/**
 * Envoi d’un objet (roadmap Échanges, phases 3 à 5 et 8) : un fichier, une fiche tiers, un modèle de catégories, de
 * budget ou d’import, des règles, une charge récurrente, une dépense à partager, un objectif, des tags, ou le résultat
 * d’un outil (fixé par l’outil).
 * Choix du destinataire (ami ou membre du foyer) et/ou de l’objet, note facultative. Une copie est remise si l’autre
 * accepte.
 */
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import { getErrorMessage } from '@/utils/errors/app-error';
import { getFriendDisplayName, getFriendDisplayNameFromItem } from '@/features/friends';
import { listAllFriends } from '@/features/friends/list-all';
import { familyApi } from '@/features/family';
import { buildDebtorChoices } from '@/features/shared-debts/debtors';
import { filesApi } from '@/features/files/api';
import { FILE_PAGE_SIZE_MAX, type FileDto } from '@/features/files/types';
import { decryptFileFields } from '@/features/files/vault-fields';
import { tiersApi } from '@/features/tiers/api';
import { TIER_PAGE_SIZE_MAX, type Tier } from '@/features/tiers/types';
import { isCipher } from '@/features/vault/crypto';
import { categoriesApi } from '@/features/categories/api';
import type { Category } from '@/features/categories/types';
import { budgetsApi } from '@/features/budgets/api';
import { importTemplatesApi } from '@/features/imports/api';
import { categorizationRulesApi } from '@/features/categorization-rules/api';
import { recurringExpensesApi } from '@/features/recurring-payments/api';
import { RECURRING_PAGE_SIZE_MAX } from '@/features/recurring-payments/types';
import { readAllPages } from '@/utils/helpers/paging';
import { transactionsApi } from '@/features/transactions/api';
import { parseSplitAmount } from '@/features/transactions/split';
import { savingsGoalsApi } from '@/features/savings-goals/api';
import { contractsApi } from '@/features/contracts/api';
import { tagsApi } from '@/features/tags/api';
import { formatSharedDebtAmount } from '@/features/shared-debts/format';
import { resolveFormatLocale } from '@/features/user-settings/display-preferences';
import { canSendFile } from '@/features/exchanges/format';
import { useExchangesStore } from '@/features/exchanges/stores/exchanges-store';
import {
    EXCHANGE_BUDGET_LINES_MAX,
    EXCHANGE_NOTE_MAX,
    EXCHANGE_RULES_MAX,
    EXCHANGE_SEND_KINDS,
    EXCHANGE_TAGS_MAX,
    type ExchangeEntry,
    type ExchangeSendKind,
    type ExchangeToolResult,
    type SendExchangeRequest
} from '@/features/exchanges/types';
import AppCheckboxField from '@/components/shared/checkbox/AppCheckboxField.vue';
import AppTextarea from '@/components/shared/textarea/AppTextarea.vue';

/** Nature affichée : celles qu’on choisit, plus le résultat d’outil fixé par l’outil. */
type ModalKind = ExchangeSendKind | 'toolResult';
type Choice = { title: string; value: string };
/** Dépense choisie pour un partage : son montant borne la part. */
type ShareableExpense = { publicId: string; label: string; amount: number; currency: string; operationDate?: string };

const props = defineProps<{
    modelValue: boolean;
    /** Fichier déjà choisi (menu d’un fichier). */
    file?: Pick<FileDto, 'publicId' | 'nameOriginal'> | null;
    /** Tiers déjà choisi (fiche d’un tiers). */
    tier?: Pick<Tier, 'publicId' | 'name' | 'notes'> | null;
    /** Catégorie déjà choisie (arbre des catégories) : elle part avec ses sous-catégories. */
    category?: Pick<Category, 'publicId' | 'name'> | null;
    /** Page des budgets : modèle de budget, ces budgets cochés d’avance (liste vide : aucun). */
    budgets?: string[] | null;
    /** Destinataire déjà choisi (fiche d’une personne) ; absent : choix parmi amis et membres du foyer. */
    recipientPublicId?: string | null;
    recipientName?: string | null;
    /** Nature proposée à l’ouverture (barre d’envoi d’une conversation) ; reste modifiable. */
    initialKind?: ExchangeSendKind | null;
    /** Modèle d’import déjà choisi. */
    importTemplate?: { publicId: string; name: string } | null;
    /** Règles cochées d’avance (liste vide : aucune). */
    rules?: string[] | null;
    /** Charge récurrente déjà choisie. */
    recurringExpense?: { publicId: string; name: string } | null;
    /** Dépense déjà choisie pour un partage. */
    expense?: ShareableExpense | null;
    /** Objectif d’épargne déjà choisi. */
    savingsGoal?: { publicId: string; name: string } | null;
    /** Tags cochés d’avance (liste vide : aucun). */
    tags?: string[] | null;
    /** Contrat déjà choisi (envoyé comme modèle). */
    contract?: { publicId: string; name: string } | null;
    /** Résultat d’un outil, calculé par l’outil : seul le destinataire et la note se choisissent. */
    toolResult?: ExchangeToolResult | null;
}>();

const emit = defineEmits<{
    'update:modelValue': [value: boolean];
    sent: [entry: ExchangeEntry];
}>();

const { t, locale } = useI18n();
const store = useExchangesStore();

const open = computed({
    get: () => props.modelValue,
    set: (value: boolean) => emit('update:modelValue', value)
});

/** Objet fixé par l’appelant : pas de choix de nature. */
const fixedKind = computed<ModalKind | null>(() => {
    if (props.file) return 'file';
    if (props.tier) return 'tier';
    if (props.category) return 'categoryTemplate';
    if (props.budgets) return 'budgetTemplate';
    if (props.importTemplate) return 'importTemplate';
    if (props.rules) return 'categorizationRules';
    if (props.recurringExpense) return 'recurringExpense';
    if (props.expense) return 'expenseShare';
    if (props.savingsGoal) return 'savingsGoal';
    if (props.tags) return 'tags';
    if (props.toolResult) return 'toolResult';
    if (props.contract) return 'contract';
    return null;
});
const kind = ref<ModalKind>('file');
const recipient = ref('');
const filePublicId = ref('');
const tierPublicId = ref('');
const categoryPublicId = ref('');
const budgetPublicIds = ref<string[]>([]);
const importTemplatePublicId = ref('');
const rulePublicIds = ref<string[]>([]);
const recurringPublicId = ref('');
const expensePublicId = ref('');
const shareAmount = ref('');
const dueDate = ref('');
const goalPublicId = ref('');
const tagPublicIds = ref<string[]>([]);
const contractPublicId = ref('');
const includeNote = ref(false);
const note = ref('');
const sending = ref(false);
const error = ref<string | null>(null);
const recipientItems = ref<{ title: string; value: string }[]>([]);
const fileItems = ref<{ title: string; value: string }[]>([]);
const tierItems = ref<{ title: string; value: string }[]>([]);
const categoryItems = ref<{ title: string; value: string }[]>([]);
const budgetItems = ref<{ title: string; value: string }[]>([]);
const importTemplateItems = ref<Choice[]>([]);
const ruleItems = ref<Choice[]>([]);
const recurringItems = ref<Choice[]>([]);
const expenses = ref<ShareableExpense[]>([]);
const goalItems = ref<Choice[]>([]);
const tagItems = ref<Choice[]>([]);
const contractItems = ref<Choice[]>([]);
const loadingChoices = ref(false);
const loaded = new Set<ModalKind>();
let filesLoaded = false;
let tiersLoaded = false;
let categoriesLoaded = false;
let budgetsLoaded = false;

async function loadRecipients() {
    const [friends, members] = await Promise.all([
        listAllFriends().catch(() => []),
        familyApi
            .get()
            .then((family) => (family ? familyApi.members() : null))
            .then((list) => (list?.members ?? []).filter((member) => !member.isMe))
            .catch(() => [])
    ]);
    recipientItems.value = buildDebtorChoices(
        friends.map((friend) => ({ publicId: friend.user.publicId, name: getFriendDisplayNameFromItem(friend) })),
        members.map((member) => ({ publicId: member.user.publicId, name: getFriendDisplayName(member.user) }))
    ).map((choice) => ({ title: `${choice.name} · ${t(`exchanges.send.kinds.${choice.kind}`)}`, value: choice.publicId }));
}

async function loadFiles() {
    if (filesLoaded) return;
    // toutes les pages du dossier personnel (au-delà des 200 premiers)
    const files = await readAllPages((page) => filesApi.list({ page, pageSize: FILE_PAGE_SIZE_MAX }));
    const readable = await Promise.all(files.map(decryptFileFields));
    fileItems.value = readable.filter(canSendFile).map((file) => ({ title: file.nameOriginal, value: file.publicId }));
    filesLoaded = true;
}

async function loadTiers() {
    if (tiersLoaded) return;
    const tiers = await readAllPages((page) => tiersApi.list({ page, pageSize: TIER_PAGE_SIZE_MAX }));
    tierItems.value = tiers.map((tier) => ({ title: tier.name, value: tier.publicId }));
    tiersLoaded = true;
}

/** Racines puis sous-catégories (« Logement › Loyer ») : une racine part avec ses sous-catégories. */
async function loadCategories() {
    if (categoriesLoaded) return;
    const list = await categoriesApi.list();
    categoryItems.value = (list.items ?? []).flatMap((root) => [
        { title: root.name, value: root.publicId },
        ...(root.children ?? []).map((child) => ({ title: `${root.name} › ${child.name}`, value: child.publicId }))
    ]);
    categoriesLoaded = true;
}

async function loadBudgets() {
    if (budgetsLoaded) return;
    const list = await budgetsApi.list();
    budgetItems.value = (list.items ?? []).map((budget) => ({ title: budget.name, value: budget.publicId }));
    budgetsLoaded = true;
}

function money(amount: number, currency: string) {
    return formatSharedDebtAmount(amount, currency, resolveFormatLocale(locale.value));
}

/** Objets des natures de la phase 8, chargés une fois par ouverture. */
async function loadMore(value: ModalKind) {
    if (loaded.has(value)) return;
    switch (value) {
        case 'importTemplate': {
            const list = await importTemplatesApi.list();
            importTemplateItems.value = (list.items ?? []).filter((x) => !x.isSystem).map((x) => ({ title: x.name, value: x.publicId }));
            break;
        }
        case 'categorizationRules': {
            const list = await categorizationRulesApi.list();
            ruleItems.value = (list.items ?? [])
                .filter((rule) => !!rule.categoryPublicId)
                .map((rule) => ({ title: `${rule.name} · « ${rule.labelContains} »`, value: rule.publicId }));
            break;
        }
        case 'recurringExpense': {
            const list = await readAllPages((page) =>
                recurringExpensesApi.list({ isActive: true, page, pageSize: RECURRING_PAGE_SIZE_MAX })
            );
            recurringItems.value = list
                .filter((x) => x.expenseType !== 'virement')
                .map((x) => ({ title: `${x.name} · ${money(x.plannedAmount, x.currency)}`, value: x.publicId }));
            break;
        }
        case 'expenseShare': {
            const page = await transactionsApi.list({ type: 'depense', pageSize: 50 });
            expenses.value = (page.items ?? [])
                .filter((x) => x.amount !== null)
                .map((x) => ({
                    publicId: x.publicId,
                    label: x.label,
                    amount: Math.abs(x.amount ?? 0),
                    currency: x.currency,
                    operationDate: x.operationDate
                }));
            break;
        }
        case 'savingsGoal': {
            const list = await savingsGoalsApi.list();
            goalItems.value = (list.items ?? []).map((x) => ({ title: x.name, value: x.publicId }));
            break;
        }
        case 'tags': {
            const list = await tagsApi.list();
            tagItems.value = (list.items ?? []).map((x) => ({ title: x.name, value: x.publicId }));
            break;
        }
        case 'contract': {
            const list = await contractsApi.list();
            contractItems.value = (list.items ?? []).map((x) => ({ title: x.name, value: x.publicId }));
            break;
        }
        default:
            return;
    }
    loaded.add(value);
}

async function loadObjects() {
    if (kind.value === 'budgetTemplate') return loadBudgets();
    if (kind.value === 'categorizationRules' || kind.value === 'tags') return loadMore(kind.value);
    if (fixedKind.value) return;
    if (!['file', 'tier', 'categoryTemplate'].includes(kind.value)) return loadMore(kind.value);
    if (kind.value === 'tier') return loadTiers();
    if (kind.value === 'categoryTemplate') return loadCategories();
    return loadFiles();
}

async function withChoices(work: () => Promise<unknown>) {
    loadingChoices.value = true;
    try {
        await work();
    } catch (e) {
        error.value = getErrorMessage(e);
    } finally {
        loadingChoices.value = false;
    }
}

watch(
    () => props.modelValue,
    async (value) => {
        if (!value) return;
        kind.value = fixedKind.value ?? props.initialKind ?? 'file';
        recipient.value = props.recipientPublicId ?? '';
        filePublicId.value = props.file?.publicId ?? '';
        tierPublicId.value = props.tier?.publicId ?? '';
        categoryPublicId.value = props.category?.publicId ?? '';
        budgetPublicIds.value = [...(props.budgets ?? [])];
        importTemplatePublicId.value = props.importTemplate?.publicId ?? '';
        rulePublicIds.value = [...(props.rules ?? [])];
        recurringPublicId.value = props.recurringExpense?.publicId ?? '';
        expensePublicId.value = props.expense?.publicId ?? '';
        shareAmount.value = props.expense ? String(Math.round((props.expense.amount / 2) * 100) / 100) : '';
        dueDate.value = '';
        goalPublicId.value = props.savingsGoal?.publicId ?? '';
        tagPublicIds.value = [...(props.tags ?? [])];
        contractPublicId.value = props.contract?.publicId ?? '';
        loaded.clear();
        includeNote.value = false;
        note.value = '';
        error.value = null;
        filesLoaded = false;
        tiersLoaded = false;
        categoriesLoaded = false;
        budgetsLoaded = false;
        await withChoices(() => Promise.all([props.recipientPublicId ? null : loadRecipients(), loadObjects()]));
    },
    { immediate: true }
);

watch(kind, (value, previous) => {
    if (!props.modelValue || value === previous) return;
    void withChoices(loadObjects);
});

/** La case « inclure la note » n’a de sens que si le tiers choisi a une note lisible (un chiffré ne part pas). */
const showIncludeNote = computed(() => {
    if (kind.value !== 'tier') return false;
    if (!props.tier) return true;
    const notes = props.tier.notes?.trim();
    return !!notes && !isCipher(notes);
});

const TITLES: Record<ModalKind, string> = {
    file: 'exchanges.send.title',
    tier: 'exchanges.send.titleTier',
    categoryTemplate: 'exchanges.send.titleCategory',
    budgetTemplate: 'exchanges.send.titleBudget',
    importTemplate: 'exchanges.send.titleImportTemplate',
    categorizationRules: 'exchanges.send.titleRules',
    recurringExpense: 'exchanges.send.titleRecurring',
    expenseShare: 'exchanges.send.titleExpenseShare',
    savingsGoal: 'exchanges.send.titleSavingsGoal',
    tags: 'exchanges.send.titleTags',
    toolResult: 'exchanges.send.titleToolResult',
    contract: 'exchanges.send.titleContract'
};
const title = computed(() => t(TITLES[kind.value]));
const noteTooLong = computed(() => note.value.length > EXCHANGE_NOTE_MAX);
const tooManyBudgets = computed(() => budgetPublicIds.value.length > EXCHANGE_BUDGET_LINES_MAX);
const tooManyRules = computed(() => rulePublicIds.value.length > EXCHANGE_RULES_MAX);
const tooManyTags = computed(() => tagPublicIds.value.length > EXCHANGE_TAGS_MAX);
const expenseItems = computed<Choice[]>(() =>
    expenses.value.map((x) => ({
        title: `${x.label} · ${money(x.amount, x.currency)}${x.operationDate ? ` · ${x.operationDate}` : ''}`,
        value: x.publicId
    }))
);
const selectedExpense = computed(() => props.expense ?? expenses.value.find((x) => x.publicId === expensePublicId.value) ?? null);
/** Lecture stricte (« 1'250.50 » accepté) : `null` si la saisie n’est pas un montant, et l’envoi est refusé. */
const shareValue = computed(() => parseSplitAmount(shareAmount.value));
const shareInvalid = computed(
    () =>
        !!shareAmount.value &&
        (shareValue.value === null || shareValue.value <= 0 || (!!selectedExpense.value && shareValue.value > selectedExpense.value.amount))
);
watch(expensePublicId, (value, previous) => {
    if (props.expense || !value || value === previous) return;
    const picked = expenses.value.find((x) => x.publicId === value);
    if (picked) shareAmount.value = String(Math.round((picked.amount / 2) * 100) / 100);
});
const hasObject = computed(() => {
    switch (kind.value) {
        case 'tier':
            return !!tierPublicId.value;
        case 'categoryTemplate':
            return !!categoryPublicId.value;
        case 'budgetTemplate':
            return budgetPublicIds.value.length > 0 && !tooManyBudgets.value;
        case 'importTemplate':
            return !!importTemplatePublicId.value;
        case 'categorizationRules':
            return rulePublicIds.value.length > 0 && !tooManyRules.value;
        case 'recurringExpense':
            return !!recurringPublicId.value;
        case 'expenseShare':
            return !!expensePublicId.value && !!shareAmount.value && !shareInvalid.value;
        case 'savingsGoal':
            return !!goalPublicId.value;
        case 'tags':
            return tagPublicIds.value.length > 0 && !tooManyTags.value;
        case 'toolResult':
            return !!props.toolResult;
        case 'contract':
            return !!contractPublicId.value;
        default:
            return !!filePublicId.value;
    }
});

function toggleIn(which: 'rules' | 'tags', publicId: string, checked: boolean) {
    const list = which === 'rules' ? rulePublicIds : tagPublicIds;
    const others = list.value.filter((id) => id !== publicId);
    list.value = checked ? [...others, publicId] : others;
}

function toggleBudget(publicId: string, checked: boolean) {
    const others = budgetPublicIds.value.filter((id) => id !== publicId);
    budgetPublicIds.value = checked ? [...others, publicId] : others;
}

/** Nom lisible du fichier choisi, envoyé avec lui : le serveur ne sait pas lire un nom chiffré par le Coffre. */
const fileName = computed(() => {
    const name = props.file?.nameOriginal ?? fileItems.value.find((item) => item.value === filePublicId.value)?.title ?? null;
    return isCipher(name) ? null : name;
});

function buildRequest(): SendExchangeRequest {
    const common = { recipientUserPublicId: recipient.value, note: note.value.trim() || null };
    switch (kind.value) {
        case 'tier':
            return { ...common, kind: 'tier', tierPublicId: tierPublicId.value, includeNote: showIncludeNote.value && includeNote.value };
        case 'categoryTemplate':
            return { ...common, kind: 'categoryTemplate', categoryPublicId: categoryPublicId.value };
        case 'budgetTemplate':
            return { ...common, kind: 'budgetTemplate', budgetPublicIds: budgetPublicIds.value };
        case 'importTemplate':
            return { ...common, kind: 'importTemplate', importTemplatePublicId: importTemplatePublicId.value };
        case 'categorizationRules':
            return { ...common, kind: 'categorizationRules', categorizationRulePublicIds: rulePublicIds.value };
        case 'recurringExpense':
            return { ...common, kind: 'recurringExpense', recurringExpensePublicId: recurringPublicId.value };
        case 'expenseShare':
            return {
                ...common,
                kind: 'expenseShare',
                transactionPublicId: expensePublicId.value,
                shareAmount: shareValue.value!,
                dueDate: dueDate.value || null
            };
        case 'savingsGoal':
            return { ...common, kind: 'savingsGoal', savingsGoalPublicId: goalPublicId.value };
        case 'tags':
            return { ...common, kind: 'tags', tagPublicIds: tagPublicIds.value };
        case 'toolResult':
            return { ...common, kind: 'toolResult', toolResult: props.toolResult! };
        case 'contract':
            return { ...common, kind: 'contract', contractPublicId: contractPublicId.value };
        default:
            return { ...common, kind: 'file', filePublicId: filePublicId.value, fileName: fileName.value };
    }
}
const canSend = computed(() => !!recipient.value && hasObject.value && !noteTooLong.value && !sending.value);

async function onSend() {
    if (!canSend.value) return;
    sending.value = true;
    error.value = null;
    try {
        const entry = await store.send(buildRequest());
        emit('sent', entry);
        open.value = false;
    } catch (e) {
        error.value = getErrorMessage(e);
    } finally {
        sending.value = false;
    }
}
</script>

<template>
    <AppModalBase v-model="open" :title="title" :max-width="520" mobile-layout="fullscreen">
        <div class="exchange-send">
            <AppAlert v-if="error" type="error" class="su-alert">{{ error }}</AppAlert>

            <p v-if="recipientPublicId" class="exchange-send__fixed">
                {{ t('exchanges.send.to', { name: recipientName ?? '' }) }}
            </p>
            <div v-else class="exchange-send__field">
                <AppSelect
                    id="exchange-send-recipient"
                    v-model="recipient"
                    :items="recipientItems"
                    :label="t('exchanges.send.recipient')"
                    searchable
                    :disabled="loadingChoices"
                    hide-details="auto"
                />
                <p v-if="!loadingChoices && !recipientItems.length" class="exchange-send__hint">{{ t('exchanges.send.noRecipient') }}</p>
            </div>

            <div v-if="!fixedKind" class="exchange-send__kinds" role="radiogroup" :aria-label="t('exchanges.send.what')">
                <button
                    v-for="value in EXCHANGE_SEND_KINDS"
                    :key="value"
                    type="button"
                    role="radio"
                    class="su-btn su-btn--ghost"
                    :class="{ 'is-active': kind === value }"
                    :aria-checked="kind === value"
                    :data-test="`exchange-send-kind-${value}`"
                    @click="kind = value"
                >
                    {{ t(`exchanges.send.objects.${value}`) }}
                </button>
            </div>

            <template v-if="kind === 'file'">
                <p v-if="file" class="exchange-send__fixed">{{ t('exchanges.send.fileFixed', { name: file.nameOriginal }) }}</p>
                <div v-else class="exchange-send__field">
                    <AppSelect
                        id="exchange-send-file"
                        v-model="filePublicId"
                        :items="fileItems"
                        :label="t('exchanges.send.file')"
                        searchable
                        :disabled="loadingChoices"
                        hide-details="auto"
                    />
                    <p v-if="!loadingChoices && !fileItems.length" class="exchange-send__hint">{{ t('exchanges.send.noFile') }}</p>
                </div>
            </template>

            <template v-else-if="kind === 'categoryTemplate'">
                <p v-if="category" class="exchange-send__fixed">{{ t('exchanges.send.categoryFixed', { name: category.name }) }}</p>
                <div v-else class="exchange-send__field">
                    <AppSelect
                        id="exchange-send-category"
                        v-model="categoryPublicId"
                        :items="categoryItems"
                        :label="t('exchanges.send.category')"
                        searchable
                        :disabled="loadingChoices"
                        hide-details="auto"
                    />
                    <p v-if="!loadingChoices && !categoryItems.length" class="exchange-send__hint">{{ t('exchanges.send.noCategory') }}</p>
                </div>
                <p class="exchange-send__hint">{{ t('exchanges.send.categoryHint') }}</p>
            </template>

            <template v-else-if="kind === 'budgetTemplate'">
                <fieldset class="exchange-send__budgets" data-test="exchange-send-budgets">
                    <legend class="exchange-send__label">{{ t('exchanges.send.budgets') }}</legend>
                    <AppCheckboxField
                        v-for="item in budgetItems"
                        :key="item.value"
                        :model-value="budgetPublicIds.includes(item.value)"
                        color="primary"
                        hide-details
                        density="compact"
                        :label="item.title"
                        @update:model-value="toggleBudget(item.value, !!$event)"
                    />
                    <p v-if="!loadingChoices && !budgetItems.length" class="exchange-send__hint">{{ t('exchanges.send.noBudget') }}</p>
                    <p v-if="tooManyBudgets" class="exchange-send__hint">
                        {{ t('exchanges.send.tooManyBudgets', { max: EXCHANGE_BUDGET_LINES_MAX }) }}
                    </p>
                </fieldset>
                <p class="exchange-send__hint">{{ t('exchanges.send.budgetHint') }}</p>
            </template>

            <template v-else-if="kind === 'importTemplate'">
                <p v-if="importTemplate" class="exchange-send__fixed">{{ t('exchanges.send.fixed', { name: importTemplate.name }) }}</p>
                <div v-else class="exchange-send__field">
                    <AppSelect
                        id="exchange-send-import-template"
                        v-model="importTemplatePublicId"
                        :items="importTemplateItems"
                        :label="t('exchanges.send.importTemplate')"
                        searchable
                        :disabled="loadingChoices"
                        hide-details="auto"
                    />
                    <p v-if="!loadingChoices && !importTemplateItems.length" class="exchange-send__hint">
                        {{ t('exchanges.send.noImportTemplate') }}
                    </p>
                </div>
                <p class="exchange-send__hint">{{ t('exchanges.send.importTemplateHint') }}</p>
            </template>

            <template v-else-if="kind === 'categorizationRules'">
                <fieldset class="exchange-send__budgets" data-test="exchange-send-rules">
                    <legend class="exchange-send__label">{{ t('exchanges.send.rules') }}</legend>
                    <AppCheckboxField
                        v-for="item in ruleItems"
                        :key="item.value"
                        :model-value="rulePublicIds.includes(item.value)"
                        color="primary"
                        hide-details
                        density="compact"
                        :label="item.title"
                        @update:model-value="toggleIn('rules', item.value, !!$event)"
                    />
                    <p v-if="!loadingChoices && !ruleItems.length" class="exchange-send__hint">{{ t('exchanges.send.noRule') }}</p>
                    <p v-if="tooManyRules" class="exchange-send__hint">{{ t('exchanges.send.tooMany', { max: EXCHANGE_RULES_MAX }) }}</p>
                </fieldset>
                <p class="exchange-send__hint">{{ t('exchanges.send.rulesHint') }}</p>
            </template>

            <template v-else-if="kind === 'recurringExpense'">
                <p v-if="recurringExpense" class="exchange-send__fixed">{{ t('exchanges.send.fixed', { name: recurringExpense.name }) }}</p>
                <div v-else class="exchange-send__field">
                    <AppSelect
                        id="exchange-send-recurring"
                        v-model="recurringPublicId"
                        :items="recurringItems"
                        :label="t('exchanges.send.recurring')"
                        searchable
                        :disabled="loadingChoices"
                        hide-details="auto"
                    />
                    <p v-if="!loadingChoices && !recurringItems.length" class="exchange-send__hint">
                        {{ t('exchanges.send.noRecurring') }}
                    </p>
                </div>
                <p class="exchange-send__hint">{{ t('exchanges.send.recurringHint') }}</p>
            </template>

            <template v-else-if="kind === 'expenseShare'">
                <p v-if="expense" class="exchange-send__fixed">
                    {{ t('exchanges.send.fixed', { name: `${expense.label} · ${money(expense.amount, expense.currency)}` }) }}
                </p>
                <div v-else class="exchange-send__field">
                    <AppSelect
                        id="exchange-send-expense"
                        v-model="expensePublicId"
                        :items="expenseItems"
                        :label="t('exchanges.send.expense')"
                        searchable
                        :disabled="loadingChoices"
                        hide-details="auto"
                    />
                    <p v-if="!loadingChoices && !expenseItems.length" class="exchange-send__hint">{{ t('exchanges.send.noExpense') }}</p>
                </div>
                <div class="exchange-send__row">
                    <div class="exchange-send__field">
                        <label class="exchange-send__label" for="exchange-send-share">{{ t('exchanges.send.shareAmount') }}</label>
                        <input
                            id="exchange-send-share"
                            v-model="shareAmount"
                            class="exchange-send__input"
                            inputmode="decimal"
                            data-test="exchange-send-share"
                            :aria-invalid="shareInvalid"
                        />
                    </div>
                    <div class="exchange-send__field">
                        <label class="exchange-send__label" for="exchange-send-due">{{ t('exchanges.send.dueDate') }}</label>
                        <input id="exchange-send-due" v-model="dueDate" class="exchange-send__input" type="date" />
                    </div>
                </div>
                <p v-if="shareInvalid" class="exchange-send__hint exchange-send__hint--error">{{ t('exchanges.send.shareInvalid') }}</p>
                <p class="exchange-send__hint">{{ t('exchanges.send.expenseShareHint') }}</p>
            </template>

            <template v-else-if="kind === 'savingsGoal'">
                <p v-if="savingsGoal" class="exchange-send__fixed">{{ t('exchanges.send.fixed', { name: savingsGoal.name }) }}</p>
                <div v-else class="exchange-send__field">
                    <AppSelect
                        id="exchange-send-goal"
                        v-model="goalPublicId"
                        :items="goalItems"
                        :label="t('exchanges.send.savingsGoal')"
                        searchable
                        :disabled="loadingChoices"
                        hide-details="auto"
                    />
                    <p v-if="!loadingChoices && !goalItems.length" class="exchange-send__hint">{{ t('exchanges.send.noSavingsGoal') }}</p>
                </div>
                <p class="exchange-send__hint">{{ t('exchanges.send.savingsGoalHint') }}</p>
            </template>

            <template v-else-if="kind === 'contract'">
                <p v-if="contract" class="exchange-send__fixed">{{ t('exchanges.send.fixed', { name: contract.name }) }}</p>
                <div v-else class="exchange-send__field">
                    <AppSelect
                        id="exchange-send-contract"
                        v-model="contractPublicId"
                        :items="contractItems"
                        :label="t('exchanges.send.contract')"
                        searchable
                        :disabled="loadingChoices"
                        hide-details="auto"
                    />
                    <p v-if="!loadingChoices && !contractItems.length" class="exchange-send__hint">{{ t('exchanges.send.noContract') }}</p>
                </div>
                <p class="exchange-send__hint">{{ t('exchanges.send.contractHint') }}</p>
            </template>

            <template v-else-if="kind === 'tags'">
                <fieldset class="exchange-send__budgets" data-test="exchange-send-tags">
                    <legend class="exchange-send__label">{{ t('exchanges.send.tags') }}</legend>
                    <AppCheckboxField
                        v-for="item in tagItems"
                        :key="item.value"
                        :model-value="tagPublicIds.includes(item.value)"
                        color="primary"
                        hide-details
                        density="compact"
                        :label="item.title"
                        @update:model-value="toggleIn('tags', item.value, !!$event)"
                    />
                    <p v-if="!loadingChoices && !tagItems.length" class="exchange-send__hint">{{ t('exchanges.send.noTag') }}</p>
                    <p v-if="tooManyTags" class="exchange-send__hint">{{ t('exchanges.send.tooMany', { max: EXCHANGE_TAGS_MAX }) }}</p>
                </fieldset>
            </template>

            <template v-else-if="kind === 'toolResult' && toolResult">
                <p class="exchange-send__fixed">{{ toolResult.title }}</p>
                <dl class="exchange-send__facts">
                    <template v-for="line in toolResult.results" :key="line.label">
                        <dt>{{ line.label }}</dt>
                        <dd>{{ line.value }}</dd>
                    </template>
                </dl>
                <p class="exchange-send__hint">{{ t('exchanges.send.toolResultHint') }}</p>
            </template>

            <template v-else>
                <p v-if="tier" class="exchange-send__fixed">{{ t('exchanges.send.tierFixed', { name: tier.name }) }}</p>
                <div v-else class="exchange-send__field">
                    <AppSelect
                        id="exchange-send-tier"
                        v-model="tierPublicId"
                        :items="tierItems"
                        :label="t('exchanges.send.tier')"
                        searchable
                        :disabled="loadingChoices"
                        hide-details="auto"
                    />
                    <p v-if="!loadingChoices && !tierItems.length" class="exchange-send__hint">{{ t('exchanges.send.noTier') }}</p>
                </div>
                <AppCheckboxField
                    v-if="showIncludeNote"
                    v-model="includeNote"
                    color="primary"
                    hide-details
                    density="compact"
                    :label="t('exchanges.send.includeNote')"
                    data-test="exchange-send-include-note"
                />
                <p class="exchange-send__hint">{{ t('exchanges.send.tierHint') }}</p>
            </template>

            <div class="exchange-send__field">
                <label class="exchange-send__label" for="exchange-send-note">{{ t('exchanges.send.note') }}</label>
                <AppTextarea
                    id="exchange-send-note"
                    v-model="note"
                    variant="outlined"
                    color="primary"
                    rows="2"
                    auto-grow
                    :counter="EXCHANGE_NOTE_MAX"
                    :error="noteTooLong"
                    hide-details="auto"
                />
            </div>

            <p class="exchange-send__warning">
                {{
                    kind === 'toolResult'
                        ? t('exchanges.send.warningInfo')
                        : kind === 'expenseShare'
                          ? t('exchanges.send.warningShare')
                          : t('exchanges.send.warning')
                }}
            </p>
        </div>

        <template #footer="{ close }">
            <button type="button" class="su-btn su-btn--ghost" :disabled="sending" @click="close">{{ t('common.cancel') }}</button>
            <button type="button" class="su-btn su-btn--ink" :disabled="!canSend" @click="onSend">{{ t('exchanges.send.submit') }}</button>
        </template>
    </AppModalBase>
</template>

<style scoped>
.exchange-send {
    display: flex;
    flex-direction: column;
    gap: 14px;
}

.exchange-send__fixed {
    margin: 0;
    font-weight: 600;
}

.exchange-send__kinds {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
}

.exchange-send__budgets {
    margin: 0;
    padding: 0;
    border: 0;
    max-height: 260px;
    overflow-y: auto;
}

.exchange-send__kinds .is-active {
    font-weight: 700;
    box-shadow: inset 0 0 0 1px currentColor;
}

.exchange-send__row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
}

.exchange-send__input {
    width: 100%;
    padding: 8px 10px;
    border: 1px solid var(--line);
    border-radius: 0;
    background: var(--bg);
    color: var(--ink);
}

.exchange-send__input[aria-invalid='true'] {
    border-color: var(--danger);
}

.exchange-send__facts {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 2px 12px;
    margin: 0;
    font-size: 0.9rem;
}

.exchange-send__facts dd {
    margin: 0;
    font-weight: 600;
}

.exchange-send__hint--error {
    color: var(--danger);
}

.exchange-send__label {
    display: block;
    margin-bottom: 4px;
    font-size: 0.9rem;
}

.exchange-send__hint,
.exchange-send__warning {
    margin: 4px 0 0;
    font-size: 0.85rem;
    color: var(--t-gray-ink, inherit);
}
</style>
