<script lang="ts">
/**
 * Enveloppe de `v-toolbar` (sortie de Vuetify, phase 2) : rend `VToolbar` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VToolbar } from 'vuetify/components/VToolbar';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppToolbar', VToolbar);
</script>
