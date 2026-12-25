<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { useBreakpoints } from '@/app/composables/useBreakpoints';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import { shouldVirtualize } from '@/utils/helpers/list-virtualization';
import { useAccountsStore } from '@/features/accounts/stores/accounts-store';
import IncomingShareListItem from '@/features/accounts/components/list/IncomingShareListItem.vue';
import AppVirtualScroll from '@/components/shared/virtual-scroll/AppVirtualScroll.vue';
import AppLoading from '@/components/shared/progress/AppLoading.vue';

const { t } = useI18n();
const { smAndDown } = useBreakpoints();
const store = useAccountsStore();

function useVirtualList(length: number) {
    if (store.focusSharePublicId) return false;
    return !smAndDown.value && shouldVirtualize(length);
}
</script>

<template>
    <div>
        <AppAlert v-if="store.error" type="error" class="su-alert" closable :dismiss-ms="3000" @dismiss="store.clearError()">
            {{ store.error }}
        </AppAlert>

        <section class="su-section">
            <header class="su-section__head">
                <h2>{{ t('comptesPage.invitations.title') }}</h2>
                <p>
                    <template v-if="store.incomingCount > 0">{{ store.incomingCount }} · </template
                    >{{ t('comptesPage.invitations.subtitle') }}
                </p>
            </header>

            <AppLoading v-if="store.loadingIncoming && !store.incomingShares.length" />
            <div v-else-if="!store.incomingShares.length" class="su-empty">
                {{ t('comptesPage.empty.invitations') }}
            </div>
            <AppVirtualScroll
                v-else-if="useVirtualList(store.incomingShares.length)"
                :items="store.incomingShares"
                height="480"
                :item-height="120"
                class="py-0"
            >
                <template #default="{ item }">
                    <IncomingShareListItem :invite="item" />
                </template>
            </AppVirtualScroll>
            <div v-else class="invitations-list">
                <IncomingShareListItem v-for="invite in store.incomingShares" :key="invite.publicId" :invite="invite" />
            </div>
        </section>
    </div>
</template>
