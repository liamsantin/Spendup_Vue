<script lang="ts">
/**
 * Enveloppe de `v-row` (sortie de Vuetify, phase 2) : rend `VRow` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VRow } from 'vuetify/components/VGrid';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppRow', VRow);
</script>
