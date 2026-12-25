<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { RouterLink } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { CONTRACTS_PATH, contractDetailPath } from '@/features/contracts/paths';
import { formatCalendarDate } from '@/features/contracts/format';
import { useContractsStore } from '@/features/contracts/stores/contracts-store';
import { dueSoonContracts } from '@/features/contracts/dashboard';

const { t, locale } = useI18n();
const store = useContractsStore();

/** Derniers jours pour résilier dans les 30 jours ; la carte n'apparaît que s'il y en a. */
const rows = computed(() => dueSoonContracts(store.items));

onMounted(() => {
    void store.loadList().catch(() => undefined);
});
</script>

<template>
    <section v-if="rows.length" class="su-section dash-contracts">
        <header class="su-section__head">
            <h2>{{ t('dashboard.contracts.title') }}</h2>
            <RouterLink :to="CONTRACTS_PATH" class="su-link">{{ t('dashboard.actions.seeAll') }}</RouterLink>
        </header>
        <ul class="dash-contracts__list">
            <li v-for="contract in rows" :key="contract.publicId">
                <RouterLink class="su-kv dash-contract" :to="contractDetailPath(contract.publicId)">
                    <span class="dash-contract__name">{{ contract.name }}</span>
                    <span class="dash-contract__sub" :class="{ 'su-over': (contract.daysToDeadline ?? 99) <= 7 }">
                        {{
                            t(
                                'contractsPage.card.deadline',
                                {
                                    date: formatCalendarDate(contract.cancellationDeadline!, locale),
                                    days: contract.daysToDeadline
                                },
                                contract.daysToDeadline ?? 0
                            )
                        }}
                    </span>
                </RouterLink>
            </li>
        </ul>
    </section>
</template>

<style scoped>
/* À résilier bientôt : ligne nom / dernier jour sur filet fin, comme les objectifs d'épargne. */
.dash-contracts__list {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
}

/* le délai passe sous le nom quand les deux ne tiennent pas sur la ligne */
.dash-contract {
    flex-wrap: wrap;
    gap: 2px 16px;
    padding: 12px 0;
    color: inherit;
    text-decoration: none;
    transition: background 0.15s var(--ease);
}

.dash-contract:hover {
    background: var(--soft);
}

.dash-contract > .dash-contract__name {
    min-width: 0;
    overflow: hidden;
    color: var(--ink);
    font-weight: 700;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.dash-contract > .dash-contract__sub {
    flex: none;
    color: var(--gray);
    font-size: 13px;
}
</style>
