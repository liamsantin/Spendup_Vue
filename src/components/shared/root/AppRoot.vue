<script lang="ts">
/**
 * Enveloppe de `v-app` (sortie de Vuetify, phase 2) : rend `VApp` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VApp } from 'vuetify/components/VApp';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppRoot', VApp);
</script>
