import { t } from './i18n'
import { art } from './ui'

interface InstallPrompt extends Event {
  prompt(): Promise<void>
}
let prompt: InstallPrompt | undefined
let installed = false
let status: 'loading' | 'ready' | 'update' | 'failed' = 'loading'
const supported =
  import.meta.env.PROD &&
  ['http:', 'https:'].includes(location.protocol) &&
  window.isSecureContext &&
  'serviceWorker' in navigator

export function renderPwa() {
  const box = document.querySelector<HTMLElement>('#app-install')
  if (!box || !supported) return
  const standalone =
    installed ||
    matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone
  const apple =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const message = {
    loading: t('오프라인 플레이 준비 중…'),
    ready: t('오프라인 플레이 가능'),
    update: t('새 버전이 준비됐어요. 게임 창을 모두 닫고 다시 열면 적용돼요.'),
    failed: t('오프라인 저장에 실패했어요. 연결과 저장 공간을 확인하고 다시 열어 주세요.'),
  }
  const hint =
    standalone || prompt
      ? ''
      : apple
        ? t('Safari에서 공유 → 홈 화면에 추가를 선택하세요.')
        : t('지원되는 브라우저의 메뉴에서 앱 설치 또는 홈 화면에 추가를 선택하세요.')
  box.hidden = false
  box.dataset.state = status
  box.innerHTML =
    art('app-192', 42) +
    '<div><b>' +
    message[status] +
    '</b>' +
    (hint ? '<small>' + hint + '</small>' : '') +
    '</div>'
  if (prompt && !standalone) {
    const button = document.createElement('button')
    button.className = 'action primary'
    button.textContent = t('앱 설치')
    button.onclick = async () => {
      const event = prompt
      if (!event) return
      prompt = undefined
      button.disabled = true
      try {
        await event.prompt()
      } catch {
        /* The browser menu remains available. */
      }
      renderPwa()
    }
    box.append(button)
  }
}

export function initPwa() {
  if (!supported) return
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    prompt = event as InstallPrompt
    renderPwa()
  })
  window.addEventListener('appinstalled', () => {
    installed = true
    prompt = undefined
    renderPwa()
  })
  async function register() {
    try {
      const registration = await navigator.serviceWorker.register('./sw.js', {
        scope: './',
        updateViaCache: 'none',
      })
      const refresh = () => {
        status =
          registration.waiting && registration.active
            ? 'update'
            : registration.active?.state === 'activated'
              ? 'ready'
              : registration.installing || registration.active
                ? 'loading'
                : 'failed'
        renderPwa()
      }
      const watch = () => {
        registration.installing?.addEventListener('statechange', refresh)
        refresh()
      }
      registration.addEventListener('updatefound', watch)
      watch()
      void navigator.serviceWorker.ready.then(refresh)
    } catch {
      status = 'failed'
      renderPwa()
    }
  }
  void register()
  window.addEventListener('online', () => {
    if (status === 'failed') void register()
  })
}
