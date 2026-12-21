<script lang="ts">
/**
 * Enveloppe de `v-navigation-drawer` (sortie de Vuetify, phase 2) : rend `VNavigationDrawer` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VNavigationDrawer } from 'vuetify/components/VNavigationDrawer';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppNavigationDrawer', VNavigationDrawer);
</script>
