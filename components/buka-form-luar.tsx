"use client"

import { ExternalLink } from "lucide-react"
import { useEffect, useRef, useState } from "react"

/**
 * Membuka Google Form sebagai dokumen utama di WebView ExamBro.
 * Google Form menampilkan gambar dengan benar saat dibuka sebagai halaman
 * penuh, bukan ketika ditanam di iframe ASAS.
 */
export function BukaFormLuar({ url, judul }: { url: string; judul: string }) {
  const sudahDicoba = useRef(false)
  const [perluKlik, setPerluKlik] = useState(false)

  useEffect(() => {
    if (sudahDicoba.current) return
    sudahDicoba.current = true

    // Navigasi tingkat atas di WebView ExamBro, bukan iframe dan bukan Chrome intent.
    window.location.href = url
    setTimeout(() => setPerluKlik(true), 1200)
  }, [url])

  return (
    <div className="flex flex-col gap-2">
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer external"
        className="m3-btn m3-btn--utama"
        aria-label={`Buka form ${judul} sebagai halaman penuh`}
      >
        <ExternalLink className="size-4 shrink-0" aria-hidden="true" />
        Buka form
      </a>
      {perluKlik && (
        <p className="text-xs text-muted-foreground">
          Form belum terbuka otomatis. Ketuk tombol di atas untuk membukanya.
        </p>
      )}
    </div>
  )
}
