import { useState } from 'react'
import { makePreviewApi } from '../data/preview'
import type { PreviewSnapshot, ShopItem } from '../data/types'
import { StudentPreview } from '../student/StudentApp'
import { createPreviewContext, type PreviewContext } from '../student/previewContext'
import { Icon } from '../ui/Icon'

export type PreviewData = { snapshot: PreviewSnapshot; catalog: ShopItem[] }

export function TeacherStudentPreview({ snapshot, catalog, onExit }: PreviewData & { onExit: () => void }) {
  const [original] = useState(() => createPreviewContext(makePreviewApi(snapshot, catalog)))
  const [practice, setPractice] = useState<PreviewContext | null>(null)
  const canPractice = snapshot.practice && (!snapshot.home.assignment || snapshot.home.my_result)
  return <div className="teacher-student-preview">
    <header className="teacher-preview-bar" aria-label="Öğrenci denemesi">
      <div className="teacher-preview-note">
        <strong title={snapshot.home.me.display_name}>Deneme · {snapshot.home.me.display_name}</strong>
        <span>Değişiklikler kaydedilmez.</span>
      </div>
      <button type="button" className="teacher-preview-back" onClick={onExit}>
        <Icon name="back" size={18} />Öğrencilere dön
      </button>
    </header>
    {practice && <div className="preview-practice-nav">
      <button type="button" className="link" onClick={() => setPractice(null)}>Öğrenci önizlemesine dön</button>
    </div>}
    <StudentPreview key={practice ? 'practice' : 'original'} context={practice ?? original} onExit={onExit}
      onPractice={!practice && canPractice ? () => setPractice(createPreviewContext(makePreviewApi(snapshot, catalog, true))) : undefined} />
  </div>
}
