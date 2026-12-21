<script lang="ts">
/**
 * Enveloppe de `v-defaults-provider` (sortie de Vuetify, phase 2) : rend `VDefaultsProvider` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VDefaultsProvider } from 'vuetify/components/VDefaultsProvider';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppDefaultsProvider', VDefaultsProvider);
</script>
