import { useEffect, useRef } from 'react'
import { api } from '../data/api'
import { PREVIEW_TOKEN } from './previewContext'

// Yalnız uygulama içinde gerçekleşen hareketler. Şifre denemesi ve kayda
// dönüşen işlemleri veritabanı, işlemin kendisiyle aynı anda günlüğe ekler.
type Interaction =
  | [kind: 'home' | 'avatar' | 'pet' | 'shop_open' | 'mirror' | 'reward']
  | [kind: 'profile' | 'conversation', detail: undefined, peerId: string]
  | [kind: 'question' | 'answer' | 'homework_open' | 'result' | 'answers_view' |
    'task_open' | 'task_record' | 'task_play' | 'task_file' | 'task_photo' |
    'shop_tab' | 'shop_filter' | 'try_on' | 'buy_open', detail: string]
  | [kind: 'try_off', detail?: string]

/** Ham yazı, dosya veya giriş verisi gönderme. Bağlantı sorunu çocuğun
 * ödevini engellemesin, sonraki hesapta eski oturum adına işlem yapılmasın. */
export function report(token: string, [kind, detail, peerId]: Interaction) {
  if (token === PREVIEW_TOKEN) return
  void api.activity(token, kind, detail, peerId).catch(() => undefined)
}

/** Ekran/kart gerçekten değiştiğinde bir defa. StrictMode, sorgu yenileme
 * ve aynı ekranın yeniden çizimi fazladan hareket üretmez. */
export function useVisit(token: string, visit: Interaction | null) {
  const last = useRef<string | null>(null)
  useEffect(() => {
    if (token === PREVIEW_TOKEN) return
    const key = visit && JSON.stringify([token, ...visit])
    if (visit && key !== last.current) report(token, visit)
    last.current = key
  })
}
