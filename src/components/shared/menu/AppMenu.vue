<script lang="ts">
/**
 * Enveloppe de `v-menu` (sortie de Vuetify, phase 2) : rend `VMenu` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VMenu } from 'vuetify/components/VMenu';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppMenu', VMenu);
</script>
