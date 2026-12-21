<script lang="ts">
/**
 * Enveloppe de `v-overlay` (sortie de Vuetify, phase 2) : rend `VOverlay` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VOverlay } from 'vuetify/components/VOverlay';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppOverlay', VOverlay);
</script>
