<script lang="ts">
/**
 * Enveloppe de `v-icon` (sortie de Vuetify, phase 2) : rend `VIcon` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VIcon } from 'vuetify/components/VIcon';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppIcon', VIcon);
</script>
