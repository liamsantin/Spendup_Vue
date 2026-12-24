<script setup lang="ts">
/**
 * Confirmation avant d'écrire dans une période pointée et verrouillée. À poser une fois par écran qui écrit, avec
 * `usePeriodUnlock`.
 */
defineOptions({ name: 'PeriodUnlockModal' });

import { computed, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AppConfirmationModal from '@/components/shared/modal/AppConfirmationModal.vue';
import { usePeriodText } from '@/features/accounts/composables/usePeriodText';
import type { PeriodUnlock } from '@/features/accounts/composables/usePeriodUnlock';
import { useAccountsStore } from '@/features/accounts/stores/accounts-store';

const props = defineProps<{ unlock: PeriodUnlock }>();

const { t } = useI18n();
const accountsStore = useAccountsStore();
const periodText = usePeriodText();

const open = computed({
    get: () => props.unlock.open.value,
    set: (value: boolean) => {
        if (!value) props.unlock.cancel();
    }
});

/** Page ouverte par son adresse (un import, une échéance) : les comptes ne sont pas forcément chargés. */
watch(open, (value) => {
    if (value && !accountsStore.accounts.length) void accountsStore.loadAccounts().catch(() => undefined);
});

/** Une ligne par période. */
const periodTexts = computed(() =>
    props.unlock.periods.value.map((period) => {
        const account =
            accountsStore.accounts.find((item) => item.publicId === period.accountPublicId)?.name ?? t('transactionsPage.unknownAccount');
        return periodText(account, period.from, period.to);
    })
);
</script>

<template>
    <AppConfirmationModal
        v-model="open"
        :title="t('comptesPage.reconciliation.unlock.title')"
        :message="t('comptesPage.reconciliation.unlock.body')"
        :confirm-label="t('comptesPage.reconciliation.unlock.confirm')"
        @confirm="unlock.confirm()"
    >
        <template v-if="periodTexts.length" #header-extra>
            <ul class="period-unlock__periods" data-test="period-unlock-periods">
                <li v-for="text in periodTexts" :key="text">{{ text }}</li>
            </ul>
        </template>
    </AppConfirmationModal>
</template>

<style scoped>
.period-unlock__periods {
    margin: 12px 0 0;
    padding: 0;
    list-style: none;
    color: var(--ink);
    font-size: 14px;
    font-weight: 700;
    line-height: 1.5;
}
</style>
