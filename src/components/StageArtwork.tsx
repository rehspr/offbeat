import { useState } from 'react'

export function StageArtwork({ image }: { image?: string }) {
  const [failed, setFailed] = useState('')
  const art = image && image !== failed ? image : undefined

  return <div className="stage-artwork" aria-hidden="true">
    {art && <>
      <img className="art-backdrop" src={art} alt="" />
      <img className="art-cover" src={art} alt="" onError={() => setFailed(art)} />
    </>}
  </div>
}
