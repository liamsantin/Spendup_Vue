<script lang="ts">
/**
 * Enveloppe de `v-spacer` (sortie de Vuetify, phase 2) : rend `VSpacer` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VSpacer } from 'vuetify/components/VGrid';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppSpacer', VSpacer);
</script>
