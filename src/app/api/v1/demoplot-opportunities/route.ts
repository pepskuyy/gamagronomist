import { NextRequest, NextResponse } from 'next/server'
import { verifyOpenApiKey } from '@/lib/open-api-auth'
import { calculateOpportunityZones } from '@/lib/demoplot-opportunity'

export const dynamic = 'force-dynamic'

/** Rekomendasi zona demplot baru — angka sama dengan tab Peluang di Analitik Demplot. */
export async function GET(req: NextRequest) {
  const auth = await verifyOpenApiKey(req)
  if (!auth.ok) return auth.response

  const sp = req.nextUrl.searchParams
  const days = parseInt(sp.get('days') || '90', 10)

  try {
    const data = await calculateOpportunityZones({
      region: sp.get('region') || undefined,
      city: sp.get('city') || undefined,
      salesman: sp.get('salesman') || undefined,
      productName: sp.get('product') || undefined,
      daysWindow: Number.isFinite(days) && days > 0 ? Math.min(days, 365) : 90,
    })
    return NextResponse.json({ data })
  } catch (err) {
    console.error('[API v1 demoplot-opportunities]', err)
    return NextResponse.json({ error: 'Gagal menghitung rekomendasi zona demplot.' }, { status: 500 })
  }
}
