<script lang="ts">
/**
 * Enveloppe de `v-date-picker` (sortie de Vuetify, phase 2) : rend `VDatePicker` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VDatePicker } from 'vuetify/components/VDatePicker';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppCalendar', VDatePicker);
</script>
