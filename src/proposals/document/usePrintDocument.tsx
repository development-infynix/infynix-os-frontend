import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { ProposalDocument } from '@/lib/proposals'
import { DocumentView } from './DocumentView'

/**
 * Prints one document, and nothing else of the app. `print()` draws it straight
 * under <body>, waits for its images, then opens the browser's print dialog
 * (Save as PDF is there too). Render `printRoot` anywhere on the page.
 */
export function usePrintDocument(doc: ProposalDocument | null): { print: () => void; printRoot: ReactNode } {
  const [printing, setPrinting] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const root = ref.current
    if (!printing || !root || !doc) return
    let cancelled = false
    const title = document.title
    const done = () => setPrinting(false)
    window.addEventListener('afterprint', done)
    const images = [...root.querySelectorAll('img')].map((image) => image.decode().catch(() => undefined))
    void Promise.all([document.fonts.ready, ...images]).then(() => {
      if (cancelled) return
      // The browser offers this as the PDF's file name.
      document.title = `${doc.code} ${doc.title}`.replace(/[\\/:*?"<>|]/g, ' ')
      window.print()
      document.title = title
    })
    return () => {
      cancelled = true
      document.title = title
      window.removeEventListener('afterprint', done)
    }
    // Only when printing starts: the document can't change while the dialog is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [printing])

  return {
    print: () => setPrinting(true),
    printRoot:
      printing && doc
        ? createPortal(
            <div ref={ref} className="print-root" aria-hidden>
              <style>{'@page { size: A4; margin: 0 }'}</style>
              <DocumentView doc={doc} />
            </div>,
            document.body,
          )
        : null,
  }
}
