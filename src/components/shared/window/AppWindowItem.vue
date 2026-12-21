<script lang="ts">
/**
 * Enveloppe de `v-window-item` (sortie de Vuetify, phase 2) : rend `VWindowItem` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VWindowItem } from 'vuetify/components/VWindow';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppWindowItem', VWindowItem);
</script>
