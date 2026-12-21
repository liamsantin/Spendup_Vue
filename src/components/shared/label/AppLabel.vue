<script lang="ts">
/**
 * Enveloppe de `v-label` (sortie de Vuetify, phase 2) : rend `VLabel` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VLabel } from 'vuetify/components/VLabel';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppLabel', VLabel);
</script>
