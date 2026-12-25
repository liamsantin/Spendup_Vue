<script setup lang="ts">
/**
 * Sélecteur de couleur Spend.Up — presets + panneau HSV/hex ancré sur l’icône.
 */
import AppMenu from '@/components/shared/menu/AppMenu.vue';
import { ColorPickerIcon, XIcon } from 'vue-tabler-icons';
import { useAppColorPicker } from '@/components/shared/color-picker/useAppColorPicker';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';
import { useUiText } from '@/components/shared/locale-provider/useUiText';

const props = withDefaults(
    defineProps<{
        modelValue?: string | null;
        colors?: readonly string[];
        label: string;
        clearLabel?: string;
        disabled?: boolean;
        hideLabel?: boolean;
    }>(),
    {
        modelValue: null,
        colors: () => [],
        clearLabel: undefined,
        disabled: false,
        hideLabel: false
    }
);

const emit = defineEmits<{
    'update:modelValue': [value: string | null];
}>();

const uiText = useUiText();

const {
    hue,
    saturation,
    value,
    isOpen,
    hexInput,
    areaEl,
    hueEl,
    currentHex,
    hueHex,
    previewColor,
    isLightColor,
    startDrag,
    onDragMove,
    endDrag,
    nudgeHue,
    onHexInput,
    onHexBlur,
    selectPreset,
    clearColor
} = useAppColorPicker({
    modelValue: () => props.modelValue,
    disabled: () => props.disabled,
    emit: (value) => emit('update:modelValue', value)
});
</script>

<template>
    <div class="app-color-picker" :class="{ 'app-color-picker--disabled': disabled }">
        <AppTextField
            :model-value="hexInput"
            :label="hideLabel ? undefined : label"
            :disabled="disabled"
            color="primary"
            variant="outlined"
            hide-details="auto"
            prefix="#"
            maxlength="8"
            placeholder="RRGGBB"
            spellcheck="false"
            autocomplete="off"
            class="app-color-picker__field"
            @update:model-value="onHexInput"
            @blur="onHexBlur"
        >
            <template #prepend-inner>
                <span
                    class="app-color-picker__swatch-preview"
                    :class="{ 'app-color-picker__swatch-preview--empty': !previewColor }"
                    :style="previewColor ? { backgroundColor: previewColor } : undefined"
                    aria-hidden="true"
                />
            </template>
            <template #append-inner>
                <AppMenu
                    v-model="isOpen"
                    :close-on-content-click="false"
                    :disabled="disabled"
                    location="bottom end"
                    offset="8"
                    min-width="0"
                    content-class="app-color-picker__menu"
                >
                    <template #activator="{ props: menuProps }">
                        <!-- `mousedown.stop` : sinon le champ prend le focus à la place du bouton. -->
                        <button
                            type="button"
                            class="app-color-picker__icon-btn"
                            :class="{ 'app-color-picker__icon-btn--active': isOpen }"
                            :disabled="disabled"
                            :aria-label="label"
                            :aria-expanded="isOpen"
                            v-bind="menuProps"
                            @mousedown.stop
                        >
                            <ColorPickerIcon :size="20" />
                        </button>
                    </template>

                    <div class="app-color-picker__panel" role="dialog" :aria-label="label">
                        <header class="app-color-picker__header">
                            <span class="app-color-picker__title">{{ label }}</span>
                            <button type="button" class="app-color-picker__close" :aria-label="uiText('$ui.close')" @click="isOpen = false">
                                <XIcon :size="18" />
                            </button>
                        </header>

                        <div
                            ref="areaEl"
                            class="app-color-picker__area"
                            :style="{ backgroundColor: hueHex }"
                            @pointerdown="startDrag('area', $event)"
                            @pointermove="onDragMove"
                            @pointerup="endDrag"
                            @pointercancel="endDrag"
                        >
                            <span
                                class="app-color-picker__area-handle"
                                :class="{ 'app-color-picker__area-handle--light': isLightColor }"
                                :style="{
                                    left: `${saturation * 100}%`,
                                    top: `${(1 - value) * 100}%`,
                                    backgroundColor: currentHex
                                }"
                            />
                        </div>

                        <div
                            ref="hueEl"
                            class="app-color-picker__hue"
                            role="slider"
                            tabindex="0"
                            :aria-label="uiText('$ui.colorPicker.hue')"
                            :aria-valuenow="Math.round(hue)"
                            aria-valuemin="0"
                            aria-valuemax="360"
                            @pointerdown="startDrag('hue', $event)"
                            @pointermove="onDragMove"
                            @pointerup="endDrag"
                            @pointercancel="endDrag"
                            @keydown.left.prevent="nudgeHue(-5)"
                            @keydown.right.prevent="nudgeHue(5)"
                        >
                            <span
                                class="app-color-picker__hue-handle"
                                :style="{ left: `${(hue / 360) * 100}%`, backgroundColor: hueHex }"
                            />
                        </div>

                        <div class="app-color-picker__row">
                            <div class="app-color-picker__hex">
                                <span class="app-color-picker__hex-prefix">#</span>
                                <input
                                    :value="hexInput"
                                    class="app-color-picker__hex-input"
                                    spellcheck="false"
                                    maxlength="8"
                                    placeholder="RRGGBB"
                                    :aria-label="uiText('$ui.colorPicker.hex')"
                                    @input="onHexInput(($event.target as HTMLInputElement).value)"
                                    @blur="onHexBlur"
                                />
                            </div>
                            <button type="button" class="app-color-picker__clear" @click="clearColor">
                                {{ clearLabel ?? uiText('$ui.colorPicker.clear') }}
                            </button>
                        </div>

                        <div v-if="colors.length" class="app-color-picker__presets">
                            <button
                                v-for="(preset, index) in colors"
                                :key="preset"
                                type="button"
                                class="app-color-picker__swatch"
                                :class="{ 'app-color-picker__swatch--selected': previewColor?.toUpperCase() === preset.toUpperCase() }"
                                :style="{ backgroundColor: preset, '--delay': `${index * 30}ms` }"
                                :aria-label="preset"
                                @click="selectPreset(preset)"
                            />
                        </div>

                        <footer class="app-color-picker__footer">
                            <button type="button" class="app-color-picker__done" @click="isOpen = false">
                                {{ uiText('$ui.colorPicker.done') }}
                            </button>
                        </footer>
                    </div>
                </AppMenu>
            </template>
        </AppTextField>
    </div>
</template>
