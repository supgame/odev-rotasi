import { useId, useState, type FormEvent, type ReactNode } from 'react'
import type { StageProps } from './model'
import './Interaction.css'

const numberKeys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0']

type PickProps = Pick<StageProps, 'options' | 'answer' | 'onPick'>

function Choice({ picked, children, select, className = '', label }: {
  picked: boolean
  children: ReactNode
  select: () => void
  className?: string
  label?: string
}) {
  return <button type="button" className={`motion-pick-button ${className}`} aria-pressed={picked}
    aria-label={label} onClick={select}>{children}</button>
}

function Choices({ options, answer, onPick, instruction = 'Bir cevap seç.' }: PickProps & { instruction?: string }) {
  return <>
    <p className="motion-pick-instruction">{instruction}</p>
    <div className={`motion-pick-choices ${options.every(option => /^\d{2}\.\d{2}$/.test(option)) ? 'motion-pick-times' : ''}`}>
      {options.map((option, index) => <Choice key={index} picked={answer === index} select={() => onPick(index)}>
        {option}
      </Choice>)}
    </div>
  </>
}

function PlaceFactor({ answer, onPick, options }: PickProps) {
  return <>
    <p className="motion-pick-instruction">Alttaki 3’ü yazacağın yere dokun.</p>
    <div className="motion-pick-place" role="group" aria-label="32 çarpı 3 işleminin alt satırı">
      <div className="motion-pick-place-top" aria-hidden="true">
        <span>3</span><span>2</span>
      </div>
      <span className="motion-pick-place-symbol" aria-hidden="true">×</span>
      <div className="motion-pick-place-bottom">
        {[0, 1].map(index => <Choice key={index} className="motion-pick-slot" label={options[index]}
          picked={answer === index} select={() => onPick(index)}>
          <span aria-hidden="true">{answer === index ? '3' : '□'}</span>
        </Choice>)}
      </div>
    </div>
    <Choice className="motion-pick-between" picked={answer === 2} select={() => onPick(2)}>
      {options[2]}
    </Choice>
  </>
}

function Digits({ answer, onPick, options, minutes = false }: PickProps & { minutes?: boolean }) {
  const values = minutes ? options.map(option => option.slice(3)) : options
  const width = values[0].length
  const saved = answer === undefined ? '' : values[answer]
  const [digits, setDigits] = useState('')
  const [checked, setChecked] = useState(false)
  const id = useId()
  const text = saved || digits

  function write(next: string) {
    if (answer !== undefined) onPick(undefined)
    setDigits(next.replace(/\D/g, '').slice(0, width))
    setChecked(false)
  }

  function check(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const index = values.indexOf(text)
    if (index >= 0) onPick(index)
    else setChecked(true)
  }

  const instruction = minutes
    ? 'Dijital saatin dakika bölümünü doldur.'
    : 'Çarpımı hesapla ve sonuç kutusuna yaz.'

  return <form className="motion-pick-digits" onSubmit={check}>
    <label id={`${id}-label`} className="motion-pick-instruction" htmlFor={id}>{instruction}</label>
    <div className="motion-pick-number">
      {minutes && <span aria-hidden="true">07.</span>}
      <input id={id} type="text" inputMode="none" autoComplete="off" value={text}
        aria-label={minutes ? 'Dakika' : 'Çarpım sonucu'} aria-describedby={`${id}-label`}
        maxLength={width} size={width} placeholder={'–'.repeat(width)} onChange={event => write(event.target.value)} />
    </div>
    <div className="motion-pick-keypad" role="group" aria-label="Rakam tuşları">
      {numberKeys.map(key => <button type="button" key={key} className="motion-pick-button"
        onClick={() => write(saved ? key : digits + key)}>{key}</button>)}
      <button type="button" className="motion-pick-button" aria-label="Son rakamı sil"
        disabled={!text} onClick={() => write(text.slice(0, -1))}>⌫</button>
    </div>
    {answer === undefined && <button type="submit" className="motion-pick-button motion-pick-confirm"
      disabled={text.length !== width}>Cevabımı kaydet</button>}
    {checked && <p role="status" className="motion-pick-status">
      Bu sayı seçeneklerde yok. Yeniden hesaplayabilir ya da aşağıdan bir cevap seçebilirsin.
    </p>}
    {checked && <div className="motion-pick-choices motion-pick-times">
      {options.map((option, index) => <Choice key={index} picked={false} select={() => {
        setChecked(false)
        onPick(index)
      }}>{option}</Choice>)}
    </div>}
  </form>
}

