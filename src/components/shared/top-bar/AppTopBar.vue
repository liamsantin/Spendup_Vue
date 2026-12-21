<script lang="ts">
/**
 * Enveloppe de `v-app-bar` (sortie de Vuetify, phase 2) : rend `VAppBar` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VAppBar } from 'vuetify/components/VAppBar';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppTopBar', VAppBar);
</script>
