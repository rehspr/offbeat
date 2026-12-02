import { useState } from 'react'
import { stageArtwork } from '../services/indexedTracks'

export function StageArtwork({ image, label }: { image?: string; label?: string }) {
  const [failed, setFailed] = useState('')
  const art = image && image !== failed ? image : stageArtwork

  return <div className="stage-artwork" aria-hidden="true">
    <img className="art-landscape" src={stageArtwork} alt="" />
    {art !== stageArtwork && <img src={art} className="art-cover" alt="" onError={() => setFailed(art)} />}
    {label && <span className="stage-type">{label}</span>}
  </div>
}
