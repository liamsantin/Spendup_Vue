<script setup lang="ts">
/**
 * Envoi d’un objet (roadmap Échanges, phases 3 à 5) : un fichier, une fiche tiers, un modèle de catégories ou de budget.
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
import type { FileDto } from '@/features/files/types';
import { tiersApi } from '@/features/tiers/api';
import { TIER_PAGE_SIZE_MAX, type Tier } from '@/features/tiers/types';
import { isCipher } from '@/features/vault/crypto';
import { categoriesApi } from '@/features/categories/api';
import type { Category } from '@/features/categories/types';
import { budgetsApi } from '@/features/budgets/api';
import { isSendableFile } from '@/features/exchanges/format';
import { useExchangesStore } from '@/features/exchanges/stores/exchanges-store';
import {
    EXCHANGE_BUDGET_LINES_MAX,
    EXCHANGE_NOTE_MAX,
    EXCHANGE_SEND_KINDS,
    type ExchangeEntry,
    type ExchangeSendKind,
    type SendExchangeRequest
} from '@/features/exchanges/types';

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
}>();

const emit = defineEmits<{
    'update:modelValue': [value: boolean];
    sent: [entry: ExchangeEntry];
}>();

const { t } = useI18n();
const store = useExchangesStore();

const open = computed({
    get: () => props.modelValue,
    set: (value: boolean) => emit('update:modelValue', value)
});

/** Objet fixé par l’appelant : pas de choix de nature. */
const fixedKind = computed<ExchangeSendKind | null>(() => {
    if (props.file) return 'file';
    if (props.tier) return 'tier';
    if (props.category) return 'categoryTemplate';
    if (props.budgets) return 'budgetTemplate';
    return null;
});
const kind = ref<ExchangeSendKind>('file');
const recipient = ref('');
const filePublicId = ref('');
const tierPublicId = ref('');
const categoryPublicId = ref('');
const budgetPublicIds = ref<string[]>([]);
const includeNote = ref(false);
const note = ref('');
const sending = ref(false);
const error = ref<string | null>(null);
const recipientItems = ref<{ title: string; value: string }[]>([]);
const fileItems = ref<{ title: string; value: string }[]>([]);
const tierItems = ref<{ title: string; value: string }[]>([]);
const categoryItems = ref<{ title: string; value: string }[]>([]);
const budgetItems = ref<{ title: string; value: string }[]>([]);
const loadingChoices = ref(false);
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
    const page = await filesApi.list({ pageSize: 200 });
    fileItems.value = (page.items ?? []).filter(isSendableFile).map((file) => ({ title: file.nameOriginal, value: file.publicId }));
    filesLoaded = true;
}

async function loadTiers() {
    if (tiersLoaded) return;
    const page = await tiersApi.list({ pageSize: TIER_PAGE_SIZE_MAX });
    tierItems.value = (page.items ?? []).map((tier) => ({ title: tier.name, value: tier.publicId }));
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

async function loadObjects() {
    if (kind.value === 'budgetTemplate') return loadBudgets();
    if (fixedKind.value) return;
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

const TITLES: Record<ExchangeSendKind, string> = {
    file: 'exchanges.send.title',
    tier: 'exchanges.send.titleTier',
    categoryTemplate: 'exchanges.send.titleCategory',
    budgetTemplate: 'exchanges.send.titleBudget'
};
const title = computed(() => t(TITLES[kind.value]));
const noteTooLong = computed(() => note.value.length > EXCHANGE_NOTE_MAX);
const tooManyBudgets = computed(() => budgetPublicIds.value.length > EXCHANGE_BUDGET_LINES_MAX);
const hasObject = computed(() => {
    switch (kind.value) {
        case 'tier':
            return !!tierPublicId.value;
        case 'categoryTemplate':
            return !!categoryPublicId.value;
        case 'budgetTemplate':
            return budgetPublicIds.value.length > 0 && !tooManyBudgets.value;
        default:
            return !!filePublicId.value;
    }
});

function toggleBudget(publicId: string, checked: boolean) {
    const others = budgetPublicIds.value.filter((id) => id !== publicId);
    budgetPublicIds.value = checked ? [...others, publicId] : others;
}

function buildRequest(): SendExchangeRequest {
    const common = { recipientUserPublicId: recipient.value, note: note.value.trim() || null };
    switch (kind.value) {
        case 'tier':
            return { ...common, kind: 'tier', tierPublicId: tierPublicId.value, includeNote: showIncludeNote.value && includeNote.value };
        case 'categoryTemplate':
            return { ...common, kind: 'categoryTemplate', categoryPublicId: categoryPublicId.value };
        case 'budgetTemplate':
            return { ...common, kind: 'budgetTemplate', budgetPublicIds: budgetPublicIds.value };
        default:
            return { ...common, kind: 'file', filePublicId: filePublicId.value };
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
                    <v-checkbox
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
                <v-checkbox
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
                <v-textarea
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

            <p class="exchange-send__warning">{{ t('exchanges.send.warning') }}</p>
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
