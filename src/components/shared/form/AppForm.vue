<script lang="ts">
/**
 * Enveloppe de `v-form` (sortie de Vuetify, phase 2) : rend `VForm` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VForm } from 'vuetify/components/VForm';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppForm', VForm);
</script>
