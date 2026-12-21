<script lang="ts">
/**
 * Enveloppe de `v-expansion-panel-title` (sortie de Vuetify, phase 2) : rend `VExpansionPanelTitle` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VExpansionPanelTitle } from 'vuetify/components/VExpansionPanel';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppExpansionPanelTitle', VExpansionPanelTitle);
</script>
