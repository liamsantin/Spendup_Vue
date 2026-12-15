<script setup lang="ts">
/**
 * Un cas du banc visuel : titre fixe + scène de largeur fixe, repérée par `data-bench="<id>"`.
 * Le test capture la scène (`[data-bench="<id>"] .bench-case__stage`) et ses styles calculés.
 * `id` : `<composant>--<variante>` en kebab-case, unique dans la section, stable dans le temps.
 * `value` (facultatif) : valeur ou journal d'événements du cas, affiché sous la scène (hors capture)
 * pour les tests de comportement (`[data-bench="<id>"] [data-bench-output]`).
 */
defineOptions({ name: 'BenchCase' });

import { computed } from 'vue';

const props = withDefaults(
    defineProps<{
        id: string;
        /** Largeur de la scène en px (défaut 360). */
        width?: number;
        value?: unknown;
    }>(),
    { width: 360, value: undefined }
);

const output = computed(() => (typeof props.value === 'string' ? props.value : JSON.stringify(props.value)));
</script>

<template>
    <section class="bench-case" :data-bench="id" :aria-label="id">
        <h2 class="bench-case__title">{{ id }}</h2>
        <div class="bench-case__stage" :style="{ width: `${width}px` }">
            <slot />
        </div>
        <output v-if="value !== undefined" class="bench-case__output" :aria-label="`${id} — valeur`" data-bench-output>{{ output }}</output>
    </section>
</template>

<style scoped>
.bench-case {
    display: inline-flex;
    flex-direction: column;
    gap: 8px;
    margin: 0 24px 24px 0;
    vertical-align: top;
}

.bench-case__title {
    margin: 0;
    font-size: 12px;
    font-weight: 400;
}

.bench-case__stage {
    /* marge intérieure : ombres, contours de focus et libellés flottants restent dans la capture */
    padding: 12px;
}

.bench-case__output {
    font-family: monospace;
    font-size: 12px;
    white-space: pre-wrap;
}
</style>
