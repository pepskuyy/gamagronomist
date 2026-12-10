import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { verifyOpenApiKey } from '@/lib/open-api-auth'
import { haversineKm, loadStores, processInvoice, productsMatch } from '@/lib/demoplot-impact'
import { getDefaultRadiusKm, parseRadius } from '@/lib/demoplot-radius'

export const dynamic = 'force-dynamic'

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * Toko yang membeli produk tertentu (produk apa pun, bukan hanya produk fokus) dalam `days` hari
 * terakhir dan TIDAK punya demplot/spot demplot dalam `radius_km` dari toko itu.
 */
export async function GET(req: NextRequest) {
  const auth = await verifyOpenApiKey(req)
  if (!auth.ok) return auth.response

  const sp = req.nextUrl.searchParams
  const productCode = sp.get('product_code')?.trim().toLowerCase() || ''
  const productName = sp.get('product')?.trim() || ''
  if (!productCode && !productName) {
    return NextResponse.json({ error: 'Isi parameter product_code (kode barang) atau product (nama produk).' }, { status: 400 })
  }
  const intParam = (key: string, def: number, max: number) => {
    const n = parseInt(sp.get(key) || '', 10)
    return Number.isFinite(n) && n > 0 ? Math.min(n, max) : def
  }
  const days = intParam('days', 90, 365)
  const demoplotDays = sp.get('demoplot_days') ? intParam('demoplot_days', 365, 3650) : null
  const limit = intParam('limit', 50, 200)
  const page = intParam('page', 1, 100000)
  const radiusKm = parseRadius(sp.get('radius_km')) ?? (await getDefaultRadiusKm())

  // product_code (item_no Accurate) dicocokkan persis; bila kosong, nama dicocokkan seperti di Analitik Demplot
  const matches = (it: { itemNo: string; name: string }) =>
    productCode ? it.itemNo === productCode : productsMatch(productName, it.name)

  try {
    const since = new Date(Date.now() - days * DAY_MS)
    const demoSince = demoplotDays ? new Date(Date.now() - demoplotDays * DAY_MS) : undefined
    const coordWhere = { latitude: { not: null }, longitude: { not: null }, ...(demoSince ? { date: { gte: demoSince } } : {}) }
    const pointSelect = { id: true, date: true, latitude: true, longitude: true }

    const [stores, invoices, demoPlots, spotDemplots] = await Promise.all([
      loadStores(),
      prisma.dashboardInvoice.findMany({
        where: { tanggal: { gte: since }, customerId: { not: null } },
        select: { id: true, customerId: true, tanggal: true, status: true, omset: true, items: true },
      }),
      prisma.demoPlot.findMany({ where: coordWhere, select: pointSelect }),
      prisma.spotDemplot.findMany({ where: coordWhere, select: pointSelect }),
    ])

    // Agregat pembelian produk per toko (retur sudah bernilai minus dari processInvoice)
    type Agg = { invoiceIds: Set<string>; lastDate: string; omset: number; items: Map<string, { item_no: string; item_name: string; unit: string; qty: number }> }
    const byStore = new Map<string, Agg>()
    for (const inv of invoices) {
      const p = processInvoice(inv)
      for (const it of p.items) {
        if (!matches(it)) continue
        const agg = byStore.get(inv.customerId!) ?? { invoiceIds: new Set(), lastDate: '', omset: 0, items: new Map() }
        agg.invoiceIds.add(p.id)
        if (p.date > agg.lastDate) agg.lastDate = p.date
        agg.omset += it.omset
        const key = `${it.itemNo}|${it.unit}`
        const row = agg.items.get(key) ?? { item_no: it.itemNo.toUpperCase(), item_name: it.name, unit: it.unit, qty: 0 }
        row.qty += it.qty
        agg.items.set(key, row)
        byStore.set(inv.customerId!, agg)
      }
    }

    const points = [
      ...demoPlots.map(d => ({ ...d, type: 'demoplot' as const })),
      ...spotDemplots.map(d => ({ ...d, type: 'spot-demplot' as const })),
    ]
    const storeById = new Map(stores.map(s => [s.id, s]))
    let withoutCoords = 0
    const rows = []

    for (const [customerId, agg] of byStore) {
      const netQty = Array.from(agg.items.values()).reduce((s, r) => s + r.qty, 0)
      if (netQty <= 0) continue // seluruhnya diretur
      const store = storeById.get(customerId)
      if (!store) { withoutCoords++; continue }

      let nearest: { id: string; type: string; date: string; distance_km: number } | null = null
      for (const pt of points) {
        const d = haversineKm(store.latitude, store.longitude, pt.latitude!, pt.longitude!)
        if (!nearest || d < nearest.distance_km) nearest = { id: pt.id, type: pt.type, date: pt.date.toISOString().slice(0, 10), distance_km: d }
      }
      if (nearest && nearest.distance_km <= radiusKm) continue
      if (nearest) nearest.distance_km = Math.round(nearest.distance_km * 10) / 10

      rows.push({
        customer_id: store.id,
        customer_no: store.customerNo,
        name: store.name,
        city: store.city,
        region: store.region,
        salesman: store.defaultSalesman,
        latitude: store.latitude,
        longitude: store.longitude,
        purchase: {
          invoice_count: agg.invoiceIds.size,
          last_invoice_date: agg.lastDate,
          omset: Math.round(agg.omset),
          items: Array.from(agg.items.values()).filter(r => r.qty !== 0),
        },
        nearest_demoplot: nearest,
      })
    }

    rows.sort((a, b) => b.purchase.omset - a.purchase.omset)
    return NextResponse.json({
      data: rows.slice((page - 1) * limit, page * limit),
      meta: {
        page, limit, total: rows.length, hasMore: page * limit < rows.length,
        product_code: productCode ? productCode.toUpperCase() : null,
        product: productCode ? null : productName,
        days, radius_km: radiusKm, demoplot_days: demoplotDays,
        buying_stores: byStore.size,
        buying_stores_without_coordinates: withoutCoords,
      },
    })
  } catch (err) {
    console.error('[API v1 stores-without-demoplot]', err)
    return NextResponse.json({ error: 'Gagal menghitung toko tanpa demplot.' }, { status: 500 })
  }
}
