<script lang="ts">
/**
 * Enveloppe de `v-progress-circular` (sortie de Vuetify, phase 2) : rend `VProgressCircular` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VProgressCircular } from 'vuetify/components/VProgressCircular';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppProgressCircular', VProgressCircular);
</script>
