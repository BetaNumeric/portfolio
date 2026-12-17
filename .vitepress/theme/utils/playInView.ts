import type { ObjectDirective } from 'vue'

const observers = new WeakMap<HTMLVideoElement, IntersectionObserver>()

export const playInView: ObjectDirective<HTMLVideoElement> = {
  mounted(video) {
    if (typeof IntersectionObserver === 'undefined') return
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const threshold = 0.25
    let inView = false
    let resume = true

    const observer = new IntersectionObserver(([entry]) => {
      const visible = entry.intersectionRatio >= threshold
      if (visible === inView) return
      inView = visible
      if (visible) {
        if (resume && !reducedMotion.matches) void video.play().catch(() => undefined)
      } else {
        if (!reducedMotion.matches) resume = !video.paused
        video.pause()
      }
    }, { threshold })

    observers.set(video, observer)
    observer.observe(video)
  },
  beforeUnmount(video) {
    observers.get(video)?.disconnect()
    observers.delete(video)
    video.pause()
  },
}
