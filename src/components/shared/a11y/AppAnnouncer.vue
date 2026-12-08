<script setup lang="ts">
/** Zones vivantes permanentes de l'annonceur global (voir `@/app/a11y/announcer`). */
import { assertiveMessage, politeMessage } from '@/app/a11y/announcer';
</script>

<template>
    <div class="d-sr-only" role="status" aria-live="polite" aria-atomic="true" data-test="announcer-polite">{{ politeMessage }}</div>
    <div class="d-sr-only" role="alert" aria-live="assertive" aria-atomic="true" data-test="announcer-assertive">
        {{ assertiveMessage }}
    </div>
</template>
