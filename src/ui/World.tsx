import { uiImg } from './Icon'

// Baskı atlası zemini: sıcak kâğıt dokusu + kenarlarda silik basılmış atlas süsleri (dağ, ağaç, okul, köprü). İçerik bunun üstünde kayar.
if (typeof document !== 'undefined') {
  const r = document.documentElement.style
  r.setProperty('--tex-paper', `url(${new URL(uiImg('paper'), document.baseURI).href})`)
}

export function World({ calm }: { calm?: boolean }) {
  return (
    <div className={'world' + (calm ? ' calm' : '')} aria-hidden>
      <img className="doodle d-mountain" src={uiImg('mountain')} alt="" />
      <img className="doodle d-tree" src={uiImg('tree')} alt="" />
      <img className="doodle d-school" src={uiImg('school')} alt="" />
      <img className="doodle d-bridge" src={uiImg('bridge')} alt="" />
      <img className="doodle d-compass" src={uiImg('compass')} alt="" />
    </div>
  )
}
