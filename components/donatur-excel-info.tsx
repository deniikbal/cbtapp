"use client"

import { useEffect, useState } from "react"
import { FileSpreadsheet } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

const KUNCI_COOKIE = "donatur_excel_info"

/** Popup sekali per login untuk guru Donatur; hanya dirender di dashboard guru. */
export function DonaturExcelInfo({ tampilkan }: { tampilkan: boolean }) {
  const [open, setOpen] = useState(tampilkan)

  // Cookie penanda login sudah dipakai; hapus supaya popup tidak muncul lagi saat refresh.
  useEffect(() => {
    if (!tampilkan) return
    document.cookie = `${KUNCI_COOKIE}=; Max-Age=0; path=/; SameSite=Lax`
  }, [tampilkan])

  if (!tampilkan) return null

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <FileSpreadsheet className="size-4 text-emerald-600" aria-hidden="true" />
            Fitur Unduh Excel
          </DialogTitle>
          <DialogDescription className="text-xs">
            Sebagai Donatur, Anda bisa mengunduh nilai dalam Excel. Satu kelas menjadi satu sheet, berisi Nama, NIS, Nilai, dan status Tuntas/Tidak Tuntas.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" onClick={() => setOpen(false)}>Baik, saya mengerti</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
