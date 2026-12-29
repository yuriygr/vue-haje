/**
 * Пуш-уведомления: подписка этого устройства и отписка.
 *
 * Работает только там, где зарегистрирован service worker, то есть
 * в production-сборке (см. registerServiceWorker.js).
 */
import { useApi } from '@/app/composables/useApi'

export type PushState = 'unsupported' | 'denied' | 'off' | 'on'

function isSupported() {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

// Ключ сервера приходит в base64url, а браузеру нужен набор байт
function decodeKey(key: string) {
  const base64 = (key + '='.repeat((4 - key.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64)

  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

async function getRegistration() {
  if (!isSupported()) return null

  return (await navigator.serviceWorker.getRegistration()) ?? null
}

export function usePush() {
  const api = useApi()

  // Сообщает серверу о подписке. Повторный вызов безопасен
  function save(subscription: PushSubscription) {
    const { endpoint, keys } = subscription.toJSON()

    return api.post('push/subscribe', { endpoint, p256dh: keys?.p256dh, auth: keys?.auth })
  }

  // Состояние пушей на этом устройстве
  async function state(): Promise<PushState> {
    const registration = await getRegistration()

    if (!registration) return 'unsupported'
    if (Notification.permission === 'denied') return 'denied'

    return (await registration.pushManager.getSubscription()) ? 'on' : 'off'
  }

  // Включает пуши. Вызывать только по клику пользователя:
  // браузер не покажет запрос разрешения без действия человека
  async function enable(): Promise<PushState> {
    const registration = await getRegistration()
    if (!registration) return 'unsupported'

    if ((await Notification.requestPermission()) !== 'granted') {
      return Notification.permission === 'denied' ? 'denied' : 'off'
    }

    const result: any = await api.get('push/key')

    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: decodeKey(result.payload.key)
    })

    await save(subscription)

    return 'on'
  }

  // Выключает пуши на этом устройстве
  async function disable(): Promise<PushState> {
    const registration = await getRegistration()
    const subscription = await registration?.pushManager.getSubscription()
    if (!subscription) return 'off'

    // Сначала сервер, пока сессия ещё жива, потом браузер
    await api.post('push/unsubscribe', { endpoint: subscription.endpoint }).catch(() => {})
    await subscription.unsubscribe()

    return 'off'
  }

  // Напоминает серверу о подписке: браузер мог её заменить, а на устройстве
  // мог смениться аккаунт. Вызывается при запуске приложения
  async function sync() {
    const registration = await getRegistration()
    const subscription = await registration?.pushManager.getSubscription()

    if (subscription) await save(subscription).catch(() => {})
  }

  return { state, enable, disable, sync }
}
