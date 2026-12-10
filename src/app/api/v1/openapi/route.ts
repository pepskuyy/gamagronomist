import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

const spec = {
  openapi: '3.0.3',
  info: {
    title: 'Agrolens Open API',
    description: 'Read-only API untuk data aktivitas lapangan Agrolens. Akses endpoint ini menggunakan API key yang digenerate oleh admin.',
    version: '1.0.0',
    contact: {
      name: 'Agrolens Admin',
      email: 'project.gamaagrosejati@gmail.com'
    }
  },
  servers: [{ url: '/api/v1', description: 'Agrolens Open API v1' }],
  components: {
    securitySchemes: {
      ApiKeyBearer: {
        type: 'http',
        scheme: 'bearer',
        description: 'API key dalam format Bearer token'
      },
      ApiKeyHeader: {
        type: 'apiKey',
        in: 'header',
        name: 'x-api-key',
        description: 'API key via header x-api-key'
      }
    },
    parameters: {
      from: { name: 'from', in: 'query', schema: { type: 'string', format: 'date' }, description: 'Filter tanggal mulai (YYYY-MM-DD)' },
      to:   { name: 'to',   in: 'query', schema: { type: 'string', format: 'date' }, description: 'Filter tanggal akhir (YYYY-MM-DD)' },
      sales: { name: 'sales', in: 'query', schema: { type: 'string' }, description: 'Filter nama pelaksana (pencarian parsial)' },
      limit: { name: 'limit', in: 'query', schema: { type: 'integer', default: 50, maximum: 200 }, description: 'Jumlah data per halaman (maks 200)' },
      page:  { name: 'page',  in: 'query', schema: { type: 'integer', default: 1 }, description: 'Nomor halaman (1-indexed)' },
    }
  },
  security: [{ ApiKeyBearer: [] }, { ApiKeyHeader: [] }],
  paths: {
    '/demoplot': {
      get: {
        summary: 'Daftar Demo Plot (termasuk koordinat GPS)',
        description: 'Daftar sesi demo plot lapangan beserta rincian produk. Setiap baris memiliki latitude & longitude di level atas (dapat bernilai null bila belum diisi). ' +
          'Satuan pemakaian: `details[].actualUsage` dalam satuan `details[].usage_unit` (ml/gr untuk produk bergramasi, selain itu satuan kemasan). ' +
          '`details[].product.unit` adalah satuan KEMASAN (PCS/Btl/...), bukan satuan actualUsage. Kemasan = actualUsage ÷ product.gramasiPerUnit bila product.unitGramasi terisi.',
        parameters: [
          { $ref: '#/components/parameters/from' },
          { $ref: '#/components/parameters/to' },
          { $ref: '#/components/parameters/sales' },
          { name: 'area', in: 'query', schema: { type: 'string' }, description: 'Filter area/desa (pencarian parsial)' },
          { name: 'status', in: 'query', schema: { type: 'string' }, description: 'Status pengajuan: SUBMITTED, APPROVED, REJECTED, DEMO_PLOT_SELESAI' },
          { name: 'has_coords', in: 'query', schema: { type: 'string', enum: ['1'] }, description: 'Set "1" untuk hanya mengembalikan demo plot yang memiliki latitude & longitude' },
          { $ref: '#/components/parameters/limit' },
          { $ref: '#/components/parameters/page' },
        ],
        responses: {
          '200': { description: 'OK' },
          '401': { description: 'Unauthorized — API key tidak valid atau tidak disertakan' },
          '429': { description: 'Too Many Requests — rate limit 300 req/menit terlampaui' }
        }
      }
    },
    '/spot-demplot': {
      get: {
        summary: 'Spot Demplot & Pengamatan',
        description: 'Data spot demplot, pengamatan gulma/lahan, dan produk yang digunakan. ' +
          'Satuan pemakaian: `details[].usage` dalam satuan `details[].usage_unit` (ml/gr untuk produk bergramasi, selain itu satuan kemasan). ' +
          '`details[].product.unit` adalah satuan KEMASAN, bukan satuan usage.',
        parameters: [
          { $ref: '#/components/parameters/from' },
          { $ref: '#/components/parameters/to' },
          { $ref: '#/components/parameters/sales' },
          { name: 'desa', in: 'query', schema: { type: 'string' }, description: 'Filter nama desa' },
          { name: 'kecamatan', in: 'query', schema: { type: 'string' }, description: 'Filter nama kecamatan' },
          { $ref: '#/components/parameters/limit' },
          { $ref: '#/components/parameters/page' },
        ],
        responses: {
          '200': { description: 'OK' },
          '401': { description: 'Unauthorized' },
          '429': { description: 'Too Many Requests' }
        }
      }
    },
    '/farmer-gathering': {
      get: {
        summary: 'Farmer Gathering / Temu Kelompok Tani',
        description: 'Data pertemuan tani, pemimpin kelompok, biaya pelaksanaan, dan foto dokumentasi.',
        parameters: [
          { $ref: '#/components/parameters/from' },
          { $ref: '#/components/parameters/to' },
          { $ref: '#/components/parameters/sales' },
          { name: 'district', in: 'query', schema: { type: 'string' }, description: 'Filter kecamatan/kabupaten' },
          { $ref: '#/components/parameters/limit' },
          { $ref: '#/components/parameters/page' },
        ],
        responses: {
          '200': { description: 'OK' },
          '401': { description: 'Unauthorized' },
          '429': { description: 'Too Many Requests' }
        }
      }
    },
    '/customer-behavior': {
      get: {
        summary: 'Customer Behavior (Riset Perilaku Petani)',
        description: 'Data riset perilaku petani: komoditas, preferensi produk, tempat beli, dan kendala.',
        parameters: [
          { $ref: '#/components/parameters/from' },
          { $ref: '#/components/parameters/to' },
          { $ref: '#/components/parameters/sales' },
          { name: 'commodity', in: 'query', schema: { type: 'string' }, description: 'Filter komoditas (pencarian parsial)' },
          { name: 'district', in: 'query', schema: { type: 'string' }, description: 'Filter kecamatan' },
          { $ref: '#/components/parameters/limit' },
          { $ref: '#/components/parameters/page' },
        ],
        responses: {
          '200': { description: 'OK' },
          '401': { description: 'Unauthorized' },
          '429': { description: 'Too Many Requests' }
        }
      }
    },
    '/visit-kios': {
      get: {
        summary: 'Kunjungan Kios / Toko Pertanian',
        description: 'Laporan kunjungan tim lapangan ke kios pertanian, hasil kunjungan, dan foto dokumentasi.',
        parameters: [
          { $ref: '#/components/parameters/from' },
          { $ref: '#/components/parameters/to' },
          { $ref: '#/components/parameters/sales' },
          { name: 'kios', in: 'query', schema: { type: 'string' }, description: 'Filter nama kios' },
          { $ref: '#/components/parameters/limit' },
          { $ref: '#/components/parameters/page' },
        ],
        responses: {
          '200': { description: 'OK' },
          '401': { description: 'Unauthorized' },
          '429': { description: 'Too Many Requests' }
        }
      }
    },
    '/visit-company': {
      get: {
        summary: 'Kunjungan Perusahaan / Perkebunan',
        description: 'Laporan kunjungan ke perusahaan: PIC, luas lahan, komoditas, dan syarat pembayaran.',
        parameters: [
          { $ref: '#/components/parameters/from' },
          { $ref: '#/components/parameters/to' },
          { $ref: '#/components/parameters/sales' },
          { name: 'company', in: 'query', schema: { type: 'string' }, description: 'Filter nama perusahaan' },
          { $ref: '#/components/parameters/limit' },
          { $ref: '#/components/parameters/page' },
        ],
        responses: {
          '200': { description: 'OK' },
          '401': { description: 'Unauthorized' },
          '429': { description: 'Too Many Requests' }
        }
      }
    },
    '/content-video': {
      get: {
        summary: 'Konten Video',
        description: 'Data aktivitas pembuatan video konten: tema, produk yang ditampilkan, dan foto/thumbnail.',
        parameters: [
          { $ref: '#/components/parameters/from' },
          { $ref: '#/components/parameters/to' },
          { $ref: '#/components/parameters/sales' },
          { name: 'theme', in: 'query', schema: { type: 'string' }, description: 'Filter tema video' },
          { $ref: '#/components/parameters/limit' },
          { $ref: '#/components/parameters/page' },
        ],
        responses: {
          '200': { description: 'OK' },
          '401': { description: 'Unauthorized' },
          '429': { description: 'Too Many Requests' }
        }
      }
    },
    '/demoplot-impact': {
      get: {
        summary: 'Analitik Dampak Demplot',
        description: 'Angka sama dengan halaman Analitik Demplot. Tanpa `id`: daftar demplot + ringkasan dampak & penetrasi (toko terdampak ÷ toko dalam radius) dan `top_products`. ' +
          'Dengan `id`: detail dampak satu demplot (toko dalam radius, penjualan sebelum/sesudah). Tidak berhalaman.',
        parameters: [
          { name: 'id', in: 'query', schema: { type: 'string' }, description: 'ID demplot untuk detail dampak satu demplot' },
          { $ref: '#/components/parameters/from' },
          { $ref: '#/components/parameters/to' },
          { name: 'radius_km', in: 'query', schema: { type: 'number' }, description: 'Radius coverage toko (km). Default: pengaturan admin (2,5 km), rentang 0,5–20' },
        ],
        responses: {
          '200': { description: 'OK' },
          '401': { description: 'Unauthorized' },
          '404': { description: 'Demplot tidak ditemukan atau tanpa koordinat GPS (mode id)' },
          '429': { description: 'Too Many Requests' }
        }
      }
    },
    '/stores-without-demoplot': {
      get: {
        summary: 'Toko Pembeli Produk Tanpa Demplot di Sekitarnya',
        description: 'Toko yang membeli suatu produk (produk apa pun, tidak harus produk fokus) dalam `days` hari terakhir dan tidak punya demplot maupun spot demplot dalam `radius_km` dari toko. ' +
          'Wajib salah satu: `product_code` (kode barang Accurate, cocok persis; diutamakan bila keduanya diisi) atau `product` (nama, pencocokan longgar seperti Analitik Demplot — bisa ikut menangkap varian kemasan). ' +
          'Toko tanpa koordinat GPS tidak bisa dihitung dan hanya dilaporkan jumlahnya di `meta.buying_stores_without_coordinates`. Diurutkan dari omset terbesar.',
        parameters: [
          { name: 'product_code', in: 'query', schema: { type: 'string' }, description: 'Kode barang Accurate (item_no), cocok persis' },
          { name: 'product', in: 'query', schema: { type: 'string' }, description: 'Nama produk, pencocokan longgar' },
          { name: 'days', in: 'query', schema: { type: 'integer', default: 90, maximum: 365 }, description: 'Jendela pembelian (hari ke belakang)' },
          { name: 'radius_km', in: 'query', schema: { type: 'number' }, description: 'Radius dari toko (km). Default: pengaturan admin (2,5 km), rentang 0,5–20' },
          { name: 'demoplot_days', in: 'query', schema: { type: 'integer', maximum: 3650 }, description: 'Hanya hitung demplot dalam N hari terakhir. Kosong = semua demplot yang pernah ada' },
          { $ref: '#/components/parameters/limit' },
          { $ref: '#/components/parameters/page' },
        ],
        responses: {
          '200': { description: 'OK' },
          '400': { description: 'product_code dan product kosong' },
          '401': { description: 'Unauthorized' },
          '429': { description: 'Too Many Requests' }
        }
      }
    },
    '/demoplot-opportunities': {
      get: {
        summary: 'Rekomendasi Zona Demplot',
        description: 'Zona peluang demplot baru untuk produk pengembangan aktif, sama dengan tab Peluang di Analitik Demplot.',
        parameters: [
          { name: 'region', in: 'query', schema: { type: 'string' }, description: 'Filter region' },
          { name: 'city', in: 'query', schema: { type: 'string' }, description: 'Filter kota/kabupaten' },
          { name: 'salesman', in: 'query', schema: { type: 'string' }, description: 'Filter salesman' },
          { name: 'product', in: 'query', schema: { type: 'string' }, description: 'Filter nama produk pengembangan' },
          { name: 'days', in: 'query', schema: { type: 'integer', default: 90, maximum: 365 }, description: 'Jendela data penjualan (hari)' },
        ],
        responses: {
          '200': { description: 'OK' },
          '401': { description: 'Unauthorized' },
          '429': { description: 'Too Many Requests' }
        }
      }
    }
  }
}

export async function GET() {
  return NextResponse.json(spec, {
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
    }
  })
}