const carryPairs = [['8', '1'], ['1', '8'], ['8', '0']]

function Carry({ answer, onPick, options }: PickProps) {
  const [editing, setEditing] = useState<[string, string]>(['', ''])
  const [checked, setChecked] = useState(false)
  const pair = answer === undefined ? editing : carryPairs[answer]

  function write(slot: number, value: string) {
    const next: [string, string] = [pair[0], pair[1]]
    next[slot] = value
    if (answer !== undefined) onPick(undefined)
    setEditing(next)
    setChecked(false)
  }

  function check() {
    const index = carryPairs.findIndex(([ones, tens]) => ones === pair[0] && tens === pair[1])
    if (index >= 0) onPick(index)
    else setChecked(true)
  }

  return <>
    <p className="motion-pick-instruction">6 ile 3’ü çarp. İki kutuyu da doldur.</p>
    <div className="motion-pick-carry">
      {[
        { title: 'Birler basamağına yazarım', values: ['1', '8'] },
        { title: 'Elde tutarım', values: ['0', '1', '8'] },
      ].map(({ title, values }, slot) => (
        <div key={title} role="group" aria-label={title} className="motion-pick-carry-slot">
          <span>{title}</span>
          <output>{pair[slot] || '–'}</output>
          <div className="motion-pick-pieces">
            {values.map(value => <Choice key={value} picked={pair[slot] === value}
              select={() => write(slot, value)}>{value}</Choice>)}
          </div>
        </div>
      ))}
    </div>
    {answer === undefined && <button type="button" className="motion-pick-button motion-pick-confirm"
      disabled={!pair.every(Boolean)} onClick={check}>Cevabımı kaydet</button>}
    {checked && <>
      <p role="status" className="motion-pick-status">Bu ikili seçeneklerde yok. Kutuları değiştirebilir ya da aşağıdan bir cevap seçebilirsin.</p>
      <Choices answer={answer} options={options} instruction="Yazılanı ve eldeyi birlikte seç."
        onPick={index => { setChecked(false); onPick(index) }} />
    </>}
  </>
}

function SentenceWords({ answer, onPick, options, pair = false }: PickProps & { pair?: boolean }) {
  const words = pair ? ['türkiye’nin', 'başkenti', 'ankara’da'] : ['bahçede', 'iki', 'serçe']
  const [partial, setPartial] = useState<string[]>([])
  const selected = answer === undefined ? partial : options[answer].split(' ve ')

  function choose(word: string) {
    if (!pair) {
      onPick(options.indexOf(word))
      return
    }
    const next = selected.includes(word) ? selected.filter(item => item !== word)
      : selected.length === 2 ? [word] : [...selected, word]
    const combined = words.filter(item => next.includes(item)).join(' ve ')
    const index = options.indexOf(combined)
    setPartial(index >= 0 ? [] : next)
    onPick(index >= 0 ? index : undefined)
  }

  return <>
    <p className="motion-pick-instruction">{pair ? 'Düzelteceğin iki sözcüğe dokun.' : 'İlk harfi büyümesi gereken sözcüğe dokun.'}</p>
    <div className="motion-pick-sentence" role="group" aria-label="Cümledeki sözcükler">
      <span>{pair ? 'Teyzem' : 'Yağmur dindi.'}</span>
      {words.map(word => <Choice key={word} picked={selected.includes(word)} select={() => choose(word)}>{word}</Choice>)}
      <span>{pair ? 'yaşıyor.' : 'belirdi.'}</span>
    </div>
  </>
}

function ClockFace({ hour, minute }: { hour: number; minute: number }) {
  function point(angle: number, radius: number) {
    return { x: 50 + Math.sin(angle * Math.PI / 180) * radius, y: 50 - Math.cos(angle * Math.PI / 180) * radius }
  }

  const hourHand = point(hour * 30 + minute * 0.5, 21)
  const minuteHand = point(minute * 6, 30)
  return <svg viewBox="0 0 100 100" aria-hidden="true" className="motion-pick-clock-face">
    <circle cx="50" cy="50" r="47" fill="white" stroke="#385067" strokeWidth="2" />
    {Array.from({ length: 12 }, (_, index) => {
      const from = point(index * 30, 41)
      const to = point(index * 30, 44)
      const label = point(index * 30, 34)
      return <g key={index}>
        <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke="#63738a" />
        <text x={label.x} y={label.y} textAnchor="middle" dominantBaseline="central" fill="#23374a" fontSize="9" fontWeight="700">{index || 12}</text>
      </g>
    })}
    <line x1="50" y1="50" x2={minuteHand.x} y2={minuteHand.y} stroke="#1a6970" strokeWidth="3" strokeLinecap="round" />
    <line x1="50" y1="50" x2={hourHand.x} y2={hourHand.y} stroke="#263751" strokeWidth="4.5" strokeLinecap="round" />
    <circle cx="50" cy="50" r="3" fill="#263751" />
  </svg>
}

