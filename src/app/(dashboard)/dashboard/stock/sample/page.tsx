'use client'

import { useState, useEffect, useRef, useTransition } from 'react'
import Link from 'next/link'
import { addSampleStock, adjustSampleStock, editSampleProduct, deactivateSampleProduct } from '@/app/actions/sample-stock'
import { Package, Plus, ClipboardList, Pencil, Ban, Check, ArrowLeft, Inbox } from 'lucide-react'

type Balance  = {
  productId: string; productName: string; sku?: string | null; unit: string; balance: number
  unitGramasi?: string | null; gramasiPerUnit?: number | null
}
type LedgerRow = {
  id: string; transactionType: string; quantity: number; notes: string | null
  referenceId: string | null; createdAt: string; stockBefore: number; stockAfter: number
  product: { name: string; unit: string; code?: string | null }
}
type Product = { id: string; name: string; unit: string; unitGramasi?: string | null; gramasiPerUnit?: number | null }
type Owner = { id: string; name: string; role: string }

// ── Searchable product combobox ───────────────────────────────────────────────
function ProductCombobox({
  products, value, onChange, placeholder = 'Cari nama produk...',
}: {
  products: Product[]; value: string; onChange: (id: string, product: Product | null) => void; placeholder?: string
}) {
  const [query, setQuery]         = useState('')
  const [open, setOpen]           = useState(false)
  const [highlighted, setHL]      = useState(-1)
  const inputRef  = useRef<HTMLInputElement>(null)
  const listRef   = useRef<HTMLDivElement>(null)
  const wrapRef   = useRef<HTMLDivElement>(null)

  const selected = products.find(p => p.id === value)

  const filtered = query.length === 0
    ? products
    : products.filter(p => p.name.toLowerCase().includes(query.toLowerCase()))

  function selectItem(p: Product) {
    onChange(p.id, p)
    setQuery('')
    setOpen(false)
    setHL(-1)
  }

  function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    setQuery(e.target.value)
    setOpen(true)
    setHL(-1)
    if (e.target.value === '') { onChange('', null) }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (!open) { setOpen(true); return }
    if (e.key === 'ArrowDown') { setHL(h => Math.min(h + 1, filtered.length - 1)); e.preventDefault() }
    else if (e.key === 'ArrowUp') { setHL(h => Math.max(h - 1, 0)); e.preventDefault() }
    else if (e.key === 'Enter' && highlighted >= 0) { selectItem(filtered[highlighted]); e.preventDefault() }
    else if (e.key === 'Escape') { setOpen(false) }
  }

  // Close on outside click
  useEffect(() => {
    function handler(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  // Scroll highlighted item into view
  useEffect(() => {
    if (highlighted >= 0 && listRef.current) {
      const el = listRef.current.children[highlighted] as HTMLElement
      el?.scrollIntoView({ block: 'nearest' })
    }
  }, [highlighted])

  const displayVal = open ? query : (selected
    ? (selected.gramasiPerUnit && selected.unitGramasi
        ? `${selected.name} — ${selected.gramasiPerUnit}${selected.unitGramasi}/${selected.unit}`
        : `${selected.name} (${selected.unit})`)
    : query)

  return (
    <div ref={wrapRef} style={{ position: 'relative' }}>
      <input
        ref={inputRef}
        type="text"
        className="form-control"
        placeholder={placeholder}
        value={displayVal}
        onChange={handleInputChange}
        onFocus={() => setOpen(true)}
        onKeyDown={handleKeyDown}
        autoComplete="off"
      />
      {open && (
        <div ref={listRef} style={{
          position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0, zIndex: 200,
          background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)',
          boxShadow: 'var(--shadow-md)', maxHeight: 260, overflowY: 'auto',
        }}>
          {filtered.length === 0 ? (
            <div style={{ padding: '0.75rem 1rem', fontSize: '0.875rem', color: 'var(--text-muted)' }}>
              Tidak ada produk yang cocok.
            </div>
          ) : filtered.map((p, i) => (
            <div key={p.id}
              onMouseDown={() => selectItem(p)}
              onMouseEnter={() => setHL(i)}
              style={{
                padding: '0.5rem 1rem', cursor: 'pointer', fontSize: '0.875rem',
                background: i === highlighted ? 'var(--primary-light)' : 'transparent',
                color: i === highlighted ? 'var(--primary)' : 'var(--text-main)',
                fontWeight: p.id === value ? 500 : 400,
                display: 'flex', justifyContent: 'space-between', gap: '0.5rem', alignItems: 'center',
              }}
            >
              <span style={{ display: 'flex', flexDirection: 'column', gap: '0.125rem' }}>
                <span>{p.name}</span>
                {p.gramasiPerUnit && p.unitGramasi && (
                  <span className="num" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    {p.gramasiPerUnit}{p.unitGramasi}/{p.unit}
                  </span>
                )}
              </span>
              <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                {p.unit}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function SampleStockPage() {
  const [tab, setTab]       = useState<'balance' | 'add' | 'history'>('balance')
  const [balances, setBalances] = useState<Balance[]>([])
  const [ledger, setLedger]     = useState<LedgerRow[]>([])
  const [loading, setLoading]   = useState(true)
  const [error, setError]       = useState<string | null>(null)
  const [success, setSuccess]   = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  // Mode: 'existing' = pilih dari gudang utama | 'new' = buat SKU baru
  const [mode, setMode] = useState<'existing' | 'new'>('existing')

  // Existing product form
  const [selectedProduct, setSelectedProduct] = useState('')
  const [selectedProductObj, setSelectedProductObj] = useState<Product | null>(null)
  const [qty, setQty]     = useState('')
  const [notes, setNotes] = useState('')

  // New product form
  const [newName, setNewName]       = useState('')
  const [newUnit, setNewUnit]       = useState('PCS')
  const [newUnitGramasi, setNewUnitGramasi] = useState('')
  const [newGramasiPerUnit, setNewGramasiPerUnit] = useState('')
  const [newQty, setNewQty]         = useState('')
  const [newNotes, setNewNotes]     = useState('')

  // Opname state
  const [opnameData, setOpnameData] = useState<Record<string, { actual: string, notes: string }>>({})

  // Balance search filter
  const [balanceSearch, setBalanceSearch] = useState('')

  // Edit modal state
  const [editTarget, setEditTarget] = useState<Balance | null>(null)
  const [editName, setEditName] = useState('')
  const [editUnitGramasi, setEditUnitGramasi] = useState('')
  const [editGramasi, setEditGramasi] = useState('')
  const [editLoading, setEditLoading] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)

  // ADMIN: pilih Gudang Sampel milik SPV lain (hanya baca). Kosong = gudang sendiri.
  const [owners, setOwners] = useState<Owner[]>([])
  const [myId, setMyId] = useState<string | null>(null)
  const [ownerId, setOwnerId] = useState('')
  const viewingOther = ownerId !== '' && ownerId !== myId
  const fetchSeq = useRef(0)

  useEffect(() => {
    // Endpoint owners hanya untuk ADMIN; SPV mendapat 403 dan pemilih tidak ditampilkan
    fetch('/api/sample-stock?view=owners')
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (d) { setOwners(d.owners); setMyId(d.me) } })
      .catch(() => {})
  }, [])

  useEffect(() => {
    fetchAll()
    if (viewingOther && tab === 'add') setTab('balance')
  }, [ownerId])

  async function fetchAll() {
    const seq = ++fetchSeq.current
    setLoading(true)
    const q = ownerId ? `&userId=${encodeURIComponent(ownerId)}` : ''
    const [balRes, ledRes] = await Promise.all([
      fetch(`/api/sample-stock?view=balance${q}`),
      fetch(`/api/sample-stock?view=ledger${q}`),
    ])
    if (seq !== fetchSeq.current) return
    setBalances(balRes.ok ? await balRes.json() : [])
    setLedger(ledRes.ok ? await ledRes.json() : [])
    setLoading(false)
  }

  function resetForms() {
    setSelectedProduct(''); setSelectedProductObj(null)
    setQty(''); setNotes('')
    setNewName(''); setNewUnit('PCS')
    setNewUnitGramasi(''); setNewGramasiPerUnit(''); setNewQty(''); setNewNotes('')
  }

  function handleAdd(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null); setSuccess(null)
    const fd = new FormData(e.currentTarget)
    startTransition(async () => {
      const res = await addSampleStock(fd)
      if (res?.error) setError(res.error)
      else { setSuccess('Stok berhasil ditambahkan!'); resetForms(); fetchAll() }
    })
  }

  function openEditModal(b: Balance) {
    setEditTarget(b)
    setEditName(b.productName)
    setEditUnitGramasi('')
    setEditGramasi('')
    setEditError(null)
  }

  function closeEditModal() {
    setEditTarget(null)
    setEditError(null)
  }

  async function handleEditSave() {
    if (!editTarget) return
    if (!editName.trim()) { setEditError('Nama produk tidak boleh kosong.'); return }
    setEditLoading(true); setEditError(null)
    const gramasi = editGramasi ? parseFloat(editGramasi) : null
    const res = await editSampleProduct(
      editTarget.productId,
      editName,
      editUnitGramasi.trim() || null,
      gramasi,
    )
    setEditLoading(false)
    if (res?.error) { setEditError(res.error); return }
    closeEditModal()
    fetchAll()
  }

  async function handleRemove(b: Balance) {
    const label = `Nonaktifkan "${b.productName}" (saldo ${b.balance} ${b.unit})?\n\n` +
      'Saldo dinolkan sehingga produk tidak muncul lagi di daftar dan tidak bisa diminta AFA. ' +
      'Histori transaksi tetap tersimpan. Produk aktif kembali bila Anda menambah stoknya.'
    if (!confirm(label)) return
    startTransition(async () => {
      const res = await deactivateSampleProduct(b.productId)
      if (res?.error) alert(res.error)
      else fetchAll()
    })
  }

  function handleOpnameSubmit() {
    setError(null); setSuccess(null)
    const adjustments: { productId: string, difference: number, notes: string }[] = []
    
    for (const b of balances) {
      const data = opnameData[b.productId]
      if (data && data.actual !== '') {
        const actual = parseFloat(data.actual)
        if (!isNaN(actual) && actual !== b.balance) {
          adjustments.push({
            productId: b.productId,
            difference: actual - b.balance,
            notes: data.notes
          })
        }
      }
    }

    if (adjustments.length === 0) {
      setError('Tidak ada penyesuaian yang perlu disimpan.')
      return
    }

    const fd = new FormData()
    fd.append('adjustments', JSON.stringify(adjustments))
    startTransition(async () => {
      const res = await adjustSampleStock(fd)
      if (res?.error) setError(res.error)
      else { 
        setSuccess('Opname berhasil disimpan!')
        setOpnameData({})
        fetchAll()
      }
    })
  }

  const tdStyle = { padding: '0.625rem 1rem', borderBottom: '1px solid var(--border-light)', fontSize: '0.875rem', verticalAlign: 'middle', fontVariantNumeric: 'tabular-nums' as const }
  const thStyle: React.CSSProperties = { padding: '0.625rem 1rem', fontSize: '0.8rem', fontWeight: 500, color: 'var(--text-muted)', textAlign: 'left', borderBottom: '1px solid var(--border)', background: 'var(--surface-2)' }

  const UNITS = ['PCS', 'Btl', 'Bks', 'Box', 'Sak', 'gl', 'Pack', 'Rol', 'Kg', 'Lt']

  // Products for 'Pilih dari Katalog' — derived from sample warehouse balances
  const sampleCatalogProducts: Product[] = balances.map(b => ({
    id: b.productId,
    name: b.productName,
    unit: b.unit,
    unitGramasi: b.unitGramasi ?? null,
    gramasiPerUnit: b.gramasiPerUnit ?? null,
  }))

  // Filtered balances for search
  const filteredBalances = balanceSearch.trim()
    ? balances.filter(b => b.productName.toLowerCase().includes(balanceSearch.toLowerCase()) || (b.sku ?? '').toLowerCase().includes(balanceSearch.toLowerCase()))
    : balances

  return (
    <div>
      {/* Header */}
      <div className="back-header" style={{ marginBottom: '1.5rem' }}>
        <Link href="/dashboard/stock" style={{ color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}><ArrowLeft size={16} strokeWidth={1.75} className="icon-inline" />Kembali</Link>
        <div>
          <h2 style={{ margin: 0 }}>Gudang Sampel</h2>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.875rem', color: 'var(--text-muted)' }}>
            Stok sampel SPV — terpisah dari Gudang Utama (Accurate)
          </p>
        </div>
      </div>

      {owners.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
          <label htmlFor="sample-owner" style={{ fontSize: '0.875rem', fontWeight: 500 }}>Lihat gudang milik:</label>
          <select
            id="sample-owner"
            className="form-control"
            value={ownerId}
            onChange={e => setOwnerId(e.target.value)}
            style={{ maxWidth: 320 }}
          >
            <option value="">Gudang saya</option>
            {owners.filter(o => o.id !== myId).map(o => (
              <option key={o.id} value={o.id}>{o.name}{o.role !== 'SPV' ? ` (${o.role})` : ''}</option>
            ))}
          </select>
          {viewingOther && (
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Mode lihat saja — tambah, edit, hapus, dan opname hanya dari akun pemiliknya.</span>
          )}
        </div>
      )}

      {/* Tab Bar */}
      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem', borderBottom: '1px solid var(--border)', flexWrap: 'wrap' }}>
        {([['balance', 'Saldo Stok'], ['add', 'Tambah Stok Masuk'], ['history', 'Riwayat']] as const).filter(([key]) => !(viewingOther && key === 'add')).map(([key, label]) => (
          <button key={key} onClick={() => setTab(key)} style={{
            padding: '0.625rem 1rem', border: 'none', background: 'none', cursor: 'pointer',
            fontWeight: 500,
            color: tab === key ? 'var(--text-main)' : 'var(--text-muted)',
            borderBottom: tab === key ? '2px solid var(--primary)' : '2px solid transparent',
            fontSize: '0.875rem', marginBottom: '-1px', transition: 'var(--transition)',
            display: 'inline-flex', alignItems: 'center', gap: '0.5rem',
          }}>{key === 'balance' ? <Package size={16} strokeWidth={1.75} /> : key === 'add' ? <Plus size={16} strokeWidth={1.75} /> : <ClipboardList size={16} strokeWidth={1.75} />}{label}</button>
        ))}
      </div>

      {/* ── SALDO ── */}
      {tab === 'balance' && (
        <div className="table-card">
          {/* Search bar */}
          {balances.length > 0 && (
            <div style={{ padding: '0.75rem 1rem', borderBottom: '1px solid var(--border)' }}>
              <input
                type="text"
                className="form-control"
                placeholder="Cari nama produk atau kode SKU..."
                value={balanceSearch}
                onChange={e => setBalanceSearch(e.target.value)}
                style={{ maxWidth: 320 }}
              />
            </div>
          )}
          {loading ? (
            <p style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>Memuat...</p>
          ) : balances.length === 0 ? (
            <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-muted)' }}>
              <p style={{ marginBottom: '0.5rem', display: 'flex', justifyContent: 'center' }}><Inbox size={28} strokeWidth={1.5} /></p>
              <p>Belum ada stok di Gudang Sampel.</p>
              {!viewingOther && <button onClick={() => setTab('add')} className="btn btn-primary" style={{ marginTop: '1rem' }}><Plus size={16} strokeWidth={1.75} className="icon-inline" />Tambah Stok Masuk</button>}
            </div>
          ) : filteredBalances.length === 0 ? (
            <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.875rem' }}>
              Tidak ada produk yang cocok dengan “{balanceSearch}”
            </div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  {['Produk', 'Kode SKU', 'Saldo Stok', 'Satuan', ...(viewingOther ? [] : ['Aksi'])].map(h => <th key={h} style={{ ...thStyle, textAlign: h === 'Aksi' ? 'center' : 'left' }}>{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {filteredBalances.map(b => (
                  <tr key={b.productId}
                    onMouseEnter={e => (e.currentTarget.style.background = 'var(--surface-hover)')}
                    onMouseLeave={e => (e.currentTarget.style.background = '')}
                  >
                    <td style={{ ...tdStyle, fontWeight: 500, color: 'var(--text-main)' }}>
                      {b.productName}
                      {b.gramasiPerUnit && b.unitGramasi && (
                        <div className="num" style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 400, marginTop: '0.125rem' }}>
                          {b.gramasiPerUnit}{b.unitGramasi} / {b.unit}
                        </div>
                      )}
                    </td>
                    <td style={{ ...tdStyle, fontFamily: 'var(--font-mono-stack)', fontSize: '0.8rem', color: b.sku ? 'var(--text-main)' : 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {b.sku || '-'}
                    </td>
                    <td style={tdStyle}>
                      {b.gramasiPerUnit && b.unitGramasi && b.balance > 0 ? (
                        <>
                          <span className="num" style={{ fontSize: '1rem', fontWeight: 600, color: b.balance <= 0 ? 'var(--danger)' : 'var(--text-main)' }}>
                            {(b.balance * b.gramasiPerUnit).toLocaleString('id-ID')}
                          </span>
                          <span className="unit">
                            {b.unitGramasi}
                          </span>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                            = <span className="num">{b.balance}</span><span className="unit">{b.unit}</span> total
                          </div>
                        </>
                      ) : (
                        <span className="num" style={{ fontSize: '1rem', fontWeight: 600, color: b.balance <= 0 ? 'var(--danger)' : 'var(--text-main)' }}>
                          {b.balance}
                        </span>
                      )}
                    </td>
                    <td style={{ ...tdStyle, color: 'var(--text-muted)' }}><span className="mono" style={{ fontSize: '0.85em' }}>{b.unit}</span></td>
                    {!viewingOther && <td style={{ ...tdStyle, textAlign: 'center' }}>
                      <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center' }}>
                        <button
                          onClick={() => openEditModal(b)}
                          title="Edit nama / satuan isi produk"
                          style={{
                            background: 'var(--surface)', color: 'var(--text-main)', border: '1px solid var(--border)',
                            borderRadius: 'var(--radius-sm)', padding: '0.25rem 0.75rem', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 500,
                            display: 'inline-flex', alignItems: 'center', gap: '0.375rem',
                          }}
                        >
                          <Pencil size={14} strokeWidth={1.75} />Edit
                        </button>
                        <button
                          onClick={() => handleRemove(b)}
                          disabled={isPending}
                          title="Nonaktifkan: saldo dinolkan, histori tetap tersimpan"
                          style={{
                            background: 'var(--surface)', color: 'var(--danger)', border: '1px solid var(--border)',
                            borderRadius: 'var(--radius-sm)', padding: '0.25rem 0.75rem', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 500,
                            display: 'inline-flex', alignItems: 'center', gap: '0.375rem',
                          }}
                        >
                          <Ban size={14} strokeWidth={1.75} />Nonaktifkan
                        </button>
                      </div>
                    </td>}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* ── TAMBAH STOK ── */}
      {tab === 'add' && (
        <div className="card" style={{ maxWidth: 560 }}>
          <h3 style={{ marginBottom: '0.5rem' }}>Input Stok Masuk Gudang Sampel</h3>

          {/* Mode Toggle */}
          <div style={{ display: 'flex', gap: '0', marginBottom: '1.5rem', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', overflow: 'hidden' }}>
            <button
              type="button"
              onClick={() => { setMode('existing'); resetForms() }}
              style={{
                flex: 1, padding: '0.5rem', border: 'none', cursor: 'pointer', fontSize: '0.875rem', fontWeight: 500, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem',
                background: mode === 'existing' ? 'var(--primary)' : 'transparent',
                color: mode === 'existing' ? '#fff' : 'var(--text-muted)',
                transition: 'var(--transition)',
              }}
            >
              <ClipboardList size={16} strokeWidth={1.75} />Pilih dari Katalog
            </button>
            <button
              type="button"
              onClick={() => { setMode('new'); resetForms() }}
              style={{
                flex: 1, padding: '0.5rem', border: 'none', cursor: 'pointer', fontSize: '0.875rem', fontWeight: 500, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem',
                background: mode === 'new' ? 'var(--primary)' : 'transparent',
                color: mode === 'new' ? '#fff' : 'var(--text-muted)',
                transition: 'var(--transition)',
              }}
            >
              <Plus size={16} strokeWidth={1.75} />Buat SKU Baru
            </button>
          </div>

          {error   && <div className="alert alert-danger"   style={{ marginBottom: '1rem' }}>{error}</div>}
          {success && <div className="alert alert-success" style={{ marginBottom: '1rem' }}>{success}</div>}

          {/* ── Form: Produk Existing ── */}
          {mode === 'existing' && (
            <form onSubmit={handleAdd}>
              <input type="hidden" name="mode" value="existing" />

              <div className="form-group" style={{ marginBottom: '1rem' }}>
                <label className="form-label">Produk <span style={{ color: 'var(--danger)' }}>*</span></label>
                <input type="hidden" name="productId" value={selectedProduct} />
                <ProductCombobox
                  products={sampleCatalogProducts}
                  value={selectedProduct}
                  onChange={(id, p) => { setSelectedProduct(id); setSelectedProductObj(p) }}
                  placeholder="Cari nama produk di gudang sampel..."
                />
                {selectedProduct === '' && <small style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Ketik minimal 1 karakter untuk mencari</small>}
              </div>

              <div className="form-group" style={{ marginBottom: '1rem' }}>
                <label className="form-label">Jumlah <span style={{ color: 'var(--danger)' }}>*</span></label>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                  <input type="number" min="1" step="1" name="quantity" className="form-control"
                    placeholder="0" value={qty} onChange={e => setQty(e.target.value)} required style={{ flex: 1 }} />
                  {selectedProductObj && (
                    <span className="mono" style={{ whiteSpace: 'nowrap', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                      {selectedProductObj.unit}
                    </span>
                  )}
                </div>
              </div>

              <div className="form-group" style={{ marginBottom: '1.25rem' }}>
                <label className="form-label">Catatan</label>
                <input type="text" name="notes" className="form-control"
                  placeholder="Sumber stok, batch, dll."
                  value={notes} onChange={e => setNotes(e.target.value)} />
              </div>

              <button type="submit" disabled={isPending || !selectedProduct} className="btn btn-primary" style={{ width: '100%' }}>
                {isPending ? 'Menyimpan...' : <><Check size={16} strokeWidth={1.75} className="icon-inline" />Simpan Stok Masuk</>}
              </button>
            </form>
          )}

          {/* ── Form: Produk Baru (SKU baru) ── */}
          {mode === 'new' && (
            <form onSubmit={handleAdd}>
              <input type="hidden" name="mode" value="new" />
              <input type="hidden" name="newUnit" value="PCS" />
              <div style={{ background: 'var(--surface-2)', borderRadius: 'var(--radius-sm)', padding: '0.75rem 1rem', marginBottom: '1.25rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                SKU baru akan otomatis terdaftar di database produk dan langsung masuk ke Gudang Sampel. Satuan kemasan: <strong>PCS</strong>.
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '0.75rem' }}>
                <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                  <label className="form-label">Nama Produk <span style={{ color: 'var(--danger)' }}>*</span></label>
                  <input type="text" name="newName" className="form-control"
                    placeholder="Contoh: Furadan Gold 60kg" value={newName} onChange={e => setNewName(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label className="form-label">Satuan Isi (opsional)</label>
                  <select name="newUnitGramasi" className="form-control"
                    value={newUnitGramasi} onChange={e => setNewUnitGramasi(e.target.value)}>
                    <option value="">-- Tidak ada --</option>
                    <option value="ml">ml</option>
                    <option value="gr">gr</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Isi per Kemasan</label>
                  <input type="number" name="newGramasiPerUnit" className="form-control"
                    placeholder="Contoh: 500" min="0" step="any"
                    value={newGramasiPerUnit} onChange={e => setNewGramasiPerUnit(e.target.value)} />
                </div>
              </div>

              <div style={{ borderTop: '1px solid var(--border)', paddingTop: '0.75rem', marginBottom: '0.75rem' }}>
                <div className="form-group" style={{ marginBottom: '0.75rem' }}>
                  <label className="form-label">Jumlah Stok Masuk <span style={{ color: 'var(--danger)' }}>*</span></label>
                  <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                    <input type="number" min="1" step="1" name="quantity" className="form-control"
                      placeholder="0" value={newQty} onChange={e => setNewQty(e.target.value)} required style={{ flex: 1 }} />
                    {(newUnit) && (
                      <span className="mono" style={{ whiteSpace: 'nowrap', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                        {newUnit}
                      </span>
                    )}
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Catatan</label>
                  <input type="text" name="notes" className="form-control"
                    placeholder="Sumber stok, batch, dll." value={newNotes} onChange={e => setNewNotes(e.target.value)} />
                </div>
              </div>

              <button type="submit" disabled={isPending || !newName.trim()} className="btn btn-primary" style={{ width: '100%' }}>
                {isPending ? 'Menyimpan...' : 'Buat SKU & Tambah Stok'}
              </button>
            </form>
          )}
        </div>
      )}

      {/* ── OPNAME (PENYESUAIAN STOK) ── */}
      {tab === 'opname' && (
        <div className="table-card">
          <div style={{ padding: '1rem', borderBottom: '1px solid var(--border)', background: 'var(--surface-2)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '1rem' }}>Penyesuaian / Opname Stok Sampel</h3>
              <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)' }}>Input stok aktual barang di gudang. Sistem akan otomatis melakukan adjustment jika ada selisih tanpa perlu approval.</p>
            </div>
            <button onClick={handleOpnameSubmit} disabled={isPending} className="btn btn-primary">
              {isPending ? 'Menyimpan...' : <><Check size={16} strokeWidth={1.75} className="icon-inline" />Simpan Semua Penyesuaian</>}
            </button>
          </div>

          {error   && <div className="alert alert-danger"   style={{ margin: '1rem' }}>{error}</div>}
          {success && <div className="alert alert-success" style={{ margin: '1rem' }}>{success}</div>}

          {loading ? (
            <p style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>Memuat...</p>
          ) : balances.length === 0 ? (
            <p style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>Belum ada stok di Gudang Sampel.</p>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  {['Produk', 'Sistem', 'Aktual', 'Selisih', 'Catatan'].map(h => <th key={h} style={thStyle}>{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {balances.map(b => {
                  const data = opnameData[b.productId] || { actual: '', notes: '' }
                  const actual = parseFloat(data.actual)
                  const diff = !data.actual || isNaN(actual) ? 0 : actual - b.balance
                  const statusColor = diff === 0 ? 'var(--text-muted)' : (diff > 0 ? 'var(--success)' : 'var(--danger)')

                  return (
                    <tr key={b.productId} style={{ background: diff !== 0 ? 'var(--surface-hover)' : 'var(--surface)' }}>
                      <td style={{ ...tdStyle, fontWeight: 500, color: 'var(--text-main)' }}>{b.productName}</td>
                      <td style={{ ...tdStyle, fontSize: '1rem', fontWeight: 600 }}>
                        <span className="num">{b.balance}</span><span className="unit">{b.unit}</span>
                      </td>
                      <td style={{ ...tdStyle, width: '160px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <input type="number" step="any" min="0" placeholder={b.balance.toString()} 
                            className="form-control" style={{ width: '80px', padding: '0.375rem 0.5rem' }} 
                            value={data.actual}
                            onChange={e => setOpnameData({ ...opnameData, [b.productId]: { ...data, actual: e.target.value } })}
                          />
                          <span className="unit" style={{ marginLeft: 0 }}>{b.unit}</span>
                        </div>
                      </td>
                      <td className="num" style={{ ...tdStyle, color: statusColor, fontWeight: 600, fontSize: '0.875rem' }}>
                        {diff > 0 ? `+${diff}` : diff}
                      </td>
                      <td style={{ ...tdStyle, width: '25%' }}>
                        <input type="text" placeholder="opsional"
                          className="form-control" style={{ width: '100%', padding: '0.375rem 0.5rem' }}
                          value={data.notes}
                          onChange={e => setOpnameData({ ...opnameData, [b.productId]: { ...data, notes: e.target.value } })}
                        />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* ── RIWAYAT ── */}
      {tab === 'history' && (
        <div className="table-card">
          {loading ? (
            <p style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>Memuat...</p>
          ) : ledger.length === 0 ? (
            <p style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>Belum ada riwayat transaksi sampel.</p>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  {['Tanggal', 'Kode SKU', 'Produk', 'Jenis', 'Stok Awal', 'Jumlah', 'Stok Akhir', 'Catatan'].map(h => (
                    <th key={h} style={thStyle}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ledger.map(row => {
                  const isOut = row.quantity < 0
                  const unit  = row.product.unit

                  // Tentukan label jenis transaksi berdasarkan transactionType
                  let labelText = ''
                  let labelBg   = ''
                  let labelColor = ''
                  if (row.transactionType === 'SAMPLE_IN') {
                    labelText = 'Stok Masuk'; labelBg = 'var(--success-bg)'; labelColor = 'var(--success)'
                  } else if (row.transactionType === 'SAMPLE_OUT') {
                    labelText = 'Keluar ke AFA'; labelBg = 'var(--danger-bg)'; labelColor = 'var(--danger)'
                  } else if (row.transactionType === 'OPNAME_PLUS') {
                    labelText = 'Opname (+)'; labelBg = 'var(--info-bg)'; labelColor = 'var(--info)'
                  } else if (row.transactionType === 'OPNAME_MINUS') {
                    labelText = 'Opname (-)'; labelBg = 'var(--warning-bg)'; labelColor = 'var(--warning)'
                  } else if (row.transactionType === 'SAMPLE_VOID') {
                    labelText = 'Dinonaktifkan'; labelBg = 'var(--surface-2)'; labelColor = 'var(--text-secondary)'
                  } else {
                    labelText = row.transactionType; labelBg = 'var(--surface-2)'; labelColor = 'var(--text-secondary)'
                  }
                  return (
                    <tr key={row.id}
                      onMouseEnter={e => (e.currentTarget.style.background = 'var(--surface-hover)')} onMouseLeave={e => (e.currentTarget.style.background = '')}
                    >
                      <td style={{ ...tdStyle, whiteSpace: 'nowrap', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                        {new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(row.createdAt))}
                      </td>
                      <td style={{ ...tdStyle, whiteSpace: 'nowrap', fontSize: '0.8rem', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono-stack)' }}>{row.product.code || '-'}</td>
                      <td style={{ ...tdStyle, fontWeight: 500, color: 'var(--text-main)' }}>{row.product.name}</td>
                      <td style={tdStyle}>
                        <span style={{
                          padding: '0.125rem 0.5rem', borderRadius: 'var(--radius-xs)', fontSize: '0.75rem', fontWeight: 500,
                          background: labelBg, color: labelColor, whiteSpace: 'nowrap',
                        }}>
                          {labelText}
                        </span>
                      </td>
                      <td style={{ ...tdStyle, fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <span className="num">{row.stockBefore}</span><span className="unit">{unit}</span>
                      </td>
                      <td style={tdStyle}>
                        <span style={{ color: isOut ? 'var(--danger)' : 'var(--success)', fontWeight: 600, whiteSpace: 'nowrap' }}>
                          <span className="num">{isOut ? '' : '+'}{row.quantity}</span><span className="unit">{unit}</span>
                        </span>
                      </td>
                      <td style={{ ...tdStyle, fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-main)', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <span className="num">{row.stockAfter}</span><span className="unit">{unit}</span>
                      </td>
                      <td style={{ ...tdStyle, color: 'var(--text-muted)', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {row.notes || '-'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* ── EDIT MODAL ── */}
      {editTarget && (
        <div
          style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center',
            justifyContent: 'center', zIndex: 9999, padding: '1rem',
          }}
          onClick={closeEditModal}
        >
          <div
            className="card"
            style={{ width: '100%', maxWidth: 480, padding: '1.75rem', position: 'relative' }}
            onClick={e => e.stopPropagation()}
          >
            <h3 style={{ margin: '0 0 0.25rem', fontSize: '1.1rem', fontWeight: 600 }}>
              Edit Produk Sampel
            </h3>
            <p style={{ margin: '0 0 1.25rem', fontSize: '0.875rem', color: 'var(--text-muted)' }}>
              Satuan kemasan: <strong style={{ fontWeight: 500 }}>{editTarget.unit}</strong> &nbsp;|&nbsp; Saldo: <strong className="num" style={{ fontWeight: 500 }}>{editTarget.balance}</strong>
            </p>

            {editError && (
              <div style={{ marginBottom: '1rem', padding: '0.625rem 0.875rem', background: 'var(--danger-bg)', color: 'var(--danger)', borderRadius: 'var(--radius-sm)', fontSize: '0.875rem' }}>
                {editError}
              </div>
            )}

            <div className="form-group" style={{ marginBottom: '1rem' }}>
              <label className="form-label">Nama Produk <span style={{ color: 'var(--danger)' }}>*</span></label>
              <input
                type="text"
                className="form-control"
                value={editName}
                onChange={e => setEditName(e.target.value)}
                placeholder="Nama produk"
                autoFocus
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1.5rem' }}>
              <div className="form-group">
                <label className="form-label">Satuan Isi (opsional)</label>
                <select
                  className="form-control"
                  value={editUnitGramasi}
                  onChange={e => setEditUnitGramasi(e.target.value)}
                >
                  <option value="">-- Tidak ada --</option>
                  <option value="ml">ml</option>
                  <option value="gr">gr</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Isi per Kemasan</label>
                <input
                  type="number"
                  className="form-control"
                  value={editGramasi}
                  onChange={e => setEditGramasi(e.target.value)}
                  placeholder="Contoh: 500"
                  min="0"
                  step="any"
                />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button onClick={closeEditModal} className="btn btn-outline" style={{ padding: '0.5rem 1.25rem', fontSize: '0.875rem' }}>
                Batal
              </button>
              <button
                onClick={handleEditSave}
                disabled={editLoading}
                className="btn btn-primary"
                style={{ padding: '0.5rem 1.5rem', fontSize: '0.875rem' }}
              >
                {editLoading ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
