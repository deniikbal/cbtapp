import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { and, eq, inArray, or, sql } from "drizzle-orm"
import { BookOpen, CalendarDays, ChevronDown, ClipboardList, ExternalLink, FileQuestion, FileUp, LogOut } from "lucide-react"

import { getAksesPdfGuru, getIdentitasLaporan } from "@/app/guru/dashboard/actions"
import { logoutGuru } from "@/app/guru/login/actions"
import { AksiIkon } from "@/components/aksi-ikon"
import { DonaturExcelInfo } from "@/components/donatur-excel-info"
import { GuruAnalisisButton } from "@/components/guru-analisis-button"
import { GuruIdentitasForm } from "@/components/guru-identitas-form"
import { KelasTooltip } from "@/components/kelas-tooltip"
import { StatCard } from "@/components/stat-card"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import Link from "next/link"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { db } from "@/lib/db"
import { classrooms, examResults, examSchedules, questionBanks, students, subjects, teachers } from "@/lib/db/schema"
import { BelumResponsDialog } from "@/components/belum-respons-dialog"

export const dynamic = "force-dynamic"

export default async function GuruDashboardPage() {
  const cookieStore = await cookies()
  const teacherId = cookieStore.get("teacher_id")?.value
  if (!teacherId) redirect("/guru")

  const guru = await db.query.teachers.findFirst({ where: eq(teachers.id, teacherId) })
  if (!guru || !guru.active) redirect("/guru")

  const banks = await db
    .select({
      id: questionBanks.id,
      code: questionBanks.code,
      title: questionBanks.title,
      grade: questionBanks.grade,
      formId: questionBanks.formId,
      formItems: questionBanks.formItems,
      syncedAt: questionBanks.syncedAt,
      subjectName: subjects.name,
    })
    .from(questionBanks)
    .leftJoin(subjects, eq(questionBanks.subjectId, subjects.id))
    .where(or(eq(questionBanks.teacherId, guru.id), sql`${questionBanks.teacherIds} @> ${JSON.stringify([guru.id])}::jsonb`))
    .orderBy(questionBanks.code)

  const identitas = await getIdentitasLaporan()
  const aksesPdf = await getAksesPdfGuru()
  const bankIds = banks.map((b) => b.id)

  const jadwal = bankIds.length
    ? await db
        .select({
          id: examSchedules.id,
          bankId: examSchedules.questionBankId,
          kelas: classrooms.name,
          classroomId: examSchedules.classroomId,
          tanggal: examSchedules.examDate,
        })
        .from(examSchedules)
        .innerJoin(classrooms, eq(examSchedules.classroomId, classrooms.id))
        .where(inArray(examSchedules.questionBankId, bankIds))
        .orderBy(examSchedules.examDate, classrooms.name)
    : []

  const hasil = jadwal.length
    ? await db
        .select({
          scheduleId: examResults.scheduleId,
          respons: sql<number>`count(*)::int`,
          rata: sql<number>`coalesce(avg(${examResults.score}), 0)::float`,
        })
        .from(examResults)
        .where(inArray(examResults.scheduleId, jadwal.map((j) => j.id)))
        .groupBy(examResults.scheduleId)
    : []

  const hasilPerJadwal = new Map(hasil.map((h) => [h.scheduleId, h]))

  // Siapa yang sudah merespons (per jadwal) — untuk menghitung yang belum masuk.
  const responsDetail = jadwal.length
    ? await db
        .select({
          scheduleId: examResults.scheduleId,
          studentId: examResults.studentId,
          nis: examResults.nis,
          nama: examResults.nama,
        })
        .from(examResults)
        .where(inArray(examResults.scheduleId, jadwal.map((j) => j.id)))
    : []

  // Peserta aktif di kelas yang dijadwalkan.
  const kelasIds = [...new Set(jadwal.map((j) => j.classroomId))]
  const pesertaKelas = kelasIds.length
    ? await db
        .select({ id: students.id, nis: students.nis, name: students.name, className: classrooms.name, classroomId: students.classroomId })
        .from(students)
        .innerJoin(classrooms, eq(students.classroomId, classrooms.id))
        .where(and(inArray(students.classroomId, kelasIds), eq(students.active, true)))
    : []

  const kunciNis = (nilai: string) => (nilai ?? "").replace(/[^0-9]/g, "").replace(/^0+/, "")
  const kunciNama = (nilai: string) => (nilai ?? "").toUpperCase().replace(/[^A-Z ]/g, " ").split(/\s+/).filter(Boolean).join(" ")

  const ringkas = banks.map((bank) => {
    const jadwalBank = jadwal.filter((j) => j.bankId === bank.id)
    let respons = 0
    let totalNilai = 0

    for (const j of jadwalBank) {
      const h = hasilPerJadwal.get(j.id)
      if (!h) continue
      respons += h.respons
      totalNilai += h.rata * h.respons
    }

    // Cocokkan respons ke peserta: lewat id siswa, NIS, atau nama (data sync bisa salah satu saja).
    const idJadwal = new Set(jadwalBank.map((j) => j.id))
    const sudahId = new Set<string>()
    const sudahNis = new Set<string>()
    const sudahNama = new Set<string>()
    for (const r of responsDetail) {
      if (!idJadwal.has(r.scheduleId)) continue
      if (r.studentId) sudahId.add(r.studentId)
      if (r.nis) sudahNis.add(kunciNis(r.nis))
      if (r.nama) sudahNama.add(kunciNama(r.nama))
    }

    const kelasBank = new Set(jadwalBank.map((j) => j.classroomId))
    const peserta = pesertaKelas.filter((p) => kelasBank.has(p.classroomId))
    const belum = peserta
      .filter((p) => !sudahId.has(p.id) && !sudahNis.has(kunciNis(p.nis)) && !sudahNama.has(kunciNama(p.name)))
      .map((p) => ({ kelas: p.className, nama: p.name, nis: p.nis }))
      .sort((a, b) => a.kelas.localeCompare(b.kelas, "id-ID", { numeric: true }) || a.nama.localeCompare(b.nama, "id-ID"))

    return {
      ...bank,
      jumlahJadwal: jadwalBank.length,
      kelas: [...new Set(jadwalBank.map((j) => j.kelas))],
      respons,
      rataRata: respons ? totalNilai / respons : 0,
      peserta: peserta.length,
      belum,
    }
  })

  const totalRespons = ringkas.reduce((n, b) => n + b.respons, 0)
  const tampilkanInfoExcel = aksesPdf.donatur && cookieStore.get("donatur_excel_info")?.value === "1"

  return (
    <main className="min-h-svh bg-muted/30">
      <DonaturExcelInfo tampilkan={tampilkanInfoExcel} />
      <header className="bg-brand text-brand-foreground">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2.5 md:px-6 lg:px-8">
          <div className="leading-tight">
            <p className="text-[11px]">Area Guru</p>
            <p className="text-sm font-semibold">{guru.name}</p>
            <p className="text-[11px]">NIP {guru.nip}</p>
          </div>
          <form action={logoutGuru}>
            <Button
              type="submit"
              variant="outline"
              size="sm"
              className="h-11 rounded-sm border-brand-foreground/60 bg-transparent text-xs text-brand-foreground hover:bg-brand-foreground/15 hover:text-brand-foreground sm:h-7"
            >
              <LogOut className="size-4" aria-hidden="true" />
              Keluar
            </Button>
          </form>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
        <section className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Dashboard Guru</h1>
          <p className="text-sm text-muted-foreground">
            Ringkasan bank soal, jadwal, dan hasil ujian yang terhubung ke akun Anda.
          </p>
        </section>

        {/* Stat cards: flat, neutral, green icon as the only accent — sama dengan dashboard admin */}
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-3 md:gap-4">
          <StatCard label="Bank Soal Saya" value={ringkas.length} description="Bank assesmen terhubung" icon={BookOpen} />
          <StatCard label="Jadwal Ujian" value={jadwal.length} description="Jadwal assesmen Anda" icon={CalendarDays} />
          <StatCard label="Respons Masuk" value={totalRespons} description="Jawaban tersinkron" icon={ClipboardList} />
        </section>

        <Card className="gap-0 rounded-sm py-0">
          <CardHeader className="gap-0 border-b px-4 py-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <CardTitle>Bank Soal &amp; Hasil</CardTitle>
                  <Badge variant="secondary" className="font-normal">
                    {ringkas.length}
                  </Badge>
                </div>
                <CardDescription className="text-[11px]">
                  Hanya bank soal yang terhubung ke akun Anda. Data hasil berasal dari sync Google Form oleh panitia.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="px-4 py-4">
            {ringkas.length === 0 ? (
              <div className="mx-auto flex max-w-sm flex-col items-center gap-3 py-8 text-muted-foreground">
                <FileQuestion className="size-8 text-muted-foreground/60" />
                <div className="space-y-1 text-center">
                  <div className="font-medium text-foreground">Belum ada bank soal</div>
                  <p className="text-sm">Bank soal yang terhubung ke akun Anda akan tampil di sini. Hubungi panitia bila dirasa kurang.</p>
                </div>
              </div>
            ) : (
              <div className="hidden overflow-x-auto rounded-lg border md:block">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/40 hover:bg-muted/40">
                      <TableHead>Bank Soal</TableHead>
                      <TableHead>Mapel / Tingkat</TableHead>
                      <TableHead className="text-center">Soal</TableHead>
                      <TableHead>Jadwal</TableHead>
                      <TableHead className="text-right">Respons / Rata-rata</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {ringkas.map((bank, index) => (
                      <TableRow key={bank.id} className="transition-colors hover:bg-muted/40">
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <Avatar className="size-8 rounded-sm">
                              <AvatarFallback className="rounded-sm bg-primary/10 text-xs font-medium text-primary">
                                {getInitials(bank.code)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <p className="truncate font-medium">{bank.title}</p>
                              <p className="font-mono text-xs text-muted-foreground">{bank.code}</p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col text-sm">
                            <span>{bank.subjectName ?? "-"}</span>
                            <span className="text-xs text-muted-foreground">{bank.grade}</span>
                          </div>
                        </TableCell>
                        <TableCell className="text-center tabular-nums">
                          {bank.formId ? hitungSoal(bank.formItems) : <span className="text-muted-foreground">-</span>}
                        </TableCell>
                        <TableCell>
                          {bank.jumlahJadwal === 0 ? (
                            <span className="text-sm text-muted-foreground">Belum dijadwalkan</span>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              <Badge variant="secondary" className="rounded-sm font-normal">
                                {bank.jumlahJadwal} jadwal
                              </Badge>
                              <KelasTooltip kelas={bank.kelas} />
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex flex-col items-end">
                            <span className="text-sm tabular-nums">
                              {bank.respons}/{bank.peserta} respons
                            </span>
                            {bank.jumlahJadwal > 0 && (
                              <BelumResponsDialog judul={bank.title} belum={bank.belum} peserta={bank.peserta} />
                            )}
                            {bank.respons ? (
                              <span
                                className={
                                  bank.rataRata >= Number(identitas.kkm || 0)
                                    ? "font-medium text-lime-700"
                                    : "font-medium text-amber-700"
                                }
                                title={
                                  bank.rataRata >= Number(identitas.kkm || 0)
                                    ? `Di atas KKM ${identitas.kkm}`
                                    : `Di bawah KKM ${identitas.kkm}`
                                }
                              >
                                Rata-rata {bank.rataRata.toFixed(2)}
                              </span>
                            ) : (
                              <span className="text-xs text-muted-foreground">Belum ada</span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center justify-end gap-0.5">
                            {bank.formId ? (
                              <AksiIkon label="Edit form">
                                <a
                                  href={`https://docs.google.com/forms/d/${bank.formId}/edit`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className={buttonVariants({ variant: "ghost", size: "icon-sm", className: "rounded-sm" })}
                                >
                                  <ExternalLink className="size-4" />
                                  <span className="sr-only">Edit form</span>
                                </a>
                              </AksiIkon>
                            ) : (
                              <Button variant="ghost" size="icon-sm" disabled title="Form belum dibuat" className="rounded-sm">
                                <ExternalLink className="size-4" />
                                <span className="sr-only">Edit form</span>
                              </Button>
                            )}
                            <AksiIkon label={bank.formId ? "Impor soal dari Word" : "Buat form dulu"}>
                              <Button
                                nativeButton={false}
                                variant="ghost"
                                size="icon-sm"
                                disabled={!bank.formId}
                                className="rounded-sm"
                                render={<Link href={`/guru/dashboard/impor?bank=${bank.id}`} />}
                              >
                                <FileUp className="size-4" />
                                <span className="sr-only">Impor soal</span>
                              </Button>
                            </AksiIkon>
                            <GuruAnalisisButton bankId={bank.id} judul={bank.code} akses={aksesPdf} />
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}

            {/* Daftar kartu mobile: pengganti tabel 6 kolom di layar sempit (R-03). */}
            <div className="space-y-3 md:hidden">
              {ringkas.map((bank) => (
                <div key={bank.id} className="rounded-sm border bg-card p-4 shadow-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{bank.title}</p>
                      <p className="font-mono text-xs text-muted-foreground">{bank.code}</p>
                    </div>
                    {bank.jumlahJadwal > 0 && (
                      <div className="flex shrink-0 items-center gap-1">
                        <Badge variant="secondary" className="rounded-sm font-normal">
                          {bank.jumlahJadwal} jadwal
                        </Badge>
                        <KelasTooltip kelas={bank.kelas} />
                      </div>
                    )}
                  </div>

                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                    <div>
                      <dt className="text-xs text-muted-foreground">Mapel / Tingkat</dt>
                      <dd>
                        {bank.subjectName ?? "-"} <span className="text-xs text-muted-foreground">{bank.grade}</span>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Soal</dt>
                      <dd className="tabular-nums">{bank.formId ? hitungSoal(bank.formItems) : "-"}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Respons</dt>
                      <dd className="tabular-nums">
                        {bank.jumlahJadwal === 0 ? "Belum dijadwalkan" : `${bank.respons}/${bank.peserta} respons`}
                      </dd>
                      {bank.jumlahJadwal > 0 && (
                        <div className="mt-1">
                          <BelumResponsDialog judul={bank.title} belum={bank.belum} peserta={bank.peserta} />
                        </div>
                      )}
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Rata-rata</dt>
                      <dd>
                        {bank.respons ? (
                          <span
                            className={
                              bank.rataRata >= Number(identitas.kkm || 0)
                                ? "font-medium tabular-nums text-lime-700"
                                : "font-medium tabular-nums text-amber-700"
                            }
                          >
                            {bank.rataRata.toFixed(2)}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">Belum ada</span>
                        )}
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-3 flex flex-wrap gap-2 border-t pt-3">
                    {bank.formId ? (
                      <a
                        href={`https://docs.google.com/forms/d/${bank.formId}/edit`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={buttonVariants({ variant: "outline", size: "sm", className: "h-11 rounded-sm" })}
                      >
                        <ExternalLink className="size-4" />
                        Form
                      </a>
                    ) : (
                      <Button variant="outline" size="sm" disabled className="h-11 rounded-sm" title="Form belum dibuat">
                        <ExternalLink className="size-4" />
                        Form
                      </Button>
                    )}
                    <Button
                      nativeButton={false}
                      variant="outline"
                      size="sm"
                      disabled={!bank.formId}
                      className="h-11 rounded-sm"
                      render={<Link href={`/guru/dashboard/impor?bank=${bank.id}`} />}
                    >
                      <FileUp className="size-4" />
                      Impor soal
                    </Button>
                    <GuruAnalisisButton bankId={bank.id} judul={bank.code} akses={aksesPdf} tampilan="teks" />
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Auto collapse: tertutup secara default, klik header untuk membuka. */}
        <details className="group gap-0 rounded-sm border bg-card py-0 text-card-foreground shadow-sm">
          <summary className="cursor-pointer list-none select-none border-b px-4 py-3 group-open:border-b-0 [&::-webkit-details-marker]:hidden">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <CardTitle>Identitas Laporan</CardTitle>
                <CardDescription className="text-[11px]">
                  Dipakai di header PDF analisis butir: nama tes, tahun pelajaran, semester, KKM, kepala sekolah.
                </CardDescription>
              </div>
              <ChevronDown className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
            </div>
          </summary>
          <div className="border-t">
            <GuruIdentitasForm identitas={identitas} />
          </div>
        </details>
      </div>
    </main>
  )
}

function hitungSoal(formItems: unknown): number {
  if (!Array.isArray(formItems)) return 0
  return formItems.filter((item) => {
    if (typeof item !== "object" || item === null) return false
    const q = (item as { questionItem?: { question?: { grading?: { pointValue?: number } } } }).questionItem?.question
    return (q?.grading?.pointValue ?? 0) > 0
  }).length
}

function getInitials(name: string) {
  return name
    .split(/[\s-]+/)
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase()
}
