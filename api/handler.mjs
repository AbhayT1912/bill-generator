import app from '../server/server.mjs'

const apiRoutes = {
  health: '/api/health',
  places: '/api/places/search',
  bills: '/api/bills',
  templates: '/api/templates',
}

export default function handler(req, res) {
  const requestUrl = new URL(req.url || '/', 'http://vercel.local')
  const route = apiRoutes[requestUrl.searchParams.get('__route')]
  if (!route) return res.status(404).json({ error: 'API route not found' })

  requestUrl.searchParams.delete('__route')
  const query = requestUrl.searchParams.toString()
  req.url = query ? `${route}?${query}` : route
  return app(req, res)
}
