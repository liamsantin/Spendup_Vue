<script lang="ts">
/**
 * Enveloppe de `v-avatar` (sortie de Vuetify, phase 2) : rend `VAvatar` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VAvatar } from 'vuetify/components/VAvatar';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppAvatar', VAvatar);
</script>
