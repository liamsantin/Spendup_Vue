<script lang="ts">
/**
 * Enveloppe de `v-divider` (sortie de Vuetify, phase 2) : rend `VDivider` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VDivider } from 'vuetify/components/VDivider';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppDivider', VDivider);
</script>
