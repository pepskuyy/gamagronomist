'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import GpsCapture from '@/components/GpsCapture'
import RegionSelect from '@/components/RegionSelect'
import SearchableSelect from '@/components/SearchableSelect'
import { productLabel } from '@/lib/stock-units'
import ImageUploader from '@/components/ImageUploader'
import { submitSpotDemplot } from '@/app/actions/spot-demplot'
import { useOfflineDraft } from '@/hooks/useOfflineDraft'
import { useStockBalance } from '@/hooks/useStockBalance'
import type { PhotoBlob } from '@/lib/offline-db'
import { Save, WifiOff, Building2, Sprout } from 'lucide-react'

type Product = { id: string; name: string; code?: string | null; unit: string; unitGramasi?: string | null; gramasiPerUnit?: number | null }
const WEED_OPTIONS = ['Daun Lebar', 'Daun Sempit', 'Teki-tekian', 'Pakis-pakisan', 'Berkayu']

export default function NewSpotDemplotPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [savedOffline, setSavedOffline] = useState(false)

  const { isOnline, saveDraft } = useOfflineDraft('spot-demplot')

  // Options
  const [products, setProducts] = useState<Product[]>([])
  const { balance: stockBalance, reload: reloadStock } = useStockBalance()

  // Form states
  const [latitude, setLatitude] = useState<number | null>(null)
  const [longitude, setLongitude] = useState<number | null>(null)
  const [selectedWeeds, setSelectedWeeds] = useState<string[]>([])

  // Foto: URL (online) dan Blob (offline)
  const [photoUrls, setPhotoUrls] = useState<string[]>([])
  const [photoBlobs, setPhotoBlobs] = useState<PhotoBlob[]>([])

  // Region form values (untuk disimpan ke draft)
  const [districtKab, setDistrictKab] = useState('')
  const [districtKec, setDistrictKec] = useState('')
  const [districtDesa, setDistrictDesa] = useState('')
  const [observationResult, setObservationResult] = useState('')
  const [date, setDate] = useState(new Date().toISOString().split('T')[0])

  const [usageList, setUsageList] = useState<{ id: number; productId: string; qty: string; usedFarmerProduct: boolean }[]>([])
  const [nextUsageId, setNextUsageId] = useState(1)

  useEffect(() => {
    fetch('/api/products').then(res => res.json()).then(data => setProducts(data || [])).catch(() => {})
  }, [])

  function toggleWeed(weed: string) {
    setSelectedWeeds(prev =>
      prev.includes(weed) ? prev.filter(w => w !== weed) : [...prev, weed]
    )
  }

  // ── Submit biasa (online) ─────────────────────────────────────────
  const handleOnlineSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (latitude === null || longitude === null) {
      setError('Mohon izinkan dan ambil lokasi GPS terlebih dahulu.')
      return
    }
    if (photoUrls.length === 0) {
      setError('Dokumentasi foto wajib dilampirkan minimal 1 foto.')
      return
    }
    setLoading(true)
    setError(null)

    const formData = new FormData(e.currentTarget)
    formData.set('latitude', String(latitude))
    formData.set('longitude', String(longitude))
    formData.set('weeds', JSON.stringify(selectedWeeds))

    const usagesToSave = usageList
      .filter(u => u.productId && parseFloat(u.qty) > 0)
      .map(u => ({ productId: u.productId, actualUsage: parseFloat(u.qty), usedFarmerProduct: u.usedFarmerProduct }))
    formData.set('usages', JSON.stringify(usagesToSave))
    formData.set('photos', JSON.stringify(photoUrls))

    const res = await submitSpotDemplot(formData)
    if (res?.error) {
      setError(res.error)
      reloadStock()
      setLoading(false)
    } else {
      router.push('/dashboard/reports?tab=spot')
    }
  }

  // ── Simpan offline ───────────────────────────────────────────────
  const handleSaveOffline = async () => {
    if (latitude === null || longitude === null) {
      setError('GPS wajib diambil terlebih dahulu, meski offline. GPS tidak memerlukan internet.')
      return
    }
    if (photoBlobs.length === 0 && photoUrls.length === 0) {
      setError('Minimal 1 foto dokumentasi diperlukan.')
      return
    }
    setLoading(true)
    setError(null)

    const usagesToSave = usageList
      .filter(u => u.productId && parseFloat(u.qty) > 0)
      .map(u => ({ productId: u.productId, actualUsage: parseFloat(u.qty), usedFarmerProduct: u.usedFarmerProduct }))

    const formPayload = {
      district: districtKab,
      districtKecamatan: districtKec,
      districtDesa: districtDesa,
      date,
      observationResult,
      weeds: JSON.stringify(selectedWeeds),
      usages: JSON.stringify(usagesToSave),
      latitude: String(latitude),
      longitude: String(longitude),
    }

    await saveDraft(formPayload, photoBlobs)
    setLoading(false)
    setSavedOffline(true)
  }

  if (savedOffline) {
    return (
      <div className="form-container-wide" style={{ textAlign: 'center', padding: '4rem 2rem' }}>
        <div style={{ fontSize: '4rem', marginBottom: '1rem' }}><Save size={40} strokeWidth={1.5} /></div>
        <h2 style={{ color: 'var(--primary)', marginBottom: '0.5rem' }}>Tersimpan Offline!</h2>
        <p style={{ color: 'var(--text-muted)', maxWidth: '400px', margin: '0 auto 1.5rem' }}>
          Laporan Spot Demplot Anda tersimpan di perangkat ini. Data beserta foto akan otomatis
          terkirim ke server begitu sinyal tersedia.
        </p>
        <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link href="/dashboard/offline-queue" className="btn btn-outline">
            Lihat Antrian ({'>'}0)
          </Link>
          <Link href="/dashboard/reports?tab=spot" className="btn btn-primary">
            Kembali ke Laporan
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="form-container-wide">
      <div className="back-header">
        <Link href="/dashboard/reports?tab=spot" style={{ textDecoration: 'none', color: 'var(--text-muted)' }}>← Kembali</Link>
        <h2 style={{ margin: 0 }}>Spot Demplot</h2>
      </div>

      {/* Status koneksi */}
      {!isOnline && (
        <div style={{
          background: 'var(--warning-bg)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)',
          padding: '0.75rem 1rem', marginBottom: '1.25rem',
          display: 'flex', alignItems: 'center', gap: '0.5rem'
        }}>
          <span style={{ display: 'inline-flex', color: 'var(--warning)' }}><WifiOff size={16} strokeWidth={1.75} className="icon-inline" /></span>
          <div>
            <strong style={{ color: 'var(--warning)' }}>Mode Offline</strong>
            <div style={{ fontSize: '0.8rem', color: 'var(--warning)' }}>
              Isi form & ambil foto, lalu klik "Simpan Offline". Data akan otomatis terkirim saat sinyal tersedia.
            </div>
          </div>
        </div>
      )}

      <form onSubmit={handleOnlineSubmit}>

        {/* LOKASI */}
        <div className="card">
          <h3 style={{ marginBottom: '1rem' }}>Info Lokasi</h3>
          <div className="form-grid">
            <div style={{ gridColumn: '1 / -1' }}>
              <RegionSelect
                nameKabupaten="district"
                nameKecamatan="districtKecamatan"
                nameDesa="districtDesa"
                required={isOnline}
                onChangeFullString={(str) => {
                  // Extrak komponen untuk menyimpan ke state
                  const parts = str.split(', ')
                  if (parts.length >= 3) {
                    setDistrictDesa(parts[0]?.replace('Desa ', ''))
                    setDistrictKec(parts[1]?.replace('Kec. ', ''))
                    setDistrictKab(parts[2])
                  }
                }}
              />
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <GpsCapture onCapture={(lat, lng) => { setLatitude(lat); setLongitude(lng) }} />
            </div>
          </div>
        </div>

        {/* DETAIL KEGIATAN */}
        <div className="card">
          <h3 style={{ marginBottom: '1rem' }}>Detail & Pengamatan</h3>
          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">Tanggal Pelaksanaan <span style={{ color: 'var(--danger)' }}>*</span></label>
              <input
                type="date" name="date" className="form-control" required
                value={date}
                onChange={e => setDate(e.target.value)}
              />
            </div>

            <div className="form-group" style={{ gridColumn: '1 / -1' }}>
              <label className="form-label" style={{ marginBottom: '0.75rem' }}>Jenis Gulma (Bisa pilih lebih dari satu)</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.8rem' }}>
                {WEED_OPTIONS.map(weed => (
                  <label key={weed} style={{
                    display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer',
                    background: selectedWeeds.includes(weed) ? 'var(--primary-light)' : 'var(--surface-hover)',
                    padding: '0.5rem 1rem', borderRadius: 'var(--radius-md)',
                    border: `1px solid ${selectedWeeds.includes(weed) ? 'var(--primary)' : 'var(--border)'}`
                  }}>
                    <input type="checkbox" checked={selectedWeeds.includes(weed)} onChange={() => toggleWeed(weed)} style={{ width: '1.2rem', height: '1.2rem' }} />
                    <span style={{ fontSize: '0.85rem' }}>{weed}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="form-group" style={{ gridColumn: '1 / -1' }}>
              <label className="form-label">Hasil Pengamatan <span style={{ color: 'var(--danger)' }}>*</span></label>
              <textarea
                name="observationResult" className="form-control" rows={3}
                placeholder="Ceritakan hasil pengamatan spot demplot..."
                value={observationResult}
                onChange={e => setObservationResult(e.target.value)}
                required={isOnline}
              />
            </div>
          </div>
        </div>

        {/* PENGGUNAAN PRODUK */}
        <div className="card">
          <h3 style={{ marginBottom: '1rem' }}>Penggunaan Produk</h3>
          <p style={{ marginBottom: '1.25rem', fontSize: '0.875rem' }}>Pilih produk yang digunakan. Stok kamu akan otomatis dikurangi setelah disimpan.</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {usageList.map((usage, idx) => {
              const isFarmer = usage.usedFarmerProduct
              const selectedProduct = products.find(p => p.id === usage.productId)
              const onHand = selectedProduct ? stockBalance[selectedProduct.id] || 0 : 0
              const availableProducts = isFarmer ? products : products.filter(p => (stockBalance[p.id] || 0) > 0)
              return (
                <div key={usage.id} style={{ padding: '1rem', borderRadius: 'var(--radius-sm)', background: isFarmer ? 'var(--warning-bg)' : 'var(--surface-2)', border: `1px solid ${isFarmer ? 'rgba(180, 83, 9, 0.25)' : 'var(--border)'}` }}>
                  <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.75rem' }}>
                    <button type="button" onClick={() => { const nl = [...usageList]; nl[idx].usedFarmerProduct = false; nl[idx].productId = ''; setUsageList(nl) }}
                      style={{ flex: 1, padding: '0.35rem 0.75rem', borderRadius: 'var(--radius-xs)', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.375rem', border: !isFarmer ? '2px solid var(--primary)' : '1px solid var(--border)', background: !isFarmer ? 'var(--primary-light)' : 'transparent', color: !isFarmer ? 'var(--primary)' : 'var(--text-muted)', transition: 'var(--transition)' }}>
                      <Building2 size={14} strokeWidth={1.75} className="icon-inline" />Stok Sendiri
                    </button>
                    <button type="button" onClick={() => { const nl = [...usageList]; nl[idx].usedFarmerProduct = true; nl[idx].productId = ''; setUsageList(nl) }}
                      style={{ flex: 1, padding: '0.35rem 0.75rem', borderRadius: 'var(--radius-xs)', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.375rem', border: isFarmer ? '2px solid var(--warning)' : '1px solid var(--border)', background: isFarmer ? 'var(--warning-bg)' : 'transparent', color: isFarmer ? 'var(--warning)' : 'var(--text-muted)', transition: 'var(--transition)' }}>
                      <Sprout size={14} strokeWidth={1.75} className="icon-inline" />Produk Petani
                    </button>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'minmax(200px, 1fr) 120px auto', gap: '0.75rem', alignItems: 'center' }}>
                    <div>
                      <SearchableSelect
                        options={availableProducts.map(p => ({ value: p.id, label: productLabel(p) }))}
                        value={usage.productId}
                        onChange={val => { const nl = [...usageList]; nl[idx].productId = val; setUsageList(nl) }}
                        placeholder="-- Cari Produk --"
                        required
                      />
                      {selectedProduct && !isFarmer && (
                        <div style={{ fontSize: '0.78rem', color: onHand > 0 ? 'var(--primary)' : 'var(--text-muted)', marginTop: '0.4rem' }}>
                          Tersedia: <strong className="num">{onHand}</strong> <span className="unit">{(selectedProduct as any).unitGramasi || selectedProduct.unit}</span>
                        </div>
                      )}
                    </div>
                    <div style={{ position: 'relative' }}>
                      <input type="number" min="0" step="0.01" className="form-control"
                        value={usage.qty}
                        onChange={e => { const nl = [...usageList]; nl[idx].qty = e.target.value; setUsageList(nl) }}
                        placeholder="0" required
                      />
                      {selectedProduct && <span style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', fontSize: '0.82rem', color: 'var(--text-muted)' }}>{(selectedProduct as any).unitGramasi || selectedProduct.unit}</span>}
                    </div>
                    <button type="button" onClick={() => setUsageList(usageList.filter(u => u.id !== usage.id))}
                      style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', fontSize: '1.2rem', padding: '0.5rem' }}>×</button>
                  </div>
                </div>
              )
            })}
            <button type="button"
              onClick={() => { setUsageList([...usageList, { id: nextUsageId, productId: '', qty: '', usedFarmerProduct: false }]); setNextUsageId(nextUsageId + 1) }}
              style={{ padding: '0.75rem', background: 'var(--surface-hover)', border: '2px dashed var(--border)', borderRadius: 'var(--radius-sm)', cursor: 'pointer', color: 'var(--text-muted)', fontWeight: 500, transition: 'var(--transition)', textAlign: 'center' }}>
              + Tambah Penggunaan Produk
            </button>
          </div>
        </div>

        {/* DOKUMENTASI */}
        <div className="card">
          <h3 style={{ marginBottom: '0.5rem' }}>Dokumentasi <span style={{ color: 'var(--danger)' }}>*</span></h3>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
            {isOnline ? 'Minimal 1 foto wajib dilampirkan.' : 'Foto diambil dari kamera dan disimpan di perangkat — akan diunggah otomatis saat sinyal tersedia.'}
          </p>
          <ImageUploader
            onUploadSuccess={(urls) => setPhotoUrls(urls)}
            onOfflineFiles={(blobs) => setPhotoBlobs(blobs)}
            isOfflineMode={!isOnline}
          />
        </div>

        {error && <div className="alert alert-danger" style={{ marginBottom: '1.5rem' }}>{error}</div>}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', flexWrap: 'wrap' }}>
          <button type="button" onClick={() => router.back()} className="btn btn-outline" disabled={loading}>Batal</button>

          {!isOnline ? (
            /* OFFLINE: Tombol Simpan Offline */
            <button
              type="button"
              onClick={handleSaveOffline}
              className="btn btn-primary"
              disabled={loading || latitude === null}
              style={{ background: 'var(--warning)', borderColor: 'var(--warning)' }}
            >
              {loading ? 'Menyimpan...' : latitude === null ? 'Ambil GPS Dulu' : 'Simpan Offline'}
            </button>
          ) : (
            /* ONLINE: Tombol Submit biasa */
            <>
              <button
                type="button"
                onClick={handleSaveOffline}
                className="btn btn-outline"
                disabled={loading || latitude === null}
                title="Simpan sebagai draft, kirim nanti"
              >
                <Save size={16} strokeWidth={1.75} className="icon-inline" />Simpan sebagai Draft
              </button>
              <button type="submit" className="btn btn-primary" disabled={loading}>
                {loading ? 'Menyimpan...' : 'Simpan Spot Demplot'}
              </button>
            </>
          )}
        </div>
      </form>
    </div>
  )
}
