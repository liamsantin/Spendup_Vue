<script setup lang="ts">
/**
 * Kit de récupération du Coffre (décision du 2026-12-07), document séparé du dossier : compte concerné, marche à suivre
 * et cases où l'utilisateur recopie **à la main** son code de récupération. Spend.Up ne connaît pas ce code (il n'est
 * montré qu'une fois) : il n'est jamais imprimé, et le kit ne fragilise pas le chiffrement.
 */
defineOptions({ name: 'LegacyVaultKitPrint' });

import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useAuthStore } from '@/features/auth/stores/auth-store';
import LegacyPrintFrame from '@/features/legacy/components/print/LegacyPrintFrame.vue';
import { formatLegacyDate } from '@/features/legacy/format';
import { RECOVERY_GROUP_SIZE, RECOVERY_GROUPS } from '@/features/vault/recovery-code';
import { useVaultStore } from '@/features/vault/stores/vault-store';

const open = defineModel<boolean>({ required: true });

const { t, locale } = useI18n();
const auth = useAuthStore();
const vault = useVaultStore();

const printedAt = computed(() => (open.value ? formatLegacyDate(new Date().toISOString(), locale.value) : ''));
const owner = computed(() => auth.displayName || '');
const email = computed(() => auth.user?.email ?? '');
const recoveryAt = computed(() => (vault.hasRecovery ? formatLegacyDate(vault.status?.recoveryCreatedAt, locale.value) : ''));
const groups = Array.from({ length: RECOVERY_GROUPS }, (_, index) => index);
const cells = Array.from({ length: RECOVERY_GROUP_SIZE }, (_, index) => index);
</script>

<template>
    <LegacyPrintFrame v-model="open" :label="t('legacyPage.print.kit.label')" test-id="legacy-print-kit">
        <header>
            <h1>{{ t('legacyPage.print.kit.title') }}</h1>
            <p v-if="owner || email" data-test="legacy-kit-account">
                {{ t('legacyPage.print.kit.account', { account: [owner, email].filter(Boolean).join(' · ') }) }}
            </p>
            <p class="legacy-print__muted">{{ t('legacyPage.print.kit.printedAt', { date: printedAt }) }}</p>
        </header>

        <p>{{ t('legacyPage.print.kit.what') }}</p>

        <div class="legacy-print__notice">
            <strong>{{ t('legacyPage.print.kit.codeTitle') }}</strong>
            <p class="legacy-print__muted">{{ t('legacyPage.print.kit.codeHint') }}</p>
            <div class="legacy-kit__code" data-test="legacy-kit-code">
                <span v-for="group in groups" :key="group" class="legacy-kit__group">
                    <span v-for="cell in cells" :key="cell" class="legacy-kit__cell" />
                </span>
            </div>
            <p class="legacy-print__muted" data-test="legacy-kit-recovery-state">
                {{ recoveryAt ? t('legacyPage.print.kit.recoveryAt', { date: recoveryAt }) : t('legacyPage.print.kit.noRecovery') }}
            </p>
        </div>

        <h2>{{ t('legacyPage.print.kit.stepsTitle') }}</h2>
        <ol>
            <li>{{ t('legacyPage.print.kit.steps.signIn') }}</li>
            <li>{{ t('legacyPage.print.kit.steps.restore') }}</li>
            <li>{{ t('legacyPage.print.kit.steps.newPassword') }}</li>
        </ol>

        <h2>{{ t('legacyPage.print.kit.heirsTitle') }}</h2>
        <p>{{ t('legacyPage.print.kit.heirs') }}</p>

        <h2>{{ t('legacyPage.print.kit.keepTitle') }}</h2>
        <p>{{ t('legacyPage.print.kit.keep') }}</p>
        <p>{{ t('legacyPage.print.kit.renew') }}</p>
    </LegacyPrintFrame>
</template>

<style>
.legacy-kit__code {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 10px;
    margin: 10px 0;
}

.legacy-kit__group {
    display: inline-flex;
}

.legacy-kit__cell {
    display: inline-block;
    width: 8mm;
    height: 10mm;
    border: 1px solid #111;
    border-left-width: 0;
}

.legacy-kit__cell:first-child {
    border-left-width: 1px;
}
</style>
