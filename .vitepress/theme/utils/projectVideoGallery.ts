import type { InjectionKey, Ref } from 'vue'

export type ProjectVideo = { title: string; src: string }

export const projectVideoGalleryKey: InjectionKey<{
  isOpen: Readonly<Ref<boolean>>
  open: (videos: readonly ProjectVideo[], index: number, event: Event) => void
}> = Symbol('projectVideoGallery')
