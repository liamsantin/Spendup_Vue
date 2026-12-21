<script lang="ts">
/**
 * Enveloppe de `v-select` (sortie de Vuetify, phase 2) : rend `VSelect` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VSelect } from 'vuetify/components/VSelect';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppSelectField', VSelect);
</script>
