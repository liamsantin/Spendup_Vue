<script lang="ts">
/**
 * Enveloppe de `v-window` (sortie de Vuetify, phase 2) : rend `VWindow` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VWindow } from 'vuetify/components/VWindow';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppWindow', VWindow);
</script>
