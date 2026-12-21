<script lang="ts">
/**
 * Enveloppe de `v-expansion-panel-text` (sortie de Vuetify, phase 2) : rend `VExpansionPanelText` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VExpansionPanelText } from 'vuetify/components/VExpansionPanel';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppExpansionPanelText', VExpansionPanelText);
</script>
