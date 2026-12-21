<script lang="ts">
/**
 * Enveloppe de `v-expansion-panels` (sortie de Vuetify, phase 2) : rend `VExpansionPanels` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VExpansionPanels } from 'vuetify/components/VExpansionPanel';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppExpansionPanels', VExpansionPanels);
</script>
