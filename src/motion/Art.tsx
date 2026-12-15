import { ArtA } from './ArtA'
import { ArtB } from './ArtB'
import { ArtC } from './ArtC'
import { PencilBoxes } from './PencilBoxes'

export function Art(props: { name: string; phase: number }) {
  if (props.name === 'pencils') return <PencilBoxes phase={props.phase} />
  const Illustration = ['garden', 'cover', 'pot', 'roof'].includes(props.name) ? ArtA
    : ['button', 'kite', 'bike', 'homes'].includes(props.name) ? ArtC : ArtB
  return <Illustration {...props} />
}
