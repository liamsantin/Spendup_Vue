<script setup lang="ts">
/** En-tête de la fiche d’une personne : identité, lien, solde des dettes ouvertes, partages, mention d’effacement. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink } from 'vue-router';
import { useFriendAvatarUrl } from '@/features/friends/composables/useFriendAvatarUrl';
import { formatSharedDebtAmount } from '@/features/shared-debts/format';
import { resolveFormatLocale } from '@/features/user-settings/display-preferences';
import { exchangePersonName, exchangeRelationKeys } from '@/features/exchanges/format';
import type { ExchangeThread } from '@/features/exchanges/types';

const props = defineProps<{ thread: ExchangeThread }>();
const { t, locale } = useI18n();

const name = computed(() => exchangePersonName(props.thread.person));
const relations = computed(() => exchangeRelationKeys(props.thread.person));
const { avatarSrc } = useFriendAvatarUrl(
    () => props.thread.person.publicId,
    () => props.thread.person.profilePicture
);

function balanceText(net: number, currency: string): string {
    const amount = formatSharedDebtAmount(Math.abs(net), currency, resolveFormatLocale(locale.value));
    if (net > 0) return t('exchanges.header.owesMe', { amount });
    if (net < 0) return t('exchanges.header.iOwe', { amount });
    return t('exchanges.header.settled');
}
</script>

<template>
    <section class="su-surface exchange-header">
        <div class="exchange-header__identity">
            <img class="su-person__avatar" :src="avatarSrc" width="56" height="56" :alt="name" />
            <div class="min-width-0">
                <p class="exchange-header__name">{{ name }}</p>
                <div class="exchange-header__chips">
                    <span v-for="key in relations" :key="key" class="su-chip" style="--chip-color: var(--blue)">
                        {{ t(`exchanges.header.relation.${key}`) }}
                    </span>
                    <span v-if="!thread.person.canExchange" class="su-chip" style="--chip-color: var(--gray)">
                        {{ t('exchanges.header.readOnly') }}
                    </span>
                </div>
            </div>
        </div>
        <ul class="exchange-header__facts">
            <li v-if="thread.openDebtCount === 0">
                <RouterLink to="/app/patrimoine/dettes/amis">{{ t('exchanges.header.noOpenDebt') }}</RouterLink>
            </li>
            <li v-for="line in thread.openDebtBalance" :key="line.currency">
                <RouterLink to="/app/patrimoine/dettes/amis">{{ balanceText(line.net, line.currency) }}</RouterLink>
            </li>
            <li>
                <RouterLink to="/app/partages">{{
                    t('exchanges.header.shares', { count: thread.shareCount }, thread.shareCount)
                }}</RouterLink>
            </li>
        </ul>
        <p class="exchange-header__ephemeral">{{ t('exchanges.header.ephemeral', { days: thread.retentionDays }) }}</p>
    </section>
</template>

<style scoped>
.exchange-header {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 16px;
}

.exchange-header__identity {
    display: flex;
    align-items: center;
    gap: 12px;
}

.exchange-header__name {
    margin: 0;
    font-weight: 700;
    font-size: 1.1rem;
}

.exchange-header__chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 4px;
}

.exchange-header__facts {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 20px;
    margin: 0;
    padding: 0;
    list-style: none;
}

.exchange-header__ephemeral {
    margin: 0;
    font-size: 0.85rem;
    color: var(--t-gray-ink, inherit);
}
</style>
