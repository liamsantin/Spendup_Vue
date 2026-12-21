<script lang="ts">
/**
 * Enveloppe de `v-text-field` (sortie de Vuetify, phase 2) : rend `VTextField` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VTextField } from 'vuetify/components/VTextField';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppTextField', VTextField);
</script>
