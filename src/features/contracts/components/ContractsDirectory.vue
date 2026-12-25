<script setup lang="ts">
/**
 * Liste des contrats : « À résilier bientôt » d'abord (dernier jour dans 60 jours), puis les autres.
 * Filtres portés par la page : onglet (en cours / terminés), recherche, type.
 */
import { computed, onMounted, onUnmounted } from 'vue';
import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppLoading from '@/components/shared/progress/AppLoading.vue';
import { getErrorMessage } from '@/utils/errors/app-error';
import ContractCard from '@/features/contracts/components/list/ContractCard.vue';
import { isContractOpen, matchesContractSearch } from '@/features/contracts/format';
import { useContractsStore } from '@/features/contracts/stores/contracts-store';
import { CONTRACT_SOON_DAYS, type Contract, type ContractType } from '@/features/contracts/types';

const props = defineProps<{ tab: 'current' | 'ended'; search: string; type: ContractType | null }>();
const emit = defineEmits<{ open: [contract: Contract] }>();
const { t } = useI18n();
const store = useContractsStore();

const visible = computed(() =>
    store.items.filter(
        (c) =>
            (props.tab === 'current' ? isContractOpen(c) : !isContractOpen(c)) &&
            (!props.type || c.type === props.type) &&
            matchesContractSearch(c, props.search)
    )
);

const isSoon = (c: Contract) =>
    c.status === 'active' && !c.cancellationEffectiveOn && c.daysToDeadline !== null && c.daysToDeadline <= CONTRACT_SOON_DAYS;

const sections = computed(() => {
    if (props.tab === 'ended') return [{ id: 'ended', title: null as string | null, items: visible.value }];
    const soon = visible.value.filter(isSoon);
    const others = visible.value.filter((c) => !isSoon(c));
    return [
        { id: 'soon', title: soon.length ? t('contractsPage.sections.soon') : null, items: soon },
        { id: 'others', title: soon.length && others.length ? t('contractsPage.sections.others') : null, items: others }
    ].filter((section) => section.items.length);
});

const emptyCopy = computed(() => {
    if (props.search || props.type) return t('contractsPage.empty.filtered');
    return props.tab === 'ended' ? t('contractsPage.empty.ended') : t('contractsPage.empty.current');
});

const loadError = computed(() => store.error);

function load(force = false) {
    void store.loadList({ force }).catch((e: unknown) => {
        store.error = getErrorMessage(e);
    });
}

function onVisibilityChange() {
    if (document.visibilityState === 'visible' && store.initialized) load(true);
}

onMounted(() => {
    document.addEventListener('visibilitychange', onVisibilityChange);
    load();
});

onUnmounted(() => document.removeEventListener('visibilitychange', onVisibilityChange));
</script>

<template>
    <div class="contracts-directory">
        <AppAlert v-if="loadError" type="error" class="su-alert" closable @dismiss="store.clearError()">{{ loadError }}</AppAlert>
        <AppLoading v-if="store.loading && !store.items.length" />
        <div v-else-if="!visible.length" class="su-empty">
            <p>{{ emptyCopy }}</p>
        </div>
        <template v-else>
            <section v-for="section in sections" :key="section.id" class="contracts-directory__section">
                <h2 v-if="section.title" class="contracts-directory__title">{{ section.title }}</h2>
                <div class="contracts-directory__list">
                    <ContractCard
                        v-for="contract in section.items"
                        :key="contract.publicId"
                        :contract="contract"
                        @open="emit('open', $event)"
                    />
                </div>
            </section>
        </template>
    </div>
</template>

<style scoped>
/* le plateau ne défile pas (body-scroll désactivé) : la liste porte son propre défilement */
.contracts-directory {
    flex: 1 1 auto;
    width: 100%;
    min-width: 0;
    min-height: 0;
    overflow-y: auto;
    padding: 8px 0 24px;
}

.contracts-directory__section + .contracts-directory__section {
    margin-top: 40px;
}

.contracts-directory__title {
    margin: 0 0 16px;
    font-size: 15px;
    font-weight: 700;
}

.contracts-directory__list {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 40px 32px;
}

@media (max-width: 1199.98px) {
    .contracts-directory__list {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }
}

@media (max-width: 767px) {
    .contracts-directory {
        padding: 0 0 16px;
    }

    .contracts-directory__list {
        grid-template-columns: minmax(0, 1fr);
        gap: 32px;
    }
}
</style>