const clocks = [[6, 15], [5, 45], [6, 30]]

function Match({ answer, onPick, options, time = false }: PickProps & { time?: boolean }) {
  const [source, setSource] = useState(false)
  const [target, setTarget] = useState<number>()
  const sourceActive = source || answer !== undefined
  const targetActive = answer ?? target
  const line = answer === undefined ? null : time
    ? { x1: 50, y1: 0, x2: (answer * 2 + 1) * 100 / 6, y2: 100 }
    : { x1: 0, y1: 50, x2: 100, y2: (answer * 2 + 1) * 100 / 6 }

  function chooseSource() {
    if (answer !== undefined) {
      setSource(false)
      setTarget(undefined)
      onPick(undefined)
    } else if (target !== undefined) {
      onPick(target)
      setSource(false)
      setTarget(undefined)
    } else setSource(!source)
  }

  function chooseTarget(index: number) {
    if (sourceActive) {
      onPick(index)
      setSource(false)
      setTarget(undefined)
    } else setTarget(index === target ? undefined : index)
  }

  return <>
    <p className="motion-pick-instruction">{time ? 'Dijital saati bir kadranla eşleştir.' : 'Atasözünü bir olayla eşleştir.'}</p>
    <div className={`motion-pick-match ${time ? 'motion-pick-match-clock' : 'motion-pick-match-story'}`}>
      <Choice picked={sourceActive} className="motion-pick-match-source" select={chooseSource}>
        {time ? '06.15' : 'Damlaya damlaya göl olur.'}
      </Choice>
      <svg className="motion-pick-match-line" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {line && <line {...line} stroke="currentColor" strokeWidth="3" vectorEffect="non-scaling-stroke" />}
      </svg>
      <div className="motion-pick-match-targets" role="group" aria-label={time ? 'Kadranlar' : 'Olaylar'}>
        {options.map((option, index) => <Choice key={index} picked={targetActive === index} select={() => chooseTarget(index)}
          label={time ? option : undefined}>
          {time ? <ClockFace hour={clocks[index][0]} minute={clocks[index][1]} /> : option}
        </Choice>)}
      </div>
    </div>
    <p className="motion-pick-status" aria-live="polite">
      {answer !== undefined ? 'Eşleştirme kaydedildi.'
        : source ? (time ? 'Şimdi bir kadrana dokun.' : 'Şimdi bir olaya dokun.')
          : target !== undefined ? (time ? 'Şimdi dijital saate dokun.' : 'Şimdi atasözüne dokun.') : 'İki kartı sırayla seç.'}
    </p>
  </>
}

export function Interaction(props: StageProps) {
  const { grade, index, answer, onPick } = props
  let task: ReactNode
  if (grade === 4 && index === 0) task = <PlaceFactor {...props} />
  else if (grade === 4 && (index === 1 || index === 4)) task = <Digits {...props} />
  else if (grade === 4 && index === 2) task = <Carry {...props} />
  else if (grade === 4 && index === 7) task = <Match {...props} />
  else if (grade === 3 && index === 2) task = <Digits {...props} minutes />
  else if (grade === 3 && index === 4) task = <Match {...props} time />
  else if (grade === 3 && (index === 5 || index === 7)) task = <SentenceWords {...props} pair={index === 7} />
  else task = <Choices {...props} />

  const [reset, setReset] = useState(0)
  return <section className="motion-pick" aria-label="Cevap ver">
    <div key={`${grade}-${index}-${reset}`}>{task}</div>
    {answer !== undefined && <button type="button" className="motion-pick-clear" onClick={() => {
      onPick(undefined)
      setReset(current => current + 1)
    }}>Cevabımı sil</button>}
  </section>
}
