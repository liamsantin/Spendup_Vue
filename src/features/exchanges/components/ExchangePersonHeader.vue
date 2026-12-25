<script setup lang="ts">
/** En-tête d’une conversation : identité, lien, solde des dettes ouvertes et partages. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink } from 'vue-router';
import { ArrowLeftIcon } from 'vue-tabler-icons';
import { useFriendAvatarUrl } from '@/features/friends/composables/useFriendAvatarUrl';
import { formatSharedDebtAmount } from '@/features/shared-debts/format';
import { resolveFormatLocale } from '@/features/user-settings/display-preferences';
import { exchangePersonName, exchangeRelationKeys } from '@/features/exchanges/format';
import type { ExchangeThread } from '@/features/exchanges/types';

const props = defineProps<{ thread: ExchangeThread; showBack?: boolean }>();
const emit = defineEmits<{ back: [] }>();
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
    <header class="chat-head">
        <button v-if="showBack" type="button" class="chat-head__back" :aria-label="t('common.back')" @click="emit('back')">
            <ArrowLeftIcon :size="20" stroke-width="1.7" />
        </button>
        <img class="chat-head__avatar" :src="avatarSrc" width="34" height="34" :alt="name" />
        <div class="chat-head__who">
            <p class="chat-head__name">
                <span class="chat-head__label">{{ name }}</span>
                <span v-for="key in relations" :key="key" class="su-chip" style="--chip-color: var(--blue)">
                    {{ t(`exchanges.header.relation.${key}`) }}
                </span>
                <span v-if="!thread.person.canExchange" class="su-chip" style="--chip-color: var(--gray)">
                    {{ t('exchanges.header.readOnly') }}
                </span>
            </p>
            <p class="chat-head__facts">
                <RouterLink v-if="thread.openDebtCount === 0" to="/app/patrimoine/dettes/amis">{{
                    t('exchanges.header.noOpenDebt')
                }}</RouterLink>
                <RouterLink v-for="line in thread.openDebtBalance" :key="line.currency" to="/app/patrimoine/dettes/amis">
                    {{ balanceText(line.net, line.currency) }}
                </RouterLink>
                <RouterLink to="/app/partages">{{
                    t('exchanges.header.shares', { count: thread.shareCount }, thread.shareCount)
                }}</RouterLink>
            </p>
        </div>
    </header>
</template>

<style scoped>
.chat-head {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 12px;
    border-bottom: 1px solid var(--line);
    background: var(--bg);
}

.chat-head__back {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    border: 0;
    border-radius: 0;
    background: transparent;
    color: var(--ink);
    cursor: pointer;
}

.chat-head__back:hover {
    background: var(--soft);
}

.chat-head__avatar {
    flex: none;
    width: 34px;
    height: 34px;
    border-radius: 50%;
    object-fit: cover;
}

.chat-head__who {
    display: flex;
    flex: 1;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px 16px;
    min-width: 0;
}

.chat-head__name {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    margin: 0;
}

.chat-head__label {
    font-weight: 700;
    font-size: 1rem;
}

.chat-head__facts {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 14px;
    margin: 0 0 0 auto;
    font-size: 0.8rem;
}

.chat-head__facts a {
    display: inline-flex;
    align-items: center;
    min-height: 24px;
    color: var(--gray);
    text-decoration: none;
}

.chat-head__facts a:hover {
    color: var(--blue-ink);
    text-decoration: underline;
}
</style>
