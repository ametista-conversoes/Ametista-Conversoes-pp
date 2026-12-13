// Atualização do app instalado (PWA). O service worker só procurava versão
// nova quando a página era aberta do zero — no celular, a aba/app fica aberto
// por dias e continuava na versão antiga. Agora: procura versão nova ao abrir,
// a cada 30 min e sempre que o app volta para a tela; quando acha, ativa e
// recarrega sozinho (registerType 'autoUpdate').
import { registerSW } from 'virtual:pwa-register'

const CHECK_EVERY_MS = 30 * 60 * 1000

export function setupPwaUpdates() {
  if (!('serviceWorker' in navigator)) return
  registerSW({
    immediate: true,
    onRegisteredSW(_url, registration) {
      if (!registration) return
      const check = () => {
        if (navigator.onLine) registration.update().catch(() => undefined)
      }
      setInterval(check, CHECK_EVERY_MS)
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check()
      })
    },
  })
}
