<script setup lang="ts">
/**
 * Envoi d’un fichier (roadmap Échanges, phase 3) : choix du destinataire (ami ou membre du foyer) et/ou du fichier,
 * note facultative. Une copie est remise si l’autre accepte.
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
import { isSendableFile } from '@/features/exchanges/format';
import { useExchangesStore } from '@/features/exchanges/stores/exchanges-store';
import { EXCHANGE_NOTE_MAX, type ExchangeEntry } from '@/features/exchanges/types';

const props = defineProps<{
    modelValue: boolean;
    /** Fichier déjà choisi (menu d’un fichier) ; absent : choix parmi mes fichiers. */
    file?: Pick<FileDto, 'publicId' | 'nameOriginal'> | null;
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

const recipient = ref('');
const filePublicId = ref('');
const note = ref('');
const sending = ref(false);
const error = ref<string | null>(null);
const recipientItems = ref<{ title: string; value: string }[]>([]);
const fileItems = ref<{ title: string; value: string }[]>([]);
const loadingChoices = ref(false);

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
    const page = await filesApi.list({ pageSize: 200 });
    fileItems.value = (page.items ?? []).filter(isSendableFile).map((file) => ({ title: file.nameOriginal, value: file.publicId }));
}

watch(
    () => props.modelValue,
    async (value) => {
        if (!value) return;
        recipient.value = props.recipientPublicId ?? '';
        filePublicId.value = props.file?.publicId ?? '';
        note.value = '';
        error.value = null;
        loadingChoices.value = true;
        try {
            await Promise.all([props.recipientPublicId ? null : loadRecipients(), props.file ? null : loadFiles()]);
        } catch (e) {
            error.value = getErrorMessage(e);
        } finally {
            loadingChoices.value = false;
        }
    },
    { immediate: true }
);

const noteTooLong = computed(() => note.value.length > EXCHANGE_NOTE_MAX);
const canSend = computed(() => !!recipient.value && !!filePublicId.value && !noteTooLong.value && !sending.value);

async function onSend() {
    if (!canSend.value) return;
    sending.value = true;
    error.value = null;
    try {
        const entry = await store.send({
            recipientUserPublicId: recipient.value,
            kind: 'file',
            filePublicId: filePublicId.value,
            note: note.value.trim() || null
        });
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
    <AppModalBase v-model="open" :title="t('exchanges.send.title')" :max-width="520" mobile-layout="fullscreen">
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
