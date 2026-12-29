import { useEffect, useState } from 'react'

/** A code to scan with a phone camera. The library is only loaded where one is shown. */
export function QrCode({ text, label }: { text: string; label: string }) {
  const [drawn, setDrawn] = useState<{ size: number; path: string } | null>(null)
  useEffect(() => {
    let live = true
    void import('qrcode-generator').then(({ default: qrcode }) => {
      const qr = qrcode(0, 'M')
      qr.addData(text)
      qr.make()
      const size = qr.getModuleCount()
      let path = ''
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) if (qr.isDark(y, x)) path += `M${x} ${y}h1v1h-1z`
      }
      if (live) setDrawn({ size, path })
      // Without it there is still the code and the link.
    }).catch(() => {})
    return () => { live = false }
  }, [text])
  return (
    <svg className="qr" viewBox={drawn ? `0 0 ${drawn.size} ${drawn.size}` : '0 0 1 1'} role="img" aria-label={label} shapeRendering="crispEdges">
      {drawn && <path d={drawn.path} />}
    </svg>
  )
}
