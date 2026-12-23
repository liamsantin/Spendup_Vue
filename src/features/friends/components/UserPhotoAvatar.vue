<script setup lang="ts">
import { computed } from 'vue';
import { useFriendAvatarUrl } from '@/features/friends/composables/useFriendAvatarUrl';
import AppAvatar from '@/components/shared/avatar/AppAvatar.vue';
import AppImage from '@/components/shared/image/AppImage.vue';

const props = defineProps<{
    photoUrl?: string | null;
    /** Requis pour résoudre un hash uploadé (même logique que `useFriendAvatarUrl`). */
    userPublicId?: string | null;
    fallbackLabel?: string;
    size?: number | string;
    /** Passe `start` au `app-avatar` (ex. dans un AppChip). */
    start?: boolean;
}>();

const sizePx = computed(() => Number(props.size ?? 48));

const { avatarSrc } = useFriendAvatarUrl(
    () => props.userPublicId ?? '',
    () => props.photoUrl
);
</script>

<template>
    <AppAvatar :size="sizePx" class="su-avatar" :start="start">
        <AppImage :src="avatarSrc" :width="sizePx" :height="sizePx" cover eager :alt="fallbackLabel || 'avatar'" />
    </AppAvatar>
</template>
