<script lang="ts">
/**
 * Enveloppe de `v-checkbox` (sortie de Vuetify, phase 2) : rend `VCheckbox` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VCheckbox } from 'vuetify/components/VCheckbox';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppCheckboxField', VCheckbox);
</script>
