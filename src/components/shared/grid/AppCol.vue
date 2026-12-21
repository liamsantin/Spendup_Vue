<script lang="ts">
/**
 * Enveloppe de `v-col` (sortie de Vuetify, phase 2) : rend `VCol` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VCol } from 'vuetify/components/VGrid';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppCol', VCol);
</script>
