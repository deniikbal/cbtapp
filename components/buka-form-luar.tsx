"use client"

import { ExternalLink } from "lucide-react"
import { useEffect, useRef, useState } from "react"

/**
 * Membuka Google Form sebagai dokumen utama di browser luar.
 * Google Form sering memblokir gambar ketika ditanam di iframe, jadi halaman
 * ujian tidak boleh merender form di dalam ASAS.
 */
export function BukaFormLuar({ url, judul }: { url: string; judul: string }) {
  const sudahDicoba = useRef(false)
  const [perluKlik, setPerluKlik] = useState(false)

  useEffect(() => {
    if (sudahDicoba.current) return
    sudahDicoba.current = true

    const ua = navigator.userAgent.toLowerCase()
    const android = ua.includes("android")
    const webview = ua.includes("wv") || ua.includes("smansaba") || ua.includes("exambro")

    if (android && webview) {
      // Intent ini memaksa Android meluncurkan Chrome sebagai aplikasi terpisah.
      const tanpaSkema = url.replace(/^https?:\/\//, "")
      window.location.href = `intent://${tanpaSkema}#Intent;scheme=https;package=com.android.chrome;end`
      setTimeout(() => setPerluKlik(true), 1200)
      return
    }

    const tab = window.open(url, "_blank", "noopener,noreferrer")
    if (!tab) queueMicrotask(() => setPerluKlik(true))
  }, [url])

  return (
    <div className="flex flex-col gap-2">
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer external"
        className="m3-btn m3-btn--utama"
        aria-label={`Buka form ${judul} di browser luar`}
      >
        <ExternalLink className="size-4 shrink-0" aria-hidden="true" />
        Buka form di browser luar
      </a>
      {perluKlik && (
        <p className="text-xs text-muted-foreground">
          Browser memblokir pembukaan otomatis. Ketuk tombol di atas untuk membuka form.
        </p>
      )}
    </div>
  )
}
