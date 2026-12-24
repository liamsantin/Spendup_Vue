<script setup lang="ts">
import { computed, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import { LockIcon, PencilIcon, TrashIcon } from 'vue-tabler-icons';
import { useAuthStore } from '@/features/auth';
import { UserPhotoAvatar } from '@/features/friends';
import { formatAccountBalance, formatSnapshotDate } from '@/features/accounts/format';
import type { AccountBalanceSnapshot, Currency } from '@/features/accounts/types';
import { useUserSettingsStore } from '@/features/user-settings/stores/user-settings-store';

const props = defineProps<{
    snapshot: AccountBalanceSnapshot;
    currency: Currency;
    canWrite: boolean;
    showAuthor: boolean;
    acting: boolean;
    latest?: boolean;
}>();

const emit = defineEmits<{
    reconcile: [snapshot: AccountBalanceSnapshot];
    edit: [snapshot: AccountBalanceSnapshot];
    delete: [snapshot: AccountBalanceSnapshot];
}>();

const { t, locale } = useI18n();
const auth = useAuthStore();
const settings = useUserSettingsStore();
const dateId = useId();

const locked = computed(() => !!props.snapshot.lockedAt);

function formatDate(value: string) {
    return formatSnapshotDate(value, locale.value, settings.current.timezone);
}

const authorLabel = computed(() => {
    const mine = auth.user?.userPublicId;
    if (mine && props.snapshot.createdByUserPublicId === mine) {
        return t('comptesPage.snapshots.createdByMe');
    }
    const name = props.snapshot.createdByDisplayName;
    return name?.trim() ? t('comptesPage.snapshots.createdBy', { name }) : t('comptesPage.snapshots.createdByUnknown');
});
</script>

<template>
    <!-- Ligne de relevé : date · source à gauche, montant 700 à droite, filet fin au-dessus ; le dernier relevé porte un carré bleu. -->
    <div class="snapshot-row" :class="{ 'is-latest': latest }">
        <span class="snapshot-row__marker su-sq" :style="{ '--sq-color': latest ? 'var(--blue)' : 'var(--line)' }" aria-hidden="true" />
        <div class="snapshot-row__meta">
            <p :id="dateId" class="snapshot-row__date">{{ formatDate(snapshot.snapshotAt) }}</p>
            <p class="snapshot-row__sub">
                {{ t(`comptesPage.snapshots.sources.${snapshot.source}`) }}
                <template v-if="snapshot.note"> · {{ snapshot.note }}</template>
            </p>
            <p v-if="showAuthor" class="snapshot-row__author">
                <UserPhotoAvatar
                    :photo-url="snapshot.createdByPhotoUrl"
                    :user-public-id="snapshot.createdByUserPublicId"
                    :fallback-label="snapshot.createdByDisplayName ?? undefined"
                    :size="18"
                />
                <span>{{ authorLabel }}</span>
            </p>
            <p class="snapshot-row__reconcile">
                <span v-if="locked" class="snapshot-row__lock">
                    <LockIcon :size="14" stroke-width="1.6" aria-hidden="true" />
                    {{ t('comptesPage.reconciliation.locked') }}
                </span>
                <button
                    type="button"
                    class="su-link snapshot-row__link"
                    :aria-describedby="dateId"
                    :data-test="`reconcile-${snapshot.publicId}`"
                    @click="emit('reconcile', snapshot)"
                >
                    {{ t(canWrite && !locked ? 'comptesPage.reconciliation.open' : 'comptesPage.reconciliation.view') }}
                </button>
            </p>
        </div>
        <p class="snapshot-row__amount">{{ formatAccountBalance(snapshot.balance, currency, locale) }}</p>
        <!-- Le solde de clôture d'un import part avec l'annulation de l'import : ni correction ni suppression ici. -->
        <div v-if="canWrite" class="snapshot-row__actions">
            <template v-if="snapshot.source === 'manual'">
                <button
                    type="button"
                    class="su-orb"
                    :disabled="acting"
                    :aria-label="t('comptesPage.snapshots.edit')"
                    @click="emit('edit', snapshot)"
                >
                    <PencilIcon :size="16" stroke-width="1.6" />
                </button>
                <button
                    type="button"
                    class="su-orb su-orb--danger"
                    :disabled="acting"
                    :aria-label="t('comptesPage.snapshots.deleteModal.confirm')"
                    @click="emit('delete', snapshot)"
                >
                    <TrashIcon :size="16" stroke-width="1.6" />
                </button>
            </template>
        </div>
    </div>
</template>

<style scoped>
.snapshot-row {
    display: grid;
    grid-template-columns: 7px minmax(0, 1fr) auto auto;
    align-items: center;
    gap: 14px;
    padding: 12px 4px;
    border-top: 1px solid var(--line);
    transition: background 0.15s var(--ease);
}

.snapshot-row:hover {
    background: var(--soft);
}

.snapshot-row__marker {
    align-self: start;
    margin-top: 6px;
}

.snapshot-row__meta {
    min-width: 0;
}

.snapshot-row__date {
    margin: 0;
    font-size: 14px;
    font-weight: 700;
}

.snapshot-row.is-latest .snapshot-row__date {
    color: var(--blue-ink);
}

.snapshot-row__sub {
    margin: 2px 0 0;
    color: var(--gray);
    font-size: 13px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.snapshot-row__author {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 6px 0 0;
    color: var(--gray);
    font-size: 13px;
    min-width: 0;
}

.snapshot-row__reconcile {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 12px;
    margin: 2px 0 0;
    font-size: 13px;
}

.snapshot-row__lock {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--gray);
}

.snapshot-row__lock svg {
    flex: none;
}

.snapshot-row__link {
    appearance: none;
    padding: 4px 0;
    border: 0;
    background: transparent;
    font-family: inherit;
    font-size: 13px;
    line-height: 1.4;
    cursor: pointer;
}

.snapshot-row__amount {
    margin: 0;
    font-size: 14px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    text-align: right;
}

/* deux boutons de 40 px : la place est gardée sur un relevé importé, pour que les montants restent alignés */
.snapshot-row__actions {
    display: flex;
    gap: 2px;
    min-width: 82px;
}

/* sans actions, la colonne vide se résorbe */
.snapshot-row:not(:has(.snapshot-row__actions)) {
    grid-template-columns: 7px minmax(0, 1fr) auto;
}

/* téléphone : les boutons passent sous le montant, le texte garde la largeur */
@media (max-width: 599.98px) {
    .snapshot-row {
        grid-template-columns: 7px minmax(0, 1fr) auto;
        gap: 0 12px;
    }

    .snapshot-row__marker,
    .snapshot-row__meta {
        grid-row: 1 / span 2;
    }

    .snapshot-row__amount {
        align-self: start;
    }

    .snapshot-row__actions {
        justify-content: flex-end;
        grid-column: 3;
        min-width: 0;
    }
}
</style>
