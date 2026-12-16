// src/services/promotionService.js
import axios from 'axios'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL

// Validate environment variable
if (!API_BASE_URL) {
  console.error('[promotionService] Missing API_BASE_URL in environment variables')
}

/**
 * Centralized safe request handler
 */
async function safeRequest(promise) {
  try {
    const response = await promise
    return response.data
  } catch (err) {
    // Handle duplicate key error (Mongo specific)
    if (err.response?.data?.message?.includes('E11000')) {
      throw new Error('A promotion with this code already exists.')
    }

    throw err
  }
}

// Add global Axios interceptor (optional but helpful for debugging)
axios.interceptors.response.use(
  (res) => res,
  (err) => {
    return Promise.reject(err)
  },
)

/**
 * 1. Create Promotion
 */
export async function createPromotion(data) {
  console.log('[createPromotion] Payload:', JSON.stringify(data, null, 2))
  return safeRequest(axios.post(`${API_BASE_URL}/promotions`, data))
}

/**
 * 2. Update Promotion
 */
export async function updatePromotion(promotionId, data) {
  return safeRequest(axios.patch(`${API_BASE_URL}/promotions/${promotionId}`, data))
}

/**
 * 3. Delete Promotion
 */
export async function deletePromotion(id) {
  return safeRequest(
    axios.delete(`${API_BASE_URL}/promotions`, {
      params: { id },
    }),
  )
}

/**
 * 4. Get Promotions by Outlet
 */
export async function getPromotionsByOutlet(outletId) {
  return safeRequest(
    axios.get(`${API_BASE_URL}/promotions`, {
      params: { outletId },
    }),
  )
}

/**
 * 5. Get Promotion by ID
 */
export async function getPromotionById(id) {
  return safeRequest(axios.get(`${API_BASE_URL}/promotions/${id}`))
}

/**
 * 6. Validate Promotion Code
 */
export async function validatePromotion(data) {
  return safeRequest(axios.post(`${API_BASE_URL}/promotions/validate`, data))
}

/**
 * 7. Generate additional codes for a MULTI promotion
 *    Sequence: { startFrom, endAt, codePrefix }
 *    Random:   { codeGeneration: 'RANDOM', quantity, codeLength, codePrefix }
 */
export async function generatePromotionCodes(promotionId, payload) {
  return safeRequest(axios.post(`${API_BASE_URL}/promotions/${promotionId}/codes`, payload))
}

/**
 * 8. Code cards (PDF): what the download box needs — item names, code counts, logo state
 */
export async function getPromotionCodeCardsInfo(promotionId) {
  return safeRequest(axios.get(`${API_BASE_URL}/promotions/${promotionId}/code-cards`))
}

/**
 * 9. Code cards (PDF): the file itself, as a Blob
 */
export async function downloadPromotionCodeCards(promotionId, { itemName, unusedOnly, codeStyle = 'qr' }) {
  try {
    const res = await axios.get(`${API_BASE_URL}/promotions/${promotionId}/code-cards/pdf`, {
      params: { itemName, unusedOnly, codeStyle },
      responseType: 'blob',
    })
    return res.data
  } catch (err) {
    // A refused request comes back as a Blob too: read its { message }.
    const data = err?.response?.data
    if (data instanceof Blob) {
      try {
        const parsed = JSON.parse(await data.text())
        if (parsed?.message) throw new Error(parsed.message)
      } catch (inner) {
        if (inner instanceof Error && inner.message && !(inner instanceof SyntaxError)) throw inner
      }
    }
    throw err
  }
}

/**
 * 10. Code labels: the first code's label as a picture, at the label size and resolution typed
 */
export async function previewPromotionCodeLabel(promotionId, { itemName, unusedOnly, widthMm, heightMm, gapMm, dpi }) {
  return safeRequest(
    axios.get(`${API_BASE_URL}/promotions/${promotionId}/code-cards/label`, {
      params: { itemName, unusedOnly, widthMm, heightMm, gapMm, dpi },
    }),
  )
}

/**
 * 11. Code labels: print the codes on the label printer at printerIp (our server sends them; test = the first only)
 */
export async function printPromotionCodeLabels(promotionId, body) {
  return safeRequest(axios.post(`${API_BASE_URL}/promotions/${promotionId}/code-cards/print`, body))
}

/**
 * 12. Gift vouchers (PDF), as a Blob: one A5 page per code (format 'a5'), or one 80 mm wide receipt slip per page (format 'slip')
 *     params: { format, itemName, sku, message, brand, unusedOnly } + { tagline, website } (A5 footer) or { store } (slip)
 */
export async function downloadPromotionVoucher(promotionId, params) {
  try {
    const res = await axios.get(`${API_BASE_URL}/promotions/${promotionId}/code-cards/voucher`, {
      params,
      responseType: 'blob',
    })
    return res.data
  } catch (err) {
    // A refused request comes back as a Blob too: read its { message }.
    const data = err?.response?.data
    if (data instanceof Blob) {
      try {
        const parsed = JSON.parse(await data.text())
        if (parsed?.message) throw new Error(parsed.message)
      } catch (inner) {
        if (inner instanceof Error && inner.message && !(inner instanceof SyntaxError)) throw inner
      }
    }
    throw err
  }
}

/**
 * 13. Receipt slips: the first code's slip as a picture, as a receipt printer of that width prints it
 *     params: { itemName, sku, message, brand, store, unusedOnly, widthDots }
 */
export async function previewPromotionSlip(promotionId, params) {
  return safeRequest(axios.get(`${API_BASE_URL}/promotions/${promotionId}/code-cards/slip`, { params }))
}

/**
 * 14. Receipt slips: print the codes on the receipt printer at printerIp (our server sends them; test = the first only)
 *     body: the slip's params + { printerIp, printerPort, cut, test, from }
 *     A call prints a few: go on with from = data.next until data.next is null.
 */
export async function printPromotionSlips(promotionId, body) {
  return safeRequest(axios.post(`${API_BASE_URL}/promotions/${promotionId}/code-cards/slip/print`, body))
}

/**
 * 7. Get Menu Items by Outlet
 */
export async function getMenuItemsByOutlet(outletId) {
  return safeRequest(
    axios.get(`${API_BASE_URL}/menuItems`, {
      params: {
        outletId,
        sortKey: 'id',
        sortValue: 'asc',
        isDeleted: false,
      },
    }),
  )
}

export const getArticlesByOutlet = async (outletId) => {
  try {
    const response = await axios.get(`${import.meta.env.VITE_API_BASE_URL}/articles-options`, {
      params: {
        outletId,
        limit: 1000000, // or pass dynamic limit if you paginate
        page: 1,
        sortKey: 'name', // valid sort field
        sortValue: 'asc',
      },
    })

    // Handle response structures: array directly, { items: [...] }, or { result: [...] }
    const rawData = response.data
    const data = Array.isArray(rawData) ? rawData : rawData.items || rawData.result || []
    return data
  } catch (error) {
    console.error('[getArticlesOptionsByOutlet] Error:', error)
    throw error
  }
}
