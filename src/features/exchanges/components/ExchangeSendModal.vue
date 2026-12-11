<script setup lang="ts">
/**
 * Envoi d’un objet (roadmap Échanges, phases 3 et 4) : un fichier ou une fiche tiers. Choix du destinataire (ami ou
 * membre du foyer) et/ou de l’objet, note facultative. Une copie est remise si l’autre accepte.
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
import { isSendableFile } from '@/features/exchanges/format';
import { useExchangesStore } from '@/features/exchanges/stores/exchanges-store';
import { EXCHANGE_NOTE_MAX, EXCHANGE_SEND_KINDS, type ExchangeEntry, type ExchangeSendKind } from '@/features/exchanges/types';

const props = defineProps<{
    modelValue: boolean;
    /** Fichier déjà choisi (menu d’un fichier). */
    file?: Pick<FileDto, 'publicId' | 'nameOriginal'> | null;
    /** Tiers déjà choisi (fiche d’un tiers). */
    tier?: Pick<Tier, 'publicId' | 'name' | 'notes'> | null;
    /** Destinataire déjà choisi (fiche d’une personne) ; absent : choix parmi amis et membres du foyer. */
    recipientPublicId?: string | null;
    recipientName?: string | null;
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
const fixedKind = computed<ExchangeSendKind | null>(() => (props.file ? 'file' : props.tier ? 'tier' : null));
const kind = ref<ExchangeSendKind>('file');
const recipient = ref('');
const filePublicId = ref('');
const tierPublicId = ref('');
const includeNote = ref(false);
const note = ref('');
const sending = ref(false);
const error = ref<string | null>(null);
const recipientItems = ref<{ title: string; value: string }[]>([]);
const fileItems = ref<{ title: string; value: string }[]>([]);
const tierItems = ref<{ title: string; value: string }[]>([]);
const loadingChoices = ref(false);
let filesLoaded = false;
let tiersLoaded = false;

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

async function loadObjects() {
    if (fixedKind.value) return;
    await (kind.value === 'tier' ? loadTiers() : loadFiles());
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
        kind.value = fixedKind.value ?? 'file';
        recipient.value = props.recipientPublicId ?? '';
        filePublicId.value = props.file?.publicId ?? '';
        tierPublicId.value = props.tier?.publicId ?? '';
        includeNote.value = false;
        note.value = '';
        error.value = null;
        filesLoaded = false;
        tiersLoaded = false;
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

const title = computed(() => t(kind.value === 'tier' ? 'exchanges.send.titleTier' : 'exchanges.send.title'));
const noteTooLong = computed(() => note.value.length > EXCHANGE_NOTE_MAX);
const hasObject = computed(() => (kind.value === 'tier' ? !!tierPublicId.value : !!filePublicId.value));
const canSend = computed(() => !!recipient.value && hasObject.value && !noteTooLong.value && !sending.value);

async function onSend() {
    if (!canSend.value) return;
    sending.value = true;
    error.value = null;
    const common = { recipientUserPublicId: recipient.value, note: note.value.trim() || null };
    try {
        const entry = await store.send(
            kind.value === 'tier'
                ? { ...common, kind: 'tier', tierPublicId: tierPublicId.value, includeNote: showIncludeNote.value && includeNote.value }
                : { ...common, kind: 'file', filePublicId: filePublicId.value }
        );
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
    gap: 6px;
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
