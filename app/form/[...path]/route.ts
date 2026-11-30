import { NextRequest } from "next/server"

export const dynamic = "force-dynamic"

const ASAL = "https://docs.google.com/forms"

function targetDari(path: string[], search: string) {
  return `${ASAL}/${path.join("/")}${search}`
}

function tulisUlang(html: string) {
  return html
    .replace(/https:\/\/docs\.google\.com\/forms/g, "/form")
    .replace(/\/\/docs\.google\.com\/forms/g, "/form")
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params
  const target = targetDari(path, request.nextUrl.search)
  const upstream = await fetch(target, {
    headers: { "user-agent": request.headers.get("user-agent") ?? "" },
    redirect: "manual",
  })
  const tipe = upstream.headers.get("content-type") ?? "text/html; charset=utf-8"
  const isi = await upstream.text()
  const badan = tipe.includes("text/html") ? tulisUlang(isi) : isi
  return new Response(badan, {
    status: upstream.status,
    headers: { "content-type": tipe, "cache-control": "no-store" },
  })
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params
  const target = targetDari(path, request.nextUrl.search)
  const badan = await request.arrayBuffer()
  const upstream = await fetch(target, {
    method: "POST",
    headers: {
      "content-type": request.headers.get("content-type") ?? "application/x-www-form-urlencoded",
      "user-agent": request.headers.get("user-agent") ?? "",
    },
    body: badan,
    redirect: "manual",
  })
  const lokasi = upstream.headers.get("location")
  const header: Record<string, string> = { "cache-control": "no-store" }
  if (lokasi) header.location = lokasi.replace(/^https:\/\/docs\.google\.com\/forms/, "/form")
  const isi = await upstream.text()
  return new Response(isi, { status: upstream.status, headers: header })
}
