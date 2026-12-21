<script lang="ts">
/**
 * Enveloppe de `v-progress-linear` (sortie de Vuetify, phase 2) : rend `VProgressLinear` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VProgressLinear } from 'vuetify/components/VProgressLinear';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppProgressLinear', VProgressLinear);
</script>
