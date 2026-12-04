<script setup lang="ts">
defineOptions({ name: 'AccountShareEditModal' });

import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import { UserPhotoAvatar, useFriendNicknameLabels } from '@/features/friends';
import { getErrorMessage } from '@/utils/errors/app-error';
import { useAccountsStore } from '@/features/accounts/stores/accounts-store';
import type { AccountShare, HiddenAccountField, ShareRole } from '@/features/accounts/types';
import ShareRolePicker from '@/features/accounts/components/forms/ShareRolePicker.vue';
import ShareHiddenFieldsPicker from '@/features/accounts/components/forms/ShareHiddenFieldsPicker.vue';
import { DEFAULT_VIEWER_HIDDEN_FIELDS } from '@/features/accounts/types';
import { resolveFormatLocale } from '@/features/user-settings/display-preferences';

const props = defineProps<{
    modelValue: boolean;
    accountPublicId: string;
    share: AccountShare | null;
}>();

const emit = defineEmits<{
    'update:modelValue': [value: boolean];
    revoke: [share: AccountShare];
}>();

const { t, locale } = useI18n();
const store = useAccountsStore();
const { ensureLoaded: ensureNicknameLabels, labelFor } = useFriendNicknameLabels();
const editRole = ref<ShareRole>('viewer');
const editHiddenFields = ref<HiddenAccountField[]>([...DEFAULT_VIEWER_HIDDEN_FIELDS]);
const editError = ref<string | null>(null);

const open = computed({
    get: () => props.modelValue,
    set: (value: boolean) => emit('update:modelValue', value)
});

const initialRole = computed(() => {
    if (!props.share) return 'viewer' as ShareRole;
    return (props.share.role === 'pending' ? (props.share.invitedRole ?? 'viewer') : props.share.role) as ShareRole;
});

const personLabel = computed(() => (props.share ? labelFor(props.share.userPublicId, props.share.displayName) : ''));

const canSave = computed(() => {
    if (!props.share || props.share.role === 'pending') return false;
    const roleChanged = editRole.value !== initialRole.value;
    const baselineHidden = [...(props.share.hiddenFields ?? DEFAULT_VIEWER_HIDDEN_FIELDS)].sort();
    const fieldsChanged =
        editRole.value === 'viewer' && JSON.stringify(baselineHidden) !== JSON.stringify([...editHiddenFields.value].sort());
    return roleChanged || fieldsChanged;
});

function formatDate(value: string) {
    return new Intl.DateTimeFormat(resolveFormatLocale(locale.value), { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

watch(
    () => [props.modelValue, props.share?.publicId] as const,
    () => {
        if (!props.modelValue || !props.share) return;
        editRole.value = initialRole.value;
        editHiddenFields.value = [...(props.share.hiddenFields ?? DEFAULT_VIEWER_HIDDEN_FIELDS)];
        editError.value = null;
        void ensureNicknameLabels().catch(() => undefined);
    }
);

async function confirmEdit() {
    if (!props.share || !canSave.value) {
        open.value = false;
        return;
    }
    editError.value = null;
    try {
        const hidden = editRole.value === 'viewer' ? editHiddenFields.value : undefined;
        await store.updateShareRole(props.accountPublicId, props.share.userPublicId, editRole.value, hidden);
        open.value = false;
    } catch (e: unknown) {
        editError.value = getErrorMessage(e);
    }
}

function requestRevoke() {
    if (!props.share) return;
    emit('revoke', props.share);
    open.value = false;
}
</script>

<template>
    <AppModalBase v-model="open" :title="t('comptesPage.share.editTitle')" :max-width="420" :scrollable="false" mobile-layout="sheet">
        <div v-if="share" class="share-edit__person">
            <UserPhotoAvatar :photo-url="share.photoUrl" :user-public-id="share.userPublicId" :fallback-label="personLabel" :size="36" />
            <div class="share-edit__meta">
                <p class="share-edit__name">{{ personLabel }}</p>
                <p class="share-edit__sub">{{ formatDate(share.createdAt) }}</p>
            </div>
        </div>

        <AppAlert v-if="editError" type="error" class="mb-4" closable :dismiss-ms="3000" @dismiss="editError = null">
            {{ editError }}
        </AppAlert>

        <div class="share-edit__block">
            <p class="share-edit__label">{{ t('comptesPage.share.fields.role') }}</p>
            <ShareRolePicker v-model="editRole" :disabled="store.acting || share?.role === 'pending'" />
        </div>

        <div v-if="editRole === 'viewer'" class="share-edit__block">
            <p class="share-edit__label">{{ t('comptesPage.share.fields.hiddenFields') }}</p>
            <ShareHiddenFieldsPicker v-model="editHiddenFields" :disabled="store.acting || share?.role === 'pending'" />
        </div>

        <button type="button" class="su-btn su-btn--danger" :disabled="store.acting" @click="requestRevoke">
            {{ share?.role === 'pending' ? t('comptesPage.share.cancelInvite') : t('comptesPage.share.revoke') }}
        </button>

        <template #footer="{ close }">
            <button type="button" class="su-btn su-btn--ghost" :disabled="store.acting" @click="close">{{ t('common.cancel') }}</button>
            <button type="button" class="su-btn su-btn--ink" :disabled="store.acting || !canSave" @click="confirmEdit">
                {{ t('comptesPage.share.editConfirm') }}
            </button>
        </template>
    </AppModalBase>
</template>

<style scoped>
/* Personne en tête (avatar rond = photo), blocs libellé 13 px + sélecteur. */
.share-edit__person {
    display: flex;
    align-items: center;
    gap: 14px;
    margin-bottom: 20px;
    padding-bottom: 16px;
    border-bottom: 1px solid var(--line);
}

.share-edit__meta {
    min-width: 0;
}

.share-edit__name {
    margin: 0;
    font-size: 14px;
    font-weight: 700;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.share-edit__sub {
    margin: 2px 0 0;
    color: var(--gray);
    font-size: 13px;
}

.share-edit__block {
    margin-bottom: 20px;
}

.share-edit__label {
    margin: 0 0 8px;
    font-size: 13px;
    color: var(--ink);
}
</style>
