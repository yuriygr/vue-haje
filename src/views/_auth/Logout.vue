<template>
  <placeholder-loading />
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { PlaceholderLoading } from '@vue-norma/ui'

import { useAuthStore } from '@/app/store/modules/auth'
import { useApi } from '@/app/composables/useApi'
import { usePush } from '@/app/composables/usePush'

defineOptions({
  name: 'auth-logout'
})

// Composables
const router = useRouter()
const route = useRoute()
const api = useApi()
const authStore = useAuthStore()
const push = usePush()

// State
const loading = ref(false)
const error = ref(null)

// Methods
async function logout() {
  loading.value = true
  error.value = null

  // Пока сессия жива, отписываем устройство: иначе пуши прежнего
  // пользователя продолжат на него приходить
  await push.disable().catch(() => {})

  api.post('auth/logout', { logout_hash: authStore.data.logout_hash })
  .then(async () => {
    await authStore.fetch()
    router.push(route.query.redirect || { name: 'home' })
  })
  .catch(err => {
    error.value = err
  })
  .finally(() => loading.value = false)
}
// Lifecycle hooks
onMounted(() => logout())
</script>