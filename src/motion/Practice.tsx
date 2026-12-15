import { useId, useState, type Ref } from 'react'
import { Emphasis } from './Boards'
import type { Frame } from './model'

export function Practice({ exercise, promptRef, onCorrect }: {
  exercise: NonNullable<Frame['practice']>
  promptRef: Ref<HTMLParagraphElement>
  onCorrect: () => void
}) {
  const promptId = useId()
  const [incorrect, setIncorrect] = useState<number>()

  return (
    <section className="motion-practice" aria-labelledby={promptId}>
      <p className="motion-practice-prompt" id={promptId} ref={promptRef} tabIndex={-1}>
        <Emphasis>{exercise.prompt}</Emphasis>
      </p>
      <div className="motion-practice-choices">
        {exercise.choices.map((choice, index) => (
          <button type="button" className="motion-button" key={index}
            data-incorrect={index === incorrect || undefined}
            onClick={() => index === exercise.correct ? onCorrect() : setIncorrect(index)}>
            <Emphasis>{choice}</Emphasis>
          </button>
        ))}
      </div>
      <div className="motion-practice-hint" role="status">
        {incorrect !== undefined && <>Bir daha dene. <Emphasis>{exercise.hint}</Emphasis></>}
      </div>
    </section>
  )
}
