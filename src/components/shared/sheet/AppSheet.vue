<script lang="ts">
/**
 * Enveloppe de `v-sheet` (sortie de Vuetify, phase 2) : rend `VSheet` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VSheet } from 'vuetify/components/VSheet';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppSheet', VSheet);
</script>
