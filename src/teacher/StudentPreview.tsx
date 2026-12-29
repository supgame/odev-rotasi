import { useState } from 'react'
import { testRace } from '../race/model'
import { makePreviewApi } from '../data/preview'
import type { PreviewSnapshot, ShopItem } from '../data/types'
import { StudentPreview } from '../student/StudentApp'
import { createPreviewContext, type PreviewContext } from '../student/previewContext'
import { Icon } from '../ui/Icon'

export type PreviewData = { snapshot: PreviewSnapshot; catalog: ShopItem[]; testAccount?: boolean; assignmentOnly?: boolean }

export function TeacherStudentPreview({ snapshot, catalog, testAccount, assignmentOnly, onExit }: PreviewData & { onExit: () => void }) {
  const [original] = useState(() => ({
    ...createPreviewContext(makePreviewApi(snapshot, catalog)),
    testRace: testAccount ? testRace(snapshot.home.me.display_name) : undefined,
  }))
  const [practice, setPractice] = useState<PreviewContext | null>(null)
  const canPractice = snapshot.practice && (!snapshot.home.assignment || snapshot.home.my_result)
  const name = assignmentOnly ? `${snapshot.home.me.grade}. sınıf · ${snapshot.home.assignment?.title}` : testAccount
    ? `${snapshot.home.me.display_name} · ${snapshot.home.me.grade}. sınıf` : snapshot.home.me.display_name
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
