<script lang="ts">
/**
 * Enveloppe de `v-virtual-scroll` (sortie de Vuetify, phase 2) : rend `VVirtualScroll` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VVirtualScroll } from 'vuetify/components/VVirtualScroll';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppVirtualScroll', VVirtualScroll);
</script>
