import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import mongoose from 'mongoose'
import { pathToFileURL } from 'node:url'

const app = express()
app.use(cors())
app.use(express.json({ limit: '2mb' }))

const mongoUri = process.env.MONGODB_URI
if (mongoUri) {
  mongoose.connect(mongoUri).catch((error) => console.error('MongoDB connection failed:', error.message))
}

const billSchema = new mongoose.Schema({
  restaurant: String,
  restaurantCity: String,
  restaurantAddress: String,
  invoiceNumber: String,
  customer: String,
  template: String,
  total: Number,
  taxRate: Number,
  discount: Number,
  discountType: String,
  delivery: Number,
  packaging: Number,
  cart: [{ id: String, name: String, category: String, price: Number, qty: Number }],
  createdAt: { type: Date, default: Date.now },
})
const Bill = mongoose.models.Bill || mongoose.model('Bill', billSchema)

const placeFilters = {
  all: [
    '[amenity~"restaurant|cafe|fast_food|food_court|hotel|hospital|clinic|doctors|pharmacy|atm|bank|fuel|school|police|post_office"]',
    '[tourism~"hotel|motel|guest_house|hostel"]',
    '[shop]',
  ],
  food: ['[amenity~"restaurant|cafe|fast_food|food_court"]', '[shop~"bakery|deli|confectionery|tea|coffee|pastry"]'],
  hotels: ['[tourism~"hotel|motel|guest_house|hostel"]', '[amenity=hotel]'],
  healthcare: ['[amenity~"hospital|clinic|doctors"]'],
  atm_bank: ['[amenity~"atm|bank"]'],
  pharmacy: ['[amenity=pharmacy]'],
  shops: ['[shop]'],
  fuel: ['[amenity=fuel]'],
}
const overpassEndpoints = [
  'https://ovp.dresel.systems/api-as/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.vk.com/osm/tools/overpass/api/',
]
const placeSearchCache = new Map()
const placeSearchCacheMs = 5 * 60 * 1000
const placeSearchRadiusMeters = 5000

function getPlaceCategory(tags) {
  if (tags.amenity === 'atm') return 'ATM'
  if (tags.amenity === 'bank') return 'Bank'
  if (tags.amenity === 'pharmacy' || tags.shop === 'chemist') return 'Pharmacy'
  if (['hospital', 'clinic', 'doctors'].includes(tags.amenity)) return tags.amenity === 'doctors' ? 'Clinic' : tags.amenity[0].toUpperCase() + tags.amenity.slice(1)
  if (['hotel', 'motel', 'guest_house', 'hostel'].includes(tags.tourism) || tags.amenity === 'hotel') return 'Hotel'
  if (tags.amenity === 'fuel') return 'Fuel Station'
  if (tags.amenity === 'cafe' || ['coffee', 'tea'].includes(tags.shop)) return 'Cafe'
  if (tags.amenity === 'fast_food') return 'Fast Food'
  if (tags.amenity === 'food_court') return 'Food Court'
  if (tags.amenity === 'restaurant') return 'Restaurant'
  if (tags.shop) return 'Shop'
  return tags.amenity ? tags.amenity.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()) : 'Place'
}

