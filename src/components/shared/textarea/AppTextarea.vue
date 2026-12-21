<script lang="ts">
/**
 * Enveloppe de `v-textarea` (sortie de Vuetify, phase 2) : rend `VTextarea` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VTextarea } from 'vuetify/components/VTextarea';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppTextarea', VTextarea);
</script>
