import { cookies } from "next/headers"
import { eq } from "drizzle-orm"
import { NextResponse } from "next/server"
import * as XLSX from "xlsx"

import { ambilAkses } from "@/lib/akses-pdf"
import { ambilAnalisisButir, type SiswaBaris } from "@/lib/analisis-data"
import { db } from "@/lib/db"
import { teachers } from "@/lib/db/schema"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const collator = new Intl.Collator("id-ID", { numeric: true, sensitivity: "base" })

// Unduh Excel nilai khusus guru berlabel Donatur; satu kelas = satu sheet.
export async function GET(request: Request) {
  const bankId = new URL(request.url).searchParams.get("bankId") ?? ""
  if (!bankId) return new NextResponse("Bank soal tidak valid.", { status: 400 })

  const teacherId = (await cookies()).get("teacher_id")?.value
  if (!teacherId) return new NextResponse("Sesi habis. Silakan login ulang.", { status: 401 })

  const guru = await db.query.teachers.findFirst({ where: eq(teachers.id, teacherId) })
  if (!guru || !guru.active) return new NextResponse("Sesi habis. Silakan login ulang.", { status: 401 })

  const akses = await ambilAkses(guru.id)
  if (!akses?.donatur) return new NextResponse("Unduh Excel hanya untuk Donatur.", { status: 403 })

  const hasil = await ambilAnalisisButir(bankId, { teacherId: guru.id })
  if (!hasil.ok) return new NextResponse(hasil.message, { status: 400 })

  const perKelas = new Map<string, SiswaBaris[]>()
  for (const siswa of hasil.data.siswa) {
    const kelas = siswa.kelas || "Tanpa Kelas"
    perKelas.set(kelas, [...(perKelas.get(kelas) ?? []), siswa])
  }

  const workbook = XLSX.utils.book_new()
  const dipakai = new Set<string>()
  for (const kelas of [...perKelas.keys()].sort((a, b) => collator.compare(a, b))) {
    const baris = (perKelas.get(kelas) ?? [])
      .slice()
      .sort((a, b) => collator.compare(a.nama, b.nama))
      .map((s) => ({
        Nama: s.nama,
        NIS: s.nis,
        Nilai: s.nilai,
        Status: s.ket === "Tuntas" ? "Tuntas" : "Tidak Tuntas",
      }))
    const sheet = XLSX.utils.json_to_sheet(baris, { header: ["Nama", "NIS", "Nilai", "Status"] })
    sheet["!cols"] = [{ wch: 32 }, { wch: 16 }, { wch: 10 }, { wch: 16 }]
    XLSX.utils.book_append_sheet(workbook, sheet, namaSheet(kelas, dipakai))
  }

  const namaFile = `${hasil.data.identitas.kode || "nilai"}.xlsx`.replace(/[^\w.-]+/g, "-")
  const buffer = XLSX.write(workbook, { bookType: "xlsx", type: "buffer" })
  return new NextResponse(buffer, {
    headers: {
      "Content-Disposition": `attachment; filename="${namaFile}"`,
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    },
  })
}

/** Nama sheet Excel maksimal 31 karakter dan tidak boleh memakai karakter terlarang. */
function namaSheet(kelas: string, dipakai: Set<string>) {
  const dasar = (kelas.replace(/[\\/?*[\]:]/g, " ").trim() || "Kelas").slice(0, 31)
  let nama = dasar
  let nomor = 2
  while (dipakai.has(nama.toLowerCase())) {
    nama = `${dasar.slice(0, 28)} ${nomor}`
    nomor += 1
  }
  dipakai.add(nama.toLowerCase())
  return nama
}
