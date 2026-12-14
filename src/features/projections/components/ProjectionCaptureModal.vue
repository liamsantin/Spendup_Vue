<script setup lang="ts">
/**
 * « Reprendre le solde actuel » (D3) : relit aujourd'hui le solde des comptes cochés (ceux de la capture précédente par
 * défaut, d'autres possibles), le fige à nouveau et décale la date de départ à aujourd'hui. Jamais automatique : la
 * modale est la confirmation. Pour une projection partie de 0 ou d'un montant saisi, fait passer la source aux comptes.
 */
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppCheckbox from '@/components/shared/checkbox/AppCheckbox.vue';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import { formatAccountBalance } from '@/features/accounts/format';
import { projectionsApi } from '@/features/projections/api';
import { formatProjectionDate } from '@/features/projections/format';
import { useProjectionsStore } from '@/features/projections/stores/projections-store';
import type { ProjectionDetail, ProjectionStartBalanceAccount } from '@/features/projections/types';
import { useUserSettingsStore } from '@/features/user-settings/stores/user-settings-store';
import { getErrorMessage } from '@/utils/errors/app-error';
import { todayInTimeZone } from '@/utils/helpers/today';

const props = defineProps<{ modelValue: boolean; projection: ProjectionDetail | null }>();
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>();

const { t, locale } = useI18n();
const store = useProjectionsStore();
const settings = useUserSettingsStore();

const open = computed({
    get: () => props.modelValue,
    set: (value: boolean) => emit('update:modelValue', value)
});

const accounts = ref<ProjectionStartBalanceAccount[]>([]);
const loading = ref(false);
const loadError = ref<string | null>(null);
const error = ref<string | null>(null);
const checked = ref<string[]>([]);
let seq = 0;

const today = computed(() => todayInTimeZone(settings.current.timezone));
const isRecapture = computed(() => props.projection?.startBalance.source === 'accounts');

async function load(projection: ProjectionDetail) {
    const current = ++seq;
    loading.value = true;
    loadError.value = null;
    accounts.value = [];
    try {
        const list = await projectionsApi.startBalanceAccounts(projection.currency);
        if (current !== seq) return;
        accounts.value = list.items;
        const previous = new Set(projection.startBalance.accounts.map((a) => a.publicId));
        checked.value = list.items.filter((a) => previous.has(a.publicId)).map((a) => a.publicId);
    } catch (e: unknown) {
        if (current === seq) loadError.value = getErrorMessage(e);
    } finally {
        if (current === seq) loading.value = false;
    }
}

watch(
    () => props.modelValue,
    (isOpen) => {
        if (!isOpen || !props.projection) return;
        checked.value = [];
        error.value = null;
        void load(props.projection);
    }
);

function toggle(publicId: string, value: boolean | null) {
    checked.value = value ? [...new Set([...checked.value, publicId])] : checked.value.filter((id) => id !== publicId);
}

const sum = computed(
    () =>
        accounts.value.filter((a) => checked.value.includes(a.publicId)).reduce((total, a) => total + Math.round(a.balance * 100), 0) / 100
);

const money = (value: number) => formatAccountBalance(value, props.projection?.currency ?? 'CHF', locale.value);

async function submit() {
    const p = props.projection;
    if (!p) return;
    if (!checked.value.length) {
        error.value = t('projections.issue.accountsRequired');
        return;
    }
    error.value = null;
    try {
        await store.captureStartBalance(p.publicId, [...checked.value]);
        open.value = false;
    } catch (e: unknown) {
        error.value = getErrorMessage(e);
    }
}
</script>

<template>
    <AppModalBase
        v-model="open"
        :title="isRecapture ? t('projections.capture.title') : t('projections.capture.titleFirst')"
        :max-width="520"
        mobile-layout="fullscreen"
    >
        <AppAlert v-if="error" type="error" class="mb-3" closable @dismiss="error = null">{{ error }}</AppAlert>

        <div class="pj-capture">
            <p class="pj-capture__lead">{{ t('projections.capture.body', { date: formatProjectionDate(today, locale) }) }}</p>
            <p v-if="projection && isRecapture" class="pj-capture__muted">
                {{
                    t('projections.capture.current', {
                        amount: money(projection.startBalance.amount),
                        date: formatProjectionDate(projection.startDate, locale)
                    })
                }}
            </p>

            <p v-if="loading" class="pj-capture__muted">{{ t('projections.loading') }}</p>
            <AppAlert v-else-if="loadError" type="error">{{ loadError }}</AppAlert>
            <p v-else-if="!accounts.length" class="pj-capture__muted">
                {{ t('projections.source.noAccounts', { currency: projection?.currency ?? '' }) }}
            </p>
            <div v-else class="pj-capture__accounts">
                <AppCheckbox
                    v-for="account in accounts"
                    :key="account.publicId"
                    :model-value="checked.includes(account.publicId)"
                    density="compact"
                    :data-test="`capture-${account.publicId}`"
                    @update:model-value="toggle(account.publicId, $event)"
                >
                    <template #label>
                        <span class="pj-capture__account">
                            <span>{{ account.name }}</span>
                            <span class="pj-capture__balance">{{ money(account.balance) }}</span>
                        </span>
                    </template>
                </AppCheckbox>
                <div class="su-kv su-kv--strong" aria-live="polite">
                    <span>{{ t('projections.source.sum') }}</span
                    ><span>{{ money(sum) }}</span>
                </div>
            </div>
        </div>

        <template #footer="{ close }">
            <button type="button" class="su-btn su-btn--ghost" @click="close">{{ t('common.cancel') }}</button>
            <button
                type="button"
                class="su-btn su-btn--ink"
                data-test="capture-submit"
                :disabled="store.acting || loading || !accounts.length"
                @click="submit"
            >
                {{ t('projections.capture.submit') }}
            </button>
        </template>
    </AppModalBase>
</template>

<style scoped>
.pj-capture {
    display: grid;
    gap: 12px;
}

.pj-capture__lead,
.pj-capture__muted {
    margin: 0;
    font-size: 14px;
}

.pj-capture__muted {
    color: var(--gray);
    font-size: 13px;
}

.pj-capture__accounts {
    display: grid;
    gap: 4px;
}

.pj-capture__account {
    display: flex;
    justify-content: space-between;
    gap: 16px;
    width: 100%;
}

.pj-capture__balance {
    color: var(--gray);
    font-variant-numeric: tabular-nums;
}
</style>
