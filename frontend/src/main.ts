import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import 'katex/dist/katex.min.css'
import './assets/main.css'
import './assets/fonts.css'
import { initializeBankStorage } from './utils/bankStorage'

function showStorageError() {
  let banner = document.getElementById('bank-storage-error')
  if (!banner) {
    banner = document.createElement('div')
    banner.id = 'bank-storage-error'
    banner.setAttribute('role', 'alert')
    banner.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:2147483647;background:#a40000;color:white;padding:12px;text-align:center'
    document.body.appendChild(banner)
  }
  banner.textContent = '题库保存失败！请勿关闭应用，先导出题库并检查磁盘空间。'
}

window.addEventListener('bank-storage-error', showStorageError)
window.addEventListener('bank-storage-saved', () => document.getElementById('bank-storage-error')?.remove())
window.addEventListener('bank-storage-warning', () => {
  const banner = document.createElement('div')
  banner.setAttribute('role', 'alert')
  banner.style.cssText = 'background:#805500;color:white;padding:8px;text-align:center'
  banner.textContent = '当前应用外壳版本不支持题库文件存储，暂使用浏览器存储。请更新完整应用并备份题库。'
  document.body.prepend(banner)
})

async function start() {
  try {
    await initializeBankStorage()
    const app = createApp(App)
    app.use(createPinia())
    app.use(router)
    app.mount('#app')
  } catch (error) {
    console.error('Bank storage initialization failed', error)
    const root = document.getElementById('app')
    if (root) root.textContent = '题库存储无法读取。为保护数据，已停止启动；请先备份数据，不要清除应用数据。'
  }
}
void start()
