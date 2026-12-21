<script lang="ts">
/**
 * Enveloppe de `v-expansion-panel` (sortie de Vuetify, phase 2) : rend `VExpansionPanel` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VExpansionPanel } from 'vuetify/components/VExpansionPanel';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppExpansionPanel', VExpansionPanel);
</script>
