<script setup lang="ts">
defineOptions({ name: 'ShareInviteFriendList' });

import { useI18n } from 'vue-i18n';
import { CircleCheckIcon } from 'vue-tabler-icons';
import { FriendListItem } from '@/features/friends';
import type { FriendItem } from '@/features/friends';
import AppLoading from '@/components/shared/progress/AppLoading.vue';

defineProps<{
    loading: boolean;
    hasAvailable: boolean;
    friends: FriendItem[];
    selectedUserPublicId: string | null;
}>();

const emit = defineEmits<{
    select: [userPublicId: string];
}>();

const { t } = useI18n();
</script>

<template>
    <AppLoading v-if="loading" class="share-invite-friend-list__placeholder" bare />
    <div v-else-if="!hasAvailable" class="share-invite-friend-list__placeholder text-medium-emphasis text-body-2">
        {{ t('comptesPage.share.emptyFriends') }}
    </div>
    <div v-else-if="!friends.length" class="share-invite-friend-list__placeholder text-medium-emphasis text-body-2">
        {{ t('comptesPage.share.noMatchingFriends') }}
    </div>
    <div v-else role="radiogroup" :aria-label="t('comptesPage.share.fields.friend')">
        <FriendListItem
            v-for="friend in friends"
            :key="friend.user.publicId"
            class="share-invite-friend-list__row"
            role="radio"
            tabindex="0"
            :aria-checked="selectedUserPublicId === friend.user.publicId"
            :user="friend.user"
            :nickname="friend.nickname"
            :highlight="selectedUserPublicId === friend.user.publicId"
            @click="emit('select', friend.user.publicId)"
            @keydown.enter.prevent="emit('select', friend.user.publicId)"
            @keydown.space.prevent="emit('select', friend.user.publicId)"
        >
            <template #actions>
                <CircleCheckIcon v-if="selectedUserPublicId === friend.user.publicId" :size="22" stroke-width="1.8" />
            </template>
        </FriendListItem>
    </div>
</template>

<style scoped>
.share-invite-friend-list__placeholder {
    display: flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    min-height: 96px;
    height: 100%;
    padding: 16px;
    text-align: center;
}

.share-invite-friend-list__row:focus-visible {
    outline: 2px solid var(--ink);
    outline-offset: -2px;
}
</style>
