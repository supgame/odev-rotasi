import { useCallback, useState } from 'react'
import { makePreviewApi } from '../data/preview'
import type { PreviewSnapshot, ShopItem } from '../data/types'
import { api } from '../data/api'
import { testRace } from '../race/model'
import { PlayerLogin, StudentPreview } from '../student/StudentApp'
import { createPreviewContext, type PreviewContext } from '../student/previewContext'
import { Icon } from '../ui/Icon'

export type PreviewData = { snapshot: PreviewSnapshot; catalog: ShopItem[]; assignmentOnly?: boolean }

export function TeacherStudentPreview({ snapshot, catalog, assignmentOnly, onExit }: PreviewData & { onExit: () => void }) {
  const [original] = useState(() => createPreviewContext(makePreviewApi(snapshot, catalog)))
  const [practice, setPractice] = useState<PreviewContext | null>(null)
  const canPractice = snapshot.practice && (!snapshot.home.assignment || snapshot.home.my_result)
  const name = assignmentOnly ? `${snapshot.home.me.grade}. sınıf · ${snapshot.home.assignment?.title}` : snapshot.home.me.display_name
  return <div className="teacher-student-preview">
    <header className="teacher-preview-bar" aria-label="Öğrenci denemesi">
      <div className="teacher-preview-note">
        <strong title={name}>Deneme · {name}</strong>
        <span>Değişiklikler kaydedilmez.</span>
      </div>
      <button type="button" className="teacher-preview-back" autoFocus={assignmentOnly} onClick={onExit}>
        <Icon name="back" size={18} />{assignmentOnly ? 'Ödevlere dön' : 'Öğrencilere dön'}
      </button>
    </header>
    {practice && <div className="preview-practice-nav">
      <button type="button" className="link" onClick={() => setPractice(null)}>Öğrenci önizlemesine dön</button>
    </div>}
    <StudentPreview key={practice ? 'practice' : 'original'} context={practice ?? original} assignmentOnly={assignmentOnly} onExit={onExit}
      onPractice={!practice && canPractice ? () => setPractice(createPreviewContext(makePreviewApi(snapshot, catalog, true))) : undefined} />
  </div>
}

// Öğretmenin oturumu açık kaldığı sürece öğrenci arayüzünü bellekteki kopyayla çalıştır.
// Yarışma yalnız sınıf sıralamasını okur. Gerçek öğrenci anahtarı üretilemez.
export function TeacherPlayer() {
  const [player, setPlayer] = useState<PreviewContext | null>(null)
  const leave = useCallback(() => setPlayer(null), [])
  if (player) return <StudentPreview context={player} onExit={leave} />
  return <PlayerLogin enter={async (student, pin) => {
    const [{ snapshot, prizes }, catalog] = await Promise.all([api.tTestLogin(student.id, pin), api.shop()])
    const { me } = snapshot.home
    if (me.id !== student.id || me.grade !== student.grade) throw new Error('YETKISIZ')
    setPlayer({
      ...createPreviewContext(makePreviewApi(snapshot, catalog)),
      testLogin: true, testPrizes: prizes, testRace: testRace(me.display_name, api.tRaceRanks),
    })
  }} />
}
