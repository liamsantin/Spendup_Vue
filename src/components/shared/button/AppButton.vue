<script lang="ts">
/**
 * Enveloppe de `v-btn` (sortie de Vuetify, phase 2) : rend `VBtn` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VBtn } from 'vuetify/components/VBtn';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppButton', VBtn);
</script>
