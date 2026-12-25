<script setup lang="ts">
import { computed } from 'vue';
import { useFriendAvatarUrl } from '@/features/friends/composables/useFriendAvatarUrl';
import { getFriendDisplayName, getFriendProfileLabel } from '@/features/friends/display-name';
import { useFriendsStore } from '@/features/friends/stores/friends-store';
import type { FriendUser } from '@/features/friends/types';
import AppAvatar from '@/components/shared/avatar/AppAvatar.vue';
import AppImage from '@/components/shared/image/AppImage.vue';
import AppListItem from '@/components/shared/list/AppListItem.vue';

const props = withDefaults(
    defineProps<{
        user: FriendUser;
        friendshipPublicId?: string | null;
        nickname?: string | null;
        subtitle?: string | null;
        highlight?: boolean;
        variant?: 'default' | 'glass';
        index?: number;
    }>(),
    { variant: 'glass', index: 0 }
);

const store = useFriendsStore();
const title = computed(() => getFriendDisplayName(props.user, props.nickname));
const secondaryLine = computed(() => {
    if (props.nickname?.trim()) {
        const profile = getFriendProfileLabel(props.user);
        if (props.subtitle) {
            return `${profile} · ${props.subtitle}`;
        }
        return profile;
    }
    return props.subtitle || props.user.username || props.user.publicId;
});
const focused = computed(
    () => props.highlight === true || (!!props.friendshipPublicId && store.isFocusedFriendship(props.friendshipPublicId))
);

const { avatarSrc } = useFriendAvatarUrl(
    () => props.user.publicId,
    () => props.user.profilePicture
);
</script>

<template>
    <div
        v-if="variant === 'glass'"
        class="su-person"
        :class="{ 'is-focused': focused }"
        :style="{ '--i': index }"
        :data-friendship-id="friendshipPublicId || undefined"
    >
        <img class="su-person__avatar" :src="avatarSrc" width="44" height="44" :alt="title" />
        <div class="su-person__meta">
            <p class="su-person__name">{{ title }}</p>
            <p class="su-person__sub">{{ secondaryLine }}</p>
        </div>
        <div class="su-person__actions" @click.stop>
            <slot name="actions" />
        </div>
    </div>
    <!-- `link` active le survol (comme les items notifications cliquables). -->
    <AppListItem
        v-else
        link
        color="primary"
        class="friend-list-item px-2 py-3"
        rounded="md"
        :data-friendship-id="friendshipPublicId || undefined"
        :class="{ 'bg-lightprimary': focused }"
        @click.prevent
    >
        <template #prepend>
            <AppAvatar size="46" class="mr-3" color="lightprimary">
                <AppImage :src="avatarSrc" width="46" height="46" cover eager :alt="title" />
            </AppAvatar>
        </template>

        <div class="d-flex align-start justify-space-between ga-2 w-100">
            <div class="min-width-0">
                <h6 class="text-subtitle-1 font-weight-bold mb-1 text-truncate">{{ title }}</h6>
                <p class="text-body-2 text-medium-emphasis mb-0 text-truncate">
                    {{ secondaryLine }}
                </p>
            </div>
            <div class="d-flex flex-wrap justify-end ga-2 friend-list-item__actions" @click.stop>
                <slot name="actions" />
            </div>
        </div>
    </AppListItem>
</template>

<style scoped>
.friend-list-item__actions {
    position: relative;
    z-index: 2;
}

/* ligne étroite (téléphone, demi-colonne) : des actions trop larges passent sous le nom au lieu de l'écraser */
.su-person {
    flex-wrap: wrap;
}

.su-person__meta {
    flex: 1 1 96px;
}

.su-person__actions {
    max-width: 100%;
    margin-left: auto;
}
</style>
