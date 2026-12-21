<script lang="ts">
/**
 * Enveloppe de `v-layout` (sortie de Vuetify, phase 2) : rend `VLayout` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VLayout } from 'vuetify/components/VLayout';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppLayout', VLayout);
</script>
