<script setup lang="ts">
/** Banc visuel — boutons et petits éléments (v-btn, v-chip, v-badge, v-avatar, v-icon, v-img, v-divider…). */
defineOptions({ name: 'BoutonsBench' });

import BenchCase from '../BenchCase.vue';
</script>

<template>
    <BenchCase id="btn--primaire">
        <v-btn color="primary">Enregistrer</v-btn>
    </BenchCase>
    <BenchCase id="btn--plat">
        <v-btn flat>Annuler</v-btn>
    </BenchCase>
</template>
