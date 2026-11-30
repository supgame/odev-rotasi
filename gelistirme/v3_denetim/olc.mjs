// Başsız Chrome + DevTools protokolü: avatar denetimi (3D denemesinden uyarlandı). Adım {js, save} sonucu dosyaya yazar.
// node gelistirme/v3_denetim/olc.mjs '<json ayar>' (url, w, h, mobile, steps)
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

export async function withChrome(cfg, work) {
  const dir = mkdtempSync(join(tmpdir(), 'olc-avatar-'))
  const args = ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--hide-scrollbars', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', ...(cfg.flags ?? ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist']), 'about:blank']
  const ch = spawn('google-chrome', args, { stdio: ['ignore', 'ignore', 'pipe'] })
  const exited = new Promise((resolve) => { ch.once('exit', resolve); ch.once('error', resolve) })
  let ws
  try {
    let startupTimer
    const wsUrl = await new Promise((res, rej) => {
      let buf = ''
      startupTimer = setTimeout(() => rej(new Error('Chrome açılamadı: ' + buf)), 15000)
      ch.stderr.on('data', (d) => {
        buf = (buf + d).slice(-16000)
        const address = buf.match(/DevTools listening on (ws:\S+)/)
        if (address) res(address[1])
      })
      ch.once('error', rej)
      ch.once('exit', (code) => rej(new Error(`Chrome kapandı (${code}): ${buf}`)))
    }).finally(() => clearTimeout(startupTimer))
    const port = new URL(wsUrl).port
    const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json()
    const page = targets.find((t) => t.type === 'page')
    ws = new WebSocket(page.webSocketDebuggerUrl)
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true })
      ws.addEventListener('error', reject, { once: true })
    })
    let id = 0; const pending = new Map()
    ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) } })
    ws.addEventListener('close', () => {
      for (const complete of pending.values()) complete({ error: { message: 'Chrome bağlantısı kapandı' } })
      pending.clear()
    })
    const send = (method, params = {}) => new Promise((res, rej) => {
      const i = ++id
      const timer = setTimeout(() => { pending.delete(i); rej(new Error(`Zaman aşımı: ${method}`)) }, 120000)
      pending.set(i, (m) => {
        clearTimeout(timer)
        if (m.error) rej(new Error(method + ': ' + m.error.message))
        else res(m.result)
      })
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ id: i, method, params }))
      else { clearTimeout(timer); pending.delete(i); rej(new Error('Chrome bağlantısı kapandı')) }
    })
    const ev = async (js) => { const r = await send('Runtime.evaluate', { expression: js, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 400)); return r.result.value }
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

    await send('Page.enable'); await send('Runtime.enable')
    await send('Emulation.setDeviceMetricsOverride', { width: cfg.w ?? 375, height: cfg.h ?? 812, deviceScaleFactor: cfg.dpr ?? (cfg.mobile ? 2 : 1), mobile: !!cfg.mobile })
    if (cfg.mobile) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
    if (cfg.cpu) await send('Emulation.setCPUThrottlingRate', { rate: cfg.cpu })
    if (cfg.net) await send('Network.emulateNetworkConditions', { offline: false, latency: cfg.net.latency, downloadThroughput: cfg.net.down, uploadThroughput: cfg.net.up })
    const t0 = Date.now()
    await send('Page.navigate', { url: cfg.url })
    if (work) return await work({ ev, send })
    const out = { cfg: { ...cfg, steps: undefined }, gpu: null, results: [] }
    await sleep(300)
    for (const st of cfg.steps ?? []) {
      if (st.until) {
        const limit = Date.now() + (st.timeout ?? 60000)
        let ready = false
        while (Date.now() < limit && !(ready = await ev(st.until).catch(() => false))) await sleep(200)
        if (!ready) throw new Error(`Zaman aşımı: ${st.until}`)
        out.results.push({ until: st.until, ms: Date.now() - t0 })
      }
      if (st.js) { const value = await ev(st.js); if (st.save) { writeFileSync(st.save, JSON.stringify(value, null, 1)); out.results.push({ save: st.save }) } else out.results.push({ js: st.js.slice(0, 60), value }) }
      if (st.full) { const m = await ev('JSON.stringify([document.documentElement.scrollWidth, document.documentElement.scrollHeight])'); const [w, h] = JSON.parse(m); await send('Emulation.setDeviceMetricsOverride', { width: w, height: Math.min(h, 16000), deviceScaleFactor: cfg.fulldpr ?? 1, mobile: false }); await sleep(st.full) }
      if (st.wait) await sleep(st.wait)
      if (st.shot) { const r = await send('Page.captureScreenshot', { format: st.jpeg ? 'jpeg' : 'png', ...(st.jpeg ? { quality: st.jpeg } : {}), captureBeyondViewport: true }); writeFileSync(st.shot, Buffer.from(r.data, 'base64')); out.results.push({ shot: st.shot }) }
    }
    out.gpu = await ev(`(() => { const g = document.createElement('canvas').getContext('webgl2'); const e = g && g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'yok' })()`)
    console.log(JSON.stringify(out, null, 1))
  } finally {
    ws?.close()
    ch.kill()
    await exited
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await withChrome(JSON.parse(process.argv[2]))
}
