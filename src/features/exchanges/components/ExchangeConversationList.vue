<script setup lang="ts">
/** Colonne des conversations : amis et membres du foyer, ceux qui attendent une réponse en tête, avec recherche. */
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { SearchIcon } from 'vue-tabler-icons';
import ExchangeConversationRow from '@/features/exchanges/components/ExchangeConversationRow.vue';
import { sortExchangeContacts, type ExchangeContact } from '@/features/exchanges/contacts';
import { useExchangesStore } from '@/features/exchanges/stores/exchanges-store';
import AppLoading from '@/components/shared/progress/AppLoading.vue';

const props = defineProps<{ contacts: ExchangeContact[]; selectedId: string | null; loading?: boolean }>();
const { t, locale } = useI18n();
const store = useExchangesStore();
const query = ref('');

const visible = computed(() => {
    const needle = query.value.trim().toLocaleLowerCase();
    const filtered = needle ? props.contacts.filter((contact) => contact.name.toLocaleLowerCase().includes(needle)) : props.contacts;
    return sortExchangeContacts(filtered, store.badgeFor, locale.value);
});
</script>

<template>
    <aside class="conv-list">
        <label class="conv-list__search">
            <SearchIcon :size="16" stroke-width="1.7" />
            <input v-model="query" type="search" :placeholder="t('exchanges.chat.search')" :aria-label="t('exchanges.chat.search')" />
        </label>
        <div class="conv-list__items">
            <AppLoading v-if="loading && !contacts.length" class="conv-list__state" bare />
            <p v-else-if="!contacts.length" class="conv-list__state">{{ t('exchanges.send.noRecipient') }}</p>
            <p v-else-if="!visible.length" class="conv-list__state">{{ t('exchanges.chat.noMatch') }}</p>
            <ExchangeConversationRow
                v-for="contact in visible"
                :key="contact.publicId"
                :contact="contact"
                :active="contact.publicId === selectedId"
                :badge="store.badgeFor(contact.publicId)"
            />
        </div>
    </aside>
</template>

<style scoped>
.conv-list {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
    border-right: 1px solid var(--line);
    background: var(--bg);
}

.conv-list__search {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 8px;
    padding: 0 12px;
    height: 36px;
    border-radius: 0;
    background: var(--soft);
    color: var(--gray);
}

.conv-list__search input {
    flex: 1;
    min-width: 0;
    border: 0;
    outline: 0;
    background: transparent;
    color: var(--ink);
    font: inherit;
}

.conv-list__items {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    padding: 0 8px 12px;
    scrollbar-width: thin;
}

.conv-list__state {
    margin: 24px 12px;
    color: var(--gray);
    font-size: 0.9rem;
    text-align: center;
}
</style>
