import { useEffect, useRef, useState, type ReactNode } from 'react'

/** A4 at 96 dpi: 210 mm. */
const SHEET_PX = (210 / 25.4) * 96

/** Scales the document to the width there is, never past its real size: no sideways scroll on a phone. */
export function PreviewPane({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(0)
  useEffect(() => {
    const box = ref.current
    if (!box) return
    const fit = () => setZoom(Math.min(1, box.clientWidth / SHEET_PX))
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(box)
    return () => observer.disconnect()
  }, [])
  return (
    <div ref={ref} className="w-full">
      {zoom > 0 && (
        <div style={{ zoom, width: SHEET_PX }} className="doc-preview mx-auto">
          {children}
        </div>
      )}
    </div>
  )
}
