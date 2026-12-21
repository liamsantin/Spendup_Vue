<script lang="ts">
/**
 * Enveloppe de `v-container` (sortie de Vuetify, phase 2) : rend `VContainer` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VContainer } from 'vuetify/components/VGrid';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppContainer', VContainer);
</script>
