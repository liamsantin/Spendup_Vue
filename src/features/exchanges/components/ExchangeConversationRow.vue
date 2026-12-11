<script setup lang="ts">
/** Ligne d’une conversation : avatar, nom, lien (ami, foyer) et pastille des éléments qui attendent ma réponse. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink } from 'vue-router';
import { useFriendAvatarUrl } from '@/features/friends/composables/useFriendAvatarUrl';
import type { ExchangeContact } from '@/features/exchanges/contacts';
import { exchangeConversationPath } from '@/features/exchanges/paths';

const props = defineProps<{ contact: ExchangeContact; active: boolean; badge: number }>();
const { t } = useI18n();
const { avatarSrc } = useFriendAvatarUrl(
    () => props.contact.publicId,
    () => props.contact.profilePicture
);
const relation = computed(() => t(`exchanges.send.kinds.${props.contact.kind}`));
</script>

<template>
    <RouterLink
        :to="exchangeConversationPath(contact.publicId)"
        class="conv-row"
        :class="{ 'is-active': active, 'has-badge': badge > 0 }"
        :aria-current="active ? 'page' : undefined"
        :data-contact-id="contact.publicId"
    >
        <img class="conv-row__avatar" :src="avatarSrc" width="44" height="44" alt="" />
        <span class="conv-row__text">
            <span class="conv-row__name">{{ contact.name }}</span>
            <span class="conv-row__sub">{{ badge > 0 ? t('exchanges.chat.waiting', { count: badge }) : relation }}</span>
        </span>
        <span v-if="badge > 0" class="conv-row__badge">{{ badge }}</span>
    </RouterLink>
</template>

<style scoped>
.conv-row {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px 10px;
    border-radius: 12px;
    color: var(--ink);
    text-decoration: none;
}

.conv-row:hover {
    background: var(--soft);
}

.conv-row.is-active {
    background: var(--blue-soft);
}

.conv-row__avatar {
    flex: none;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    object-fit: cover;
}

.conv-row__text {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
}

.conv-row__name,
.conv-row__sub {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
}

.conv-row__name {
    font-weight: 600;
}

.conv-row__sub {
    color: var(--gray);
    font-size: 0.8rem;
}

.conv-row.has-badge .conv-row__sub {
    color: var(--blue-ink);
    font-weight: 600;
}

.conv-row__badge {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    min-width: 20px;
    height: 20px;
    padding: 0 6px;
    border-radius: 999px;
    background: var(--blue-btn);
    color: #fff;
    font-size: 0.72rem;
    font-weight: 700;
}
</style>
