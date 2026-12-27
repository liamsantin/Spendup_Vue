<script setup lang="ts">
import { RouterView } from 'vue-router';
import { useAppSettingsStore } from '@/app/stores/app-settings-store';
import { useIdleLogout } from '@/features/auth/composables/useIdleLogout';
import StepUpDialog from '@/features/auth/components/StepUpDialog.vue';
import VaultHost from '@/features/vault/components/VaultHost.vue';
import UndoBar from '@/features/undo/components/UndoBar.vue';
import PlanSelectorHost from '@/features/subscription/components/PlanSelectorHost.vue';
import AppShell from '@/layouts/shell/components/AppShell.vue';
import { useShellNav } from '@/layouts/shell/composables/useShellNav';
import DemoBanner from '@/features/demo/DemoBanner.vue';
import { demoActive } from '@/features/demo/session';
import AppLocaleProvider from '@/components/shared/locale-provider/AppLocaleProvider.vue';
import AppRoot from '@/components/shared/root/AppRoot.vue';

const appSettings = useAppSettingsStore();
useIdleLogout();

const { open, openId, activeId, primaryNav, secondaryNav, headerLinks, headerMenus, unreadCount, title, setNavOrder } = useShellNav();
</script>

<template>
    <AppLocaleProvider :locale="appSettings.locale">
        <AppRoot :theme="appSettings.actTheme" class="app-shell-host" :class="appSettings.actTheme">
            <AppShell
                v-model:open="open"
                v-model:open-id="openId"
                v-model:active-id="activeId"
                :items="primaryNav"
                :bottom-items="secondaryNav"
                :notifications="unreadCount"
                :header-links="headerLinks"
                :header-menus="headerMenus"
                :title="title"
                @reorder="setNavOrder"
            >
                <div class="page-content maxWidth">
                    <DemoBanner v-if="demoActive" />
                    <RouterView />
                </div>
            </AppShell>

            <StepUpDialog />
            <PlanSelectorHost />
            <VaultHost />
            <UndoBar />
        </AppRoot>
    </AppLocaleProvider>
</template>

<style scoped>
.app-shell-host {
    background: transparent !important;
    height: 100%;
    overflow: hidden;
}

.app-shell-host :deep(.app-root__wrap) {
    min-height: 100vh;
    min-height: 100dvh;
    height: 100%;
    overflow: hidden;
}
</style>