async function searchOpenStreetMap(query, type) {
  const cacheKey = `${query.toLowerCase()}|${type}`
  const cached = placeSearchCache.get(cacheKey)
  if (cached && cached.expiresAt > Date.now()) return cached.places

  const geocodeUrl = new URL('https://nominatim.openstreetmap.org/search')
  geocodeUrl.searchParams.set('q', query)
  geocodeUrl.searchParams.set('format', 'jsonv2')
  geocodeUrl.searchParams.set('limit', '1')
  geocodeUrl.searchParams.set('countrycodes', 'in')
  const headers = { 'User-Agent': 'BillBanao/1.0 (OpenStreetMap nearby place search)', Accept: 'application/json' }
  const geocodeResponse = await fetch(geocodeUrl, { headers, signal: AbortSignal.timeout(12000) })
  if (!geocodeResponse.ok) throw new Error(`OpenStreetMap geocoding failed (${geocodeResponse.status})`)
  const [location] = await geocodeResponse.json()
  if (!location) return []

  const latitude = Number(location.lat)
  const longitude = Number(location.lon)
  const latitudeDelta = placeSearchRadiusMeters / 111320
  const longitudeDelta = placeSearchRadiusMeters / (111320 * Math.cos(latitude * Math.PI / 180))
  const bounds = [
    latitude - latitudeDelta,
    longitude - longitudeDelta,
    latitude + latitudeDelta,
    longitude + longitudeDelta,
  ].map((coordinate) => coordinate.toFixed(5)).join(',')
  const selectors = placeFilters[type] || placeFilters.all
  const queryParts = selectors.map((selector) => `nwr(${bounds})[name]${selector};`)
  const overpassQuery = `[out:json][timeout:15];(${queryParts.join('')});out center tags 100;`
  let elements
  const endpointErrors = []
  for (const endpoint of overpassEndpoints) {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const overpassResponse = await fetch(endpoint, {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
          body: new URLSearchParams({ data: overpassQuery }),
          signal: AbortSignal.timeout(18000),
        })
        if ([429, 502, 503, 504].includes(overpassResponse.status)) {
          if (attempt < 2) {
            const retryAfter = Number(overpassResponse.headers.get('retry-after'))
            const delay = Number.isFinite(retryAfter) && retryAfter > 0
              ? Math.min(retryAfter * 1000, 10000)
              : 1000 * (2 ** attempt)
            await new Promise((resolve) => setTimeout(resolve, delay))
            continue
          }
          throw new Error(`Overpass search failed (${overpassResponse.status})`)
        }
        if (!overpassResponse.ok) throw new Error(`Overpass search failed (${overpassResponse.status})`)
        const data = await overpassResponse.json()
        if (!Array.isArray(data.elements)) throw new Error('Overpass returned an invalid response')
        elements = data.elements
        break
      } catch (error) {
        const retryableNetworkError = ['AbortError', 'TimeoutError'].includes(error.name) || error.name === 'TypeError'
        if (retryableNetworkError && attempt === 0) {
          await new Promise((resolve) => setTimeout(resolve, 1000))
          continue
        }
        endpointErrors.push(`${endpoint}: ${error.message}`)
        break
      }
    }
    if (elements) break
  }
  if (!elements) throw new Error(endpointErrors.join('; ') || 'All Overpass endpoints failed')

  const places = [...new Map(elements.map((place) => [`${place.type}/${place.id}`, place])).values()]
    .filter(({ tags }) => tags?.name)
    .map((place) => {
      const tags = place.tags
      const coordinates = place.center || place
      const latitudeRadians = latitude * Math.PI / 180
      const placeLatitudeRadians = coordinates.lat * Math.PI / 180
      const latitudeDistance = (placeLatitudeRadians - latitudeRadians) / 2
      const longitudeDistance = (coordinates.lon - longitude) * Math.PI / 360
      const distance = 6371000 * 2 * Math.asin(Math.sqrt(
        Math.sin(latitudeDistance) ** 2 +
        Math.cos(latitudeRadians) * Math.cos(placeLatitudeRadians) * Math.sin(longitudeDistance) ** 2,
      ))
      const address = [
        tags['addr:housenumber'],
        tags['addr:street'],
        tags['addr:suburb'],
        tags['addr:city'] || location.name,
        tags['addr:state'],
        tags['addr:postcode'],
      ].filter(Boolean).join(', ')
      return {
        id: `osm-${place.type}-${place.id}`,
        name: tags.name,
        city: tags['addr:city'] || location.name,
        address: address || `${location.name}, India`,
        category: getPlaceCategory(tags),
        source: 'real',
        externalPlaceId: `${place.type}/${place.id}`,
        location: { lat: coordinates.lat, lon: coordinates.lon },
        distance,
        attribution: '© OpenStreetMap contributors',
        attributionUrl: 'https://www.openstreetmap.org/copyright',
      }
    })
    .filter((place) => place.distance <= placeSearchRadiusMeters)
    .sort((a, b) => {
      return a.distance - b.distance
    })
    .slice(0, 40)
    .map(({ distance: _distance, ...place }) => place)
  placeSearchCache.set(cacheKey, { places, expiresAt: Date.now() + placeSearchCacheMs })
  if (placeSearchCache.size > 100) placeSearchCache.delete(placeSearchCache.keys().next().value)
  return places
}

app.post('/api/places/search', async (req, res) => {
  const query = String(req.body?.query || '').trim()
  if (!query) return res.status(400).json({ error: 'Search query is required' })
  const type = String(req.body?.type || 'all')
  if (!Object.hasOwn(placeFilters, type)) return res.status(400).json({ error: 'Unsupported place type' })
  try {
    const places = await searchOpenStreetMap(query, type)
    return res.json({ places })
  } catch (error) {
    console.error('OpenStreetMap/Overpass search failed:', error.message)
    return res.status(502).json({ error: 'Nearby place search is temporarily unavailable' })
  }
})

app.post('/api/bills', async (req, res) => {
  const { restaurant, restaurantAddress, total, cart } = req.body || {}
  const validCart = Array.isArray(cart) && cart.length > 0 && cart.every((item) =>
    item && typeof item.name === 'string' && item.name.trim() &&
    Number.isInteger(item.price) && item.price > 0 &&
    Number.isInteger(item.qty) && item.qty > 0
  )
  if (typeof restaurant !== 'string' || !restaurant.trim() ||
      typeof restaurantAddress !== 'string' || !restaurantAddress.trim() ||
      !Number.isFinite(total) || total < 0 || !validCart) {
    return res.status(400).json({ error: 'A business name, address, and actual sale items are required' })
  }
  if (!mongoUri) return res.json({ id: `local-${Date.now()}`, saved: false })
  try {
    const bill = await Bill.create(req.body)
    res.status(201).json(bill)
  } catch (error) {
    console.error('Could not save draft:', error.message)
    res.status(500).json({ error: 'Could not save draft' })
  }
})

app.get('/api/bills', async (_req, res) => {
  if (!mongoUri) return res.json([])
  const bills = await Bill.find().sort({ createdAt: -1 }).limit(100)
  res.json(bills)
})

app.get('/api/templates', (_req, res) => {
  res.json([
    { id: 'classic', name: 'Classic Restaurant' }, { id: 'compact', name: 'Compact POS' },
    { id: 'cafe', name: 'Modern Cafe' }, { id: 'street', name: 'Indian Street Food' },
    { id: 'minimal', name: 'Minimal' }, { id: 'premium', name: 'Premium Restaurant' },
    { id: 'vintage', name: 'Vintage' }, { id: 'retail', name: 'Modern Retail' },
    { id: 'thermal', name: 'Thermal POS' }, { id: 'elegant', name: 'Elegant Bill' },
  ])
})

app.get('/api/health', (_req, res) => res.json({
  ok: true,
  mongo: mongoose.connection.readyState === 1,
  mongoConfigured: Boolean(mongoUri),
}))

const port = Number(process.env.PORT || 3001)
export default app

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  app.listen(port, () => console.log(`BillBanao API listening on http://localhost:${port}`))
}
