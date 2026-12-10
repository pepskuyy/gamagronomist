import { NextRequest, NextResponse } from 'next/server'
import { verifyOpenApiKey } from '@/lib/open-api-auth'
import { calculateDemoplotImpact, getDemoplotsWithImpactSummary, getTopDemoplotProducts } from '@/lib/demoplot-impact'
import { getDefaultRadiusKm, parseRadius } from '@/lib/demoplot-radius'

export const dynamic = 'force-dynamic'

/**
 * Analitik dampak demplot — angka sama dengan halaman Analitik Demplot.
 *   tanpa id : daftar demplot + ringkasan dampak & penetrasi, plus produk teratas
 *   ?id=...  : detail dampak satu demplot (toko dalam radius, penjualan sebelum/sesudah)
 */
export async function GET(req: NextRequest) {
  const auth = await verifyOpenApiKey(req)
  if (!auth.ok) return auth.response

  const sp = req.nextUrl.searchParams
  const id = sp.get('id')
  const radiusKm = parseRadius(sp.get('radius_km')) ?? (await getDefaultRadiusKm())

  try {
    if (id) {
      const impact = await calculateDemoplotImpact(id, radiusKm)
      if (!impact) return NextResponse.json({ error: 'Demplot tidak ditemukan atau tidak memiliki koordinat GPS.' }, { status: 404 })
      return NextResponse.json({ data: impact, meta: { radius_km: radiusKm } })
    }

    const from = sp.get('from') || undefined
    const to = sp.get('to') || undefined
    const [demoplots, topProducts] = await Promise.all([
      getDemoplotsWithImpactSummary(from, to, radiusKm),
      getTopDemoplotProducts(10, from, to, 'demoplot'),
    ])
    return NextResponse.json({
      data: demoplots,
      top_products: topProducts,
      meta: { total: demoplots.length, from: from ?? null, to: to ?? null, radius_km: radiusKm },
    })
  } catch (err) {
    console.error('[API v1 demoplot-impact]', err)
    return NextResponse.json({ error: 'Gagal menghitung analitik demplot.' }, { status: 500 })
  }
}
