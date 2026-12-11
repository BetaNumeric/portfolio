<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import { useRoute, withBase } from 'vitepress'
import {
  allExternalContentAllowed,
  allowAllExternalContent,
  cleanExternalUrl,
  externalContentConsentVersion,
  getExternalProvider,
  setExternalContentActive,
} from '../utils/externalContent'

const props = withDefaults(defineProps<{
  src: string
  title?: string
  externalLink?: string
}>(), { title: 'External content', externalLink: '' })

const route = useRoute()
const id = useId()
const isActive = ref(false)
const viewer = ref<HTMLElement | null>(null)
const provider = computed(() => getExternalProvider(props.src))
const externalUrl = computed(() => cleanExternalUrl(props.externalLink || props.src))

const activate = async (moveFocus = false) => {
  isActive.value = true
  setExternalContentActive(id, true)
  if (moveFocus) {
    await nextTick()
    viewer.value?.focus({ preventScroll: true })
  }
}

const activateAll = async () => {
  allowAllExternalContent()
  await nextTick()
  viewer.value?.focus({ preventScroll: true })
}

const deactivate = () => {
  isActive.value = false
  setExternalContentActive(id, false)
}

watch(
  [() => props.src, () => route.path, allExternalContentAllowed, externalContentConsentVersion],
  () => allExternalContentAllowed.value ? activate() : deactivate(),
  { immediate: true },
)
onBeforeUnmount(() => setExternalContentActive(id, false))
</script>

<template>
  <div class="external-content" :class="{ 'external-content--active': isActive }" :data-provider="provider.name">
    <div v-if="!isActive" class="external-content__notice">
      <p class="external-content__title">{{ title }}</p>
      <div class="external-content__actions">
        <button type="button" class="external-content__load" :aria-label="`Load this content from ${provider.name}`" @click="activate(true)">
          Load this content
        </button>
        <button type="button" class="external-content__load" @click="activateAll">
          Always allow external content
        </button>
      </div>
      <div class="external-content__links">
        <a :href="withBase('/datenschutz#externe-inhalte')">Privacy details</a>
        <a :href="externalUrl" target="_blank" rel="noopener noreferrer">Open externally ↗</a>
      </div>
    </div>
    <div v-else ref="viewer" class="external-content__viewer" role="group" :aria-label="title" tabindex="-1"><slot /></div>
  </div>
</template>

<style scoped>
.external-content {
  width: 100%;
  height: 100%;
  min-height: 300px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--site-border);
  border-radius: 8px;
  background: var(--card-bg);
  color: var(--site-text);
}

.external-content__notice {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: clamp(20px, 4vw, 40px);
  text-align: center;
}

.external-content__notice p {
  margin: 0;
  max-width: 600px;
}

.external-content__title { font-size: 1.15rem; font-weight: 500; }
.external-content__actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; max-width: 100%; }
.external-content__links { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px 20px; font-size: 13px; }
.external-content__links a { text-decoration: underline; text-underline-offset: 3px; }

.external-content__load {
  padding: 12px 18px;
  border: 1px solid var(--site-border-hover);
  border-radius: 6px;
  background: var(--site-text);
  color: var(--site-bg);
  font: inherit;
  font-size: 14px;
  cursor: pointer;
}

.external-content__viewer { flex: 1; min-height: 0; position: relative; }

@media (max-width: 480px) {
  .external-content { min-height: 360px; }
  .external-content__notice { gap: 10px; padding: 16px; }
  .external-content__actions { width: 100%; flex-wrap: nowrap; }
  .external-content__load { flex: 1; min-width: 0; padding: 10px; font-size: 13px; }
}
</style>
