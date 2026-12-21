<!-- ===============================|| Blank Layout ||=============================== -->
<template>
    <AppRoot>
        <main id="main-content" tabindex="-1">
            <RouterView />
        </main>
    </AppRoot>
</template>
<script setup lang="ts">
import { RouterView } from 'vue-router';
import AppRoot from '@/components/shared/root/AppRoot.vue';
</script>
