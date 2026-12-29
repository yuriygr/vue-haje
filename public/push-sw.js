/* Пуш-уведомления. Подключается к service-worker.js через importScripts (см. vue.config.js) */

const PUSH_TEXTS = {
  ru: {
    title: 'Футубра',
    reply: (m) => `@${m.sender} ответил на ваш комментарий`,
    comment: (m) => `@${m.sender} прокомментировал вашу запись`,
    mention: (m) => `@${m.sender} упомянул вас`,
    subscription: (m) => `@${m.sender} подписался на вас`
  },
  en: {
    title: 'Futubra',
    reply: (m) => `@${m.sender} replied to your comment`,
    comment: (m) => `@${m.sender} commented on your post`,
    mention: (m) => `@${m.sender} mentioned you`,
    subscription: (m) => `@${m.sender} followed you`
  }
}

// Те же адреса, что в роутере: /e/:uuid и /u/:username
function pushUrl(m) {
  if (m.type === 'subscription' || !m.entry_uuid) return `/u/${m.sender}`
  if (m.comment_id) return `/e/${m.entry_uuid}?comment=${m.comment_id}`
  return `/e/${m.entry_uuid}`
}

self.addEventListener('push', (event) => {
  if (!event.data) return

  let m
  try {
    m = event.data.json()
  } catch (e) {
    return
  }

  const lang = (self.navigator.language || 'ru').slice(0, 2)
  const texts = PUSH_TEXTS[lang] || PUSH_TEXTS.ru
  const text = texts[m.type]

  // Неизвестный тип: сервер уже умеет больше, чем этот файл в кеше браузера
  if (!text) return

  event.waitUntil((async () => {
    // Сайт открыт и на виду: значок уведомлений там уже загорелся через SSE
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    if (windows.some((w) => w.visibilityState === 'visible')) return

    await self.registration.showNotification(texts.title, {
      body: text(m),
      tag: m.tag, // повтор того же уведомления заменит старое, а не покажется вторым
      icon: '/icons/web-app-manifest-192x192.png',
      badge: '/icons/monochrome-icon.png',
      data: { url: pushUrl(m) }
    })
  })())
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()

  const url = new URL(event.notification.data.url, self.location.origin).href

  event.waitUntil((async () => {
    // Сайт уже открыт: переходим в этой вкладке, иначе открываем новую
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })

    for (const w of windows) {
      if ('focus' in w) {
        await w.focus()
        if ('navigate' in w) await w.navigate(url)
        return
      }
    }

    await self.clients.openWindow(url)
  })())
})
