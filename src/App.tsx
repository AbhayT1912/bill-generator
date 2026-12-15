import { useCallback, useEffect, useRef, useState } from 'react'
import html2canvas from 'html2canvas'
import { jsPDF } from 'jspdf'
import {
  ArrowRight,
  Check,
  Download,
  Plus,
  Printer,
  ReceiptText,
  RotateCcw,
  Search,
  Settings,
  ShoppingBag,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react'
import './App.css'

type CartItem = { id: string; name: string; category: string; price: number; qty: number }
type Restaurant = { id: string; name: string; city: string; address: string; category: string; rating?: number; source: 'real' | 'starter'; starterName?: string; externalPlaceId?: string; attribution?: string; attributionUrl?: string }
type Draft = { id: string; restaurant: string; restaurantCity: string; restaurantAddress: string; invoiceNumber: string; customer: string; template: string; total: number; discount: number; discountType: 'fixed' | 'percent'; delivery: number; packaging: number; billDate?: string; createdAt: string; cart: CartItem[] }

const starterBusinessNames = [
  'Indori Zaika Corner', 'Malwa Snacks House', 'Chatori Gali Cafe', 'Poha Junction',
  'Rajwada Food Point', 'Nukkad Namkeen Shop', 'Sarafa Street Bites', 'Apna Swaad Kitchen',
  'Chappan Chaat', 'Spice Nukkad',
]

const menuCatalog = [
  ['Poha', 'Snacks', 45], ['Jalebi', 'Desserts', 60], ['Samosa', 'Snacks', 30],
  ['Kachori', 'Snacks', 35], ['Aloo Tikki', 'Snacks', 55], ['Dahi Puri', 'Snacks', 70],
  ['Pani Puri', 'Snacks', 50], ['Pav Bhaji', 'Snacks', 140], ['Vada Pav', 'Snacks', 40],
  ['Sandwich', 'Snacks', 80], ['Veg Thali', 'Meals', 220], ['Dal Rice', 'Meals', 160],
  ['Paneer Butter Masala', 'Meals', 260], ['Shahi Paneer', 'Meals', 280],
  ['Chole Bhature', 'Meals', 170], ['Masala Dosa', 'Meals', 150], ['Idli Sambar', 'Meals', 110],
  ['Veg Biryani', 'Meals', 190], ['Fried Rice', 'Meals', 180], ['Noodles', 'Meals', 160],
  ['Masala Chai', 'Beverages', 25], ['Cold Coffee', 'Beverages', 110], ['Lassi', 'Beverages', 80],
  ['Fresh Lime Soda', 'Beverages', 70], ['Mango Shake', 'Beverages', 120],
  ['Mineral Water', 'Beverages', 25], ['Gulab Jamun', 'Desserts', 75],
  ['Rasmalai', 'Desserts', 90], ['Kulfi', 'Desserts', 70], ['Gajar Halwa', 'Desserts', 100],
] as const

const hindiItemNames: Record<string, string> = {
  Poha: 'पोहा',
  Jalebi: 'जलेबी',
  Samosa: 'समोसा',
  Kachori: 'कचौड़ी',
  'Aloo Tikki': 'आलू टिक्की',
  'Dahi Puri': 'दही पुरी',
  'Pani Puri': 'पानी पुरी',
  'Pav Bhaji': 'पाव भाजी',
  'Vada Pav': 'वड़ा पाव',
  Sandwich: 'सैंडविच',
  'Veg Thali': 'वेज थाली',
  'Dal Rice': 'दाल-चावल',
  'Paneer Butter Masala': 'पनीर बटर मसाला',
  'Shahi Paneer': 'शाही पनीर',
  'Chole Bhature': 'छोले भटूरे',
  'Masala Dosa': 'मसाला डोसा',
  'Idli Sambar': 'इडली सांभर',
  'Veg Biryani': 'वेज बिरयानी',
  'Fried Rice': 'फ्राइड राइस',
  Noodles: 'नूडल्स',
  'Masala Chai': 'मसाला चाय',
  'Cold Coffee': 'कोल्ड कॉफी',
  Lassi: 'लस्सी',
  'Fresh Lime Soda': 'नींबू सोडा',
  'Mango Shake': 'आम शेक',
  'Mineral Water': 'मिनरल वॉटर',
  'Gulab Jamun': 'गुलाब जामुन',
  Rasmalai: 'रसमलाई',
  Kulfi: 'कुल्फी',
  'Gajar Halwa': 'गाजर का हलवा',
}

const getInvoiceItemName = (name: string, useHindi: boolean) => useHindi ? hindiItemNames[name] || name : name

function createStarterProfiles(city: string): Restaurant[] {
  return [...starterBusinessNames]
    .sort(() => Math.random() - 0.5)
    .map((name, index) => ({
      id: `starter-${Date.now()}-${index}`,
      name,
      starterName: name,
      city,
      address: '',
      category: index % 3 === 0 ? 'Cafe' : index % 3 === 1 ? 'Snack Shop' : 'Restaurant',
      source: 'starter',
    }))
}

function readSavedDrafts(): Draft[] {
  try {
    const saved = JSON.parse(localStorage.getItem('billbanao-invoices') || '[]')
    return Array.isArray(saved) ? saved : []
  } catch (error) {
    console.error('Could not read saved drafts:', error)
    return []
  }
}

const templateNames = [
  'Payment Receipt', 'Event Registration', 'Sidebar Invoice', 'Classic Invoice',
  'Compact Sales', 'Sales Receipt', 'Vintage Market', 'Modern Retail', 'Thermal POS', 'Elegant Invoice',
]
const receiptItemColumns = [
  ['ITEM', 'AMOUNT'],
  ['QTY', 'DESCRIPTION', 'AMOUNT'],
  ['DESCRIPTION', 'QTY', 'UNIT PRICE', 'TOTAL'],
  ['ITEM NO.', 'DESCRIPTION', 'QTY', 'UNIT PRICE', 'TOTAL'],
  ['ITEM / SERVICE', 'QTY', 'ITEM COST', 'TOTAL'],
  ['ITEM', 'QTY', 'PRICE', 'AMOUNT'],
  ['DESCRIPTION', 'COUNT', 'LINE TOTAL'],
  ['PRODUCT', 'DETAILS', 'AMOUNT'],
  ['ITEM / QTY', 'AMOUNT'],
  ['DESCRIPTION', 'QTY', 'AMOUNT'],
]
const templateStyles = ['classic', 'compact', 'cafe', 'classic', 'minimal', 'retail', 'vintage', 'retail', 'thermal', 'elegant']
const fontStacks: Record<string, string> = {
  Arial: 'Arial, sans-serif',
  Georgia: 'Georgia, serif',
  'Times New Roman': '"Times New Roman", serif',
  'Courier New': '"Courier New", monospace',
  Verdana: 'Verdana, sans-serif',
  Tahoma: 'Tahoma, sans-serif',
  'Trebuchet MS': '"Trebuchet MS", sans-serif',
  Roboto: 'Roboto, Arial, sans-serif',
  'Open Sans': '"Open Sans", Arial, sans-serif',
  Lato: 'Lato, Arial, sans-serif',
  'Noto Sans Devanagari': '"Noto Sans Devanagari", "Nirmala UI", "Mangal", sans-serif',
}

const formatRupees = (paise: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(paise / 100)
const getTodayDate = () => {
  const today = new Date()
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
}
const formatBillDate = (date: string) => date ? new Date(`${date}T00:00:00`).toLocaleDateString('en-IN') : '—'

function App() {
  const [page, setPage] = useState<'discovery' | 'editor' | 'templates' | 'history'>('discovery')
  const [query, setQuery] = useState('Indore')
  const [placeType, setPlaceType] = useState('all')
  const [restaurantView, setRestaurantView] = useState<'real' | 'starter'>('real')
  const [restaurants, setRestaurants] = useState<Restaurant[]>([])
  const [starterRestaurants, setStarterRestaurants] = useState<Restaurant[]>(() => createStarterProfiles('Indore'))
  const [selectedRestaurant, setSelectedRestaurant] = useState<Restaurant | null>(null)
  const [cart, setCart] = useState<CartItem[]>([])
  const [customer, setCustomer] = useState('')
  const [invoiceNumber, setInvoiceNumber] = useState('')
  const [template, setTemplate] = useState(0)
  const [discount, setDiscount] = useState(0)
  const [discountType, setDiscountType] = useState<'fixed' | 'percent'>('fixed')
  const [delivery, setDelivery] = useState(0)
  const [packaging, setPackaging] = useState(0)
  const [font, setFont] = useState('Roboto')
  const fontFamily = fontStacks[font]
  const [itemName, setItemName] = useState('')
  const [itemCategory, setItemCategory] = useState('Food')
  const [itemPrice, setItemPrice] = useState('')
  const [menuSearch, setMenuSearch] = useState('')
  const [menuCategory, setMenuCategory] = useState('All')
  const [savedDrafts, setSavedDrafts] = useState<Draft[]>(readSavedDrafts)
  const [toast, setToast] = useState('')
  const [thermalPaperWidth, setThermalPaperWidth] = useState<'58' | '80'>('80')
  const receiptRef = useRef<HTMLDivElement>(null)
  const [billDate, setBillDate] = useState(getTodayDate)

  const subtotal = cart.reduce((sum, item) => sum + item.price * item.qty, 0)
  const discountPaise = discountType === 'percent'
    ? Math.round(subtotal * discount / 100)
    : discount * 100
  const discountedSubtotal = Math.max(0, subtotal - discountPaise)
  const total = discountedSubtotal + delivery * 100 + packaging * 100

  const search = useCallback(async (searchQuery: string, type: string) => {
    if (!searchQuery.trim()) return
    try {
      const response = await fetch('/api/places/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: searchQuery, type }),
      })
      if (response.ok) {
        const data = await response.json()
        const realPlaces = Array.isArray(data.places)
          ? data.places.filter((place: Restaurant) => place.source === 'real')
          : []
        setRestaurants(realPlaces)
        setToast(realPlaces.length ? 'Nearby places loaded' : 'No nearby places found')
      } else {
        setRestaurants([])
        setToast('Nearby place search is unavailable')
      }
    } catch {
      setRestaurants([])
      setToast('Nearby place search is unavailable')
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => { void search('Indore', 'all') }, 0)
    return () => window.clearTimeout(timer)
  }, [search])

  const runSearch = (searchQuery: string) => {
    setToast('Searching...')
    void search(searchQuery, placeType)
  }

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 2600)
    return () => window.clearTimeout(timer)
  }, [toast])

  const visibleRestaurants = restaurantView === 'real' ? restaurants : starterRestaurants
  const filteredRestaurants = visibleRestaurants
  const menuItems = menuCatalog.filter(([name, itemCategory]) =>
    (menuCategory === 'All' || itemCategory === menuCategory) &&
    name.toLowerCase().includes(menuSearch.toLowerCase())
  )

  const regenerateStarterProfiles = () => {
    setStarterRestaurants(createStarterProfiles(query))
  }

  const updateRestaurant = (changes: Partial<Restaurant>) => {
    setSelectedRestaurant((current) => ({
      id: current?.id || 'manual-business',
      name: current?.name || '',
      city: current?.city || '',
      address: current?.address || '',
      category: current?.category || 'Restaurant',
      source: 'real',
      ...current,
      ...changes,
    }))
  }

  const addLineToCart = (name: string, category: string, rupeePrice: number) => {
    if (!name.trim() || !Number.isFinite(rupeePrice) || rupeePrice <= 0) {
      setToast('Enter the sold item name and its actual price')
      return
    }
    const price = Math.round(rupeePrice * 100)
    setCart((items) => {
      const existing = items.find((item) => item.name === name.trim() && item.price === price)
      if (existing) return items.map((item) => item.id === existing.id ? { ...item, qty: item.qty + 1 } : item)
      return [...items, { id: `${Date.now()}-${items.length}`, name: name.trim(), category, price, qty: 1 }]
    })
  }

  const addSaleItem = () => {
    if (!itemName.trim() || !Number.isFinite(Number(itemPrice)) || Number(itemPrice) <= 0) {
      setToast('Enter the sold item name and its actual price')
      return
    }
    addLineToCart(itemName, itemCategory.trim() || 'Food', Number(itemPrice))
    setItemName('')
    setItemPrice('')
  }

  const updateQty = (id: string, qty: number) => {
    if (qty < 1) setCart((items) => items.filter((item) => item.id !== id))
    else setCart((items) => items.map((item) => item.id === id ? { ...item, qty } : item))
  }

  const updatePrice = (id: string, rupees: number) => {
    setCart((items) => items.map((item) => item.id === id ? { ...item, price: Math.max(0, Math.round(rupees * 100)) } : item))
  }

  const startNewInvoice = () => {
    setCart([])
    setCustomer('')
    setInvoiceNumber('')
    setDiscount(0)
    setDelivery(0)
    setPackaging(0)
    setBillDate(getTodayDate())
    setPage('editor')
    setToast('Enter the actual sale details')
  }

  const validateSale = () => {
    if (!selectedRestaurant?.name.trim() || !selectedRestaurant.address.trim()) {
      setToast('Enter the restaurant name and business address first')
      return false
    }
    if (selectedRestaurant.source === 'starter' && selectedRestaurant.name.trim() === selectedRestaurant.starterName) {
      setToast("Replace the starter name with the restaurant's actual business name")
      return false
    }
    if (!cart.length) {
      setToast('Add the items from the actual sale first')
      return false
    }
    if (!billDate) {
      setToast('Enter the bill date first')
      return false
    }
    if (cart.some((item) => !Number.isInteger(item.price) || item.price <= 0 || !Number.isInteger(item.qty) || item.qty <= 0)) {
      setToast('Check that every sale item has a positive price and quantity')
      return false
    }
    return true
  }

  const saveDraft = async () => {
    if (!validateSale() || !selectedRestaurant) return
    const draft: Draft = {
      id: `invoice-${Date.now()}`,
      restaurant: selectedRestaurant.name,
      restaurantCity: selectedRestaurant.city,
      restaurantAddress: selectedRestaurant.address,
      invoiceNumber,
      customer,
      template: templateNames[template],
      total,
      discount,
      discountType,
      delivery,
      packaging,
      billDate,
      createdAt: new Date().toISOString(),
      cart,
    }
    const drafts = [draft, ...savedDrafts]
    try {
      localStorage.setItem('billbanao-invoices', JSON.stringify(drafts))
      setSavedDrafts(drafts)
    } catch (error) {
      console.error('Could not save invoice locally:', error)
      setToast('Could not save the invoice on this device')
      return
    }

    try {
      const response = await fetch('/api/bills', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(draft) })
      if (!response.ok) throw new Error(`Database returned ${response.status}`)
      const result = await response.json()
      setToast(result.saved === false ? 'Invoice saved on this device only' : 'Invoice saved')
    } catch (error) {
      console.error('Could not sync invoice with MongoDB:', error)
      setToast('Invoice saved on this device; database sync failed')
    }
  }

  const exportPdf = async () => {
    if (!validateSale() || !receiptRef.current) return
    setToast('Preparing PDF...')
    try {
      await document.fonts.ready
      const canvas = await html2canvas(receiptRef.current, { scale: 2, backgroundColor: '#ffffff', useCORS: true })
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
      const width = 180
      const height = width * canvas.height / canvas.width
      pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 15, 12, width, Math.min(height, 260))
      pdf.save(`billbanao-receipt-${Date.now()}.pdf`)
    } catch (error) {
      console.error('PDF export failed:', error)
      setToast('Could not create the PDF')
    }
  }

  const exportPng = async () => {
    if (!validateSale() || !receiptRef.current) return
    setToast('Preparing image...')
    try {
      await document.fonts.ready
      const canvas = await html2canvas(receiptRef.current, { scale: 3, backgroundColor: '#ffffff', useCORS: true })
      const link = document.createElement('a')
      link.download = `billbanao-receipt-${Date.now()}.png`
      link.href = canvas.toDataURL('image/png')
      link.click()
    } catch (error) {
      console.error('Image export failed:', error)
      setToast('Could not create the image')
    }
  }

  const receiptStyle = `receipt ${templateStyles[template]} receipt-layout-${template}`
  const getReceiptItemValues = (item: CartItem, itemIndex: number, templateIndex = template) => {
    const itemName = getInvoiceItemName(item.name, font === 'Noto Sans Devanagari')
    const lineTotal = formatRupees(item.price * item.qty)
    const unitPrice = formatRupees(item.price)
    switch (templateIndex) {
      case 0: return [`${item.qty} * ${itemName}`, lineTotal]
      case 1: return [String(item.qty), itemName, lineTotal]
      case 2: return [itemName, String(item.qty), unitPrice, lineTotal]
      case 3: return [`${itemIndex + 1}`.padStart(3, '0'), itemName, String(item.qty), unitPrice, lineTotal]
      case 4: return [itemName, String(item.qty), unitPrice, lineTotal]
      case 5: return [itemName, String(item.qty), unitPrice, lineTotal]
      case 6: return [itemName, `${item.qty} pcs`, lineTotal]
      case 7: return [itemName, `Qty ${item.qty} · ${unitPrice}`, lineTotal]
      case 8: return [`${itemName}  x  ${item.qty}`, lineTotal]
      default: return [itemName, `${item.qty} ×`, lineTotal]
    }
  }
  const renderReceiptItems = (mini = false, templateIndex = template) => (
    <div className={`${mini ? 'mini-items' : 'receipt-items'} item-layout-${templateIndex}`}>
      <div className={mini ? 'mini-table-head' : 'receipt-table-head'}>{receiptItemColumns[templateIndex].map((label) => <span key={label}>{label}</span>)}</div>
      {cart.slice(0, mini ? 3 : undefined).map((item, itemIndex) => (
        <div className="receipt-table-row" key={item.id}>
          {getReceiptItemValues(item, itemIndex, templateIndex).map((value, cellIndex) => <span className={`receipt-cell receipt-cell-${cellIndex}`} key={cellIndex}>{value}</span>)}
        </div>
      ))}
      {cart.length === 0 && <small className="template-empty">{mini ? 'Add sale items to preview' : 'Sale items will appear here'}</small>}
    </div>
  )

  return (
    <div className="app-shell" data-paper-width={thermalPaperWidth}>
      <aside className="sidebar">
        <button className="brand" onClick={() => setPage('discovery')}>
          <span className="brand-mark"><ReceiptText size={21} /></span>
          <span>BillBanao</span>
        </button>
        <nav>
          <button className={page === 'discovery' ? 'nav active' : 'nav'} onClick={() => setPage('discovery')}><Search size={18} /> Discover</button>
          <button className={page === 'editor' ? 'nav active' : 'nav'} onClick={() => setPage('editor')}><ShoppingBag size={18} /> Invoice editor</button>
          <button className={page === 'templates' ? 'nav active' : 'nav'} onClick={() => setPage('templates')}><ReceiptText size={18} /> Templates</button>
          <button className={page === 'history' ? 'nav active' : 'nav'} onClick={() => setPage('history')}><RotateCcw size={18} /> Saved invoices</button>
        </nav>
        <div className="sidebar-bottom">
          <button className="nav"><Settings size={18} /> Settings</button>
          <div className="avatar">G</div>
        </div>
      </aside>

      <main>
        <header className="topbar">
          <div>
            <span className="eyebrow">WORKSPACE</span>
            <h1>{page === 'discovery' ? 'Discover nearby places' : page === 'editor' ? 'Create an invoice' : page === 'templates' ? 'Receipt templates' : 'Saved invoices'}</h1>
          </div>
          <button className="primary" onClick={startNewInvoice}><Plus size={17} /> New invoice</button>
        </header>

        {page === 'discovery' && (
          <section className="content">
            <div className="search-card">
              <div className="search-row">
                <Search size={20} />
                <input value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && runSearch(query)} placeholder="Search a city or area" />
                <button className="primary" onClick={() => runSearch(query)}>Search</button>
              </div>
            </div>
            <div className="filter-row">
              <div className="segmented">
                <button className={restaurantView === 'real' ? 'selected' : ''} onClick={() => setRestaurantView('real')}>Real places</button>
                <button className={restaurantView === 'starter' ? 'selected' : ''} onClick={() => { setRestaurantView('starter'); regenerateStarterProfiles() }}>Starter profiles</button>
              </div>
              {restaurantView === 'real' && (
                <select aria-label="Nearby place type" value={placeType} onChange={(e) => {
                  setPlaceType(e.target.value)
                }}>
                  <option value="all">All nearby places</option>
                  <option value="food">Restaurants, cafes &amp; snacks</option>
                  <option value="hotels">Hotels &amp; stays</option>
                  <option value="healthcare">Hospitals &amp; clinics</option>
                  <option value="atm_bank">ATMs &amp; banks</option>
                  <option value="pharmacy">Pharmacies</option>
                  <option value="shops">Shops</option>
                  <option value="fuel">Fuel stations</option>
                </select>
              )}
              {restaurantView === 'starter' && <button className="outline" onClick={regenerateStarterProfiles}><RotateCcw size={16} /> Generate another set</button>}
            </div>
            <div className="section-heading">
              <div><span className="eyebrow">{restaurantView === 'real' ? 'OPENSTREETMAP PLACE DATA' : 'EDITABLE STARTER PROFILES'}</span><h2>{restaurantView === 'real' ? `Nearby places in ${query || 'your city'}` : `Business profiles for ${query || 'your city'}`}</h2></div>
              <span className="count">{filteredRestaurants.length} results</span>
            </div>
            <div className="restaurant-grid">
              {filteredRestaurants.map((restaurant) => (
                <article className={selectedRestaurant?.id === restaurant.id ? 'restaurant-card selected' : 'restaurant-card'} key={restaurant.id}>
                  <div className="restaurant-art"><UtensilsCrossed size={30} /><span>{restaurant.source === 'starter' ? 'STARTER PROFILE' : 'REAL PLACE'}</span></div>
                  <div className="restaurant-body">
                    <div className="card-title"><h3>{restaurant.name}</h3>{restaurant.rating && <strong>{restaurant.rating} ★</strong>}</div>
                    <p>{restaurant.address || 'Enter the business address when customizing this profile'}</p>
                    <span className="category-chip">{restaurant.category}</span>
                    {restaurant.attribution && <a className="attribution" href={restaurant.attributionUrl} target="_blank" rel="noreferrer">{restaurant.attribution}</a>}
                    <button onClick={() => { setSelectedRestaurant(restaurant); setPage('editor'); setToast(restaurant.source === 'starter' ? "Replace the starter details with the restaurant's actual information" : `${restaurant.name} selected`) }}>
                      {restaurant.source === 'starter' ? 'Customize profile' : 'Create invoice'} <ArrowRight size={15} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
            {filteredRestaurants.length === 0 && <div className="empty-history"><Search size={30} /><h3>No nearby places found</h3><p>Try another city or area, or browse editable business starter profiles.</p><button className="primary" onClick={regenerateStarterProfiles}>Browse starter profiles</button></div>}
          </section>
        )}

        {page === 'editor' && (
          <section className="editor-layout">
            <div className="editor-main">
              <div className="panel">
                <div className="panel-heading"><div><span className="eyebrow">BUSINESS DETAILS</span><h2>{selectedRestaurant?.name || 'Restaurant details'}</h2></div><button className="icon-btn" onClick={() => setPage('discovery')} title="Find restaurant"><Search size={17} /></button></div>
                <div className="form-grid">
                  <label>Restaurant name<input value={selectedRestaurant?.name || ''} onChange={(e) => updateRestaurant({ name: e.target.value })} /></label>
                  <label>Customer name<input value={customer} onChange={(e) => setCustomer(e.target.value)} /></label>
                  <label>Invoice / receipt no.<input value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} /></label>
                  <label>Bill date<input type="date" value={billDate} onChange={(e) => setBillDate(e.target.value)} /></label>
                  <label>City<input value={selectedRestaurant?.city || ''} onChange={(e) => updateRestaurant({ city: e.target.value })} /></label>
                  <label>Business address<input value={selectedRestaurant?.address || ''} onChange={(e) => updateRestaurant({ address: e.target.value })} /></label>
                </div>
              </div>

              <div className="panel">
                <div className="panel-heading"><div><span className="eyebrow">ACTUAL SALE ITEMS</span><h2>Add sold items</h2></div></div>
                <div className="sale-item-form">
                  <label>Item name<input value={itemName} onChange={(e) => setItemName(e.target.value)} placeholder="Enter item sold" /></label>
                  <label>Category<input value={itemCategory} onChange={(e) => setItemCategory(e.target.value)} placeholder="Food" /></label>
                  <label>Unit price (₹)<input type="number" min="0.01" step="0.01" value={itemPrice} onChange={(e) => setItemPrice(e.target.value)} placeholder="0.00" /></label>
                  <button className="primary" onClick={addSaleItem}><Plus size={16} /> Add item</button>
                </div>
              </div>

              <div className="panel">
                <div className="panel-heading"><div><span className="eyebrow">QUICK-ADD CATALOG</span><h2>Menu shortcuts</h2><p className="panel-hint">Suggested prices — verify and edit against the actual sale.</p></div></div>
                <div className="menu-toolbar">
                  <div className="menu-search"><Search size={16} /><input placeholder="Find an item" value={menuSearch} onChange={(e) => setMenuSearch(e.target.value)} /></div>
                  <select value={menuCategory} onChange={(e) => setMenuCategory(e.target.value)}><option>All</option><option>Snacks</option><option>Meals</option><option>Beverages</option><option>Desserts</option></select>
                </div>
                <div className="menu-grid">
                  {menuItems.map(([name, itemGroup, price]) => (
                    <div className="menu-item" key={name}>
                      <div className="menu-icon"><UtensilsCrossed size={18} /></div>
                      <div><h4>{name}</h4><p>{itemGroup} · Suggested</p></div>
                      <strong>{formatRupees(price * 100)}</strong>
                      <button aria-label={`Add ${name} to the actual sale`} onClick={() => addLineToCart(name, itemGroup, price)}><Plus size={16} /></button>
                    </div>
                  ))}
                  {menuItems.length === 0 && <p className="catalog-empty">No matching catalog items.</p>}
                </div>
              </div>
            </div>

            <aside className="cart-panel">
              <div className="cart-heading"><div><span className="eyebrow">CURRENT INVOICE</span><h2>Sale items <span>{cart.length}</span></h2></div><button className="icon-btn" onClick={() => setCart([])} title="Clear sale items"><Trash2 size={16} /></button></div>
              <div className="cart-items">
                {cart.length === 0 ? <div className="empty-cart"><ShoppingBag size={28} /><p>Enter items from the actual sale.</p></div> : cart.map((item) => (
                  <div className="cart-item" key={item.id}>
                    <div className="cart-item-top"><h4>{item.name}</h4><button onClick={() => setCart((items) => items.filter((i) => i.id !== item.id))}><Trash2 size={14} /></button></div>
                    <div className="cart-controls">
                      <div className="stepper"><button onClick={() => updateQty(item.id, item.qty - 1)}>−</button><input value={item.qty} type="number" min="1" onChange={(e) => updateQty(item.id, Number(e.target.value))} /><button onClick={() => updateQty(item.id, item.qty + 1)}>+</button></div>
                      <label>₹<input type="number" value={item.price / 100} onChange={(e) => updatePrice(item.id, Number(e.target.value))} /></label>
                    </div>
                  </div>
                ))}
              </div>
              <div className="totals">
                <div className="discount-row"><span>Discount</span><select value={discountType} onChange={(e) => setDiscountType(e.target.value as 'fixed' | 'percent')}><option value="fixed">₹ fixed</option><option value="percent">% percent</option></select><input type="number" min="0" value={discount} onChange={(e) => setDiscount(Number(e.target.value))} /></div>
                <label>Delivery ₹ <input type="number" min="0" value={delivery} onChange={(e) => setDelivery(Number(e.target.value))} /></label>
                <label>Packaging ₹ <input type="number" min="0" value={packaging} onChange={(e) => setPackaging(Number(e.target.value))} /></label>
                <div><span>Subtotal</span><strong>{formatRupees(subtotal)}</strong></div>
                <div className="grand"><span>Grand total</span><strong>{formatRupees(total)}</strong></div>
              </div>
              <button className="primary full" onClick={saveDraft}>Save invoice draft</button>
              <button className="preview-btn" onClick={() => setPage('templates')}>Preview receipt <ArrowRight size={16} /></button>
            </aside>

            <div className="preview-float">
              <span>LIVE RECEIPT PREVIEW</span>
              <div className={receiptStyle} ref={receiptRef} style={{ fontFamily }}>
                {template === 2 && <aside className="receipt-sidebar"><span className="receipt-logo">{(selectedRestaurant?.name || 'R').slice(0, 1)}</span><strong>{selectedRestaurant?.name || 'Restaurant name'}</strong><small>{selectedRestaurant?.address || 'Business address'}</small><small>{selectedRestaurant?.city || 'Business location'}</small></aside>}
                <div className={`receipt-titlebar receipt-titlebar-${template}`}>
                  <span>{template === 0 ? 'PAYMENT RECEIPT' : template === 1 ? 'PAYMENT RECEIPT' : template === 3 ? 'INVOICE' : template === 4 ? 'SALES RECEIPT' : template === 7 ? 'RETAIL RECEIPT' : 'RECEIPT'}</span>
                  {template === 1 && <strong>{selectedRestaurant?.name || 'Business name'}</strong>}
                </div>
                <header className="receipt-head">
                  <div className="receipt-identity">
                    <span className="receipt-kicker">{template === 1 ? 'EVENT / BUSINESS' : 'FROM'}</span>
                    <h3>{selectedRestaurant?.name || 'Restaurant name'}</h3>
                    <p>{selectedRestaurant?.address || 'Business address'}</p>
                  </div>
                  <div className="receipt-meta">
                    <span><small>RECEIPT NO.</small><strong>{invoiceNumber || '—'}</strong></span>
                    <span><small>DATE</small><strong>{formatBillDate(billDate)}</strong></span>
                  </div>
                </header>
                {template === 0 && <div className="receipt-payment-fields"><span><small>RECEIVED FROM</small><strong>{customer || 'Walk-in customer'}</strong></span><span><small>PAYMENT FOR</small><strong>{cart.length ? `${cart.length} sale item${cart.length === 1 ? '' : 's'}` : 'Sale items'}</strong></span></div>}
                {template === 1 && <div className="receipt-event-strip"><span><small>CUSTOMER</small><strong>{customer || 'Walk-in customer'}</strong></span><span><small>RECEIPT NO.</small><strong>{invoiceNumber || '—'}</strong></span><span><small>DATE</small><strong>{formatBillDate(billDate)}</strong></span></div>}
                {template !== 0 && template !== 1 && customer && <div className="receipt-customer"><small>{template === 2 || template === 5 ? 'BILL TO' : 'CUSTOMER'}</small><strong>{customer}</strong></div>}
                <div className="receipt-rule" />
                {renderReceiptItems()}
                <div className="receipt-rule" />
                <div className="receipt-summary">
                  <div className="receipt-total"><span>Subtotal</span><strong>{formatRupees(subtotal)}</strong></div>
                  <div className="receipt-grand"><span>TOTAL</span><strong>{formatRupees(total)}</strong></div>
                </div>
                {template === 0 && <div className="receipt-signature"><span>Received by</span><i>Sign</i></div>}
                <p className="receipt-footer">Thank you for your business</p>
              </div>
              <div className="export-actions"><button onClick={exportPdf}><Download size={16} /> PDF</button><button onClick={exportPng}><Download size={16} /> PNG</button><label className="paper-width-control">Paper<select aria-label="Thermal paper width" value={thermalPaperWidth} onChange={(event) => setThermalPaperWidth(event.target.value === '58' ? '58' : '80')}><option value="58">58 mm</option><option value="80">80 mm</option></select></label><button title="Choose your connected printer in the print dialog" onClick={() => { if (validateSale()) window.print() }}><Printer size={16} /> Print</button></div>
              <p className="print-note">Pair/install your printer on this device, then select it in the print dialog. Thermal POS layout is recommended.</p>
            </div>
          </section>
        )}

        {page === 'templates' && (
          <section className="content">
            <div className="template-toolbar"><div><span className="eyebrow">DESIGN LIBRARY</span><h2>Choose a receipt style</h2></div><label>Font family<select value={font} onChange={(e) => setFont(e.target.value)}><option>Roboto</option><option>Arial</option><option>Georgia</option><option>Times New Roman</option><option>Courier New</option><option>Verdana</option><option>Tahoma</option><option>Trebuchet MS</option><option>Open Sans</option><option>Lato</option><option>Noto Sans Devanagari</option></select></label></div>
            <div className="template-grid">
              {templateNames.map((name, index) => (
                <button className={template === index ? 'template-card active' : 'template-card'} key={name} onClick={() => setTemplate(index)}>
                  <div className={`mini-receipt template-${index}`} style={{ fontFamily }}>
                    <div className="mini-brand"><strong>{selectedRestaurant?.name || 'Restaurant name'}</strong><small>{selectedRestaurant?.city || 'Business location'}</small></div>
                    <div className="mini-content">
                      <div className="mini-meta"><span>{invoiceNumber || 'Receipt number'}</span><span>{formatBillDate(billDate)}</span></div>
                      {index === 0 && <small className="mini-payment">RECEIVED FROM · {customer || 'Walk-in customer'}</small>}
                      {renderReceiptItems(true, index)}
                      <div className="mini-total"><span>TOTAL</span><b>{cart.length ? formatRupees(total) : '—'}</b></div>
                      <small className="mini-thanks">Receipt layout preview</small>
                    </div>
                  </div>
                  <div className="template-name"><span>{String(index + 1).padStart(2, '0')}</span><strong>{name}</strong>{template === index && <Check size={16} />}</div>
                </button>
              ))}
            </div>
          </section>
        )}

        {page === 'history' && (
          <section className="content">
            <div className="section-heading"><div><span className="eyebrow">LOCAL HISTORY</span><h2>Saved invoices</h2></div></div>
            {savedDrafts.length === 0 ? (
              <div className="empty-history"><ReceiptText size={36} /><h3>No saved invoices yet</h3><p>Enter a real sale and save the invoice draft to find it here.</p><button className="primary" onClick={() => setPage('editor')}>Create invoice</button></div>
            ) : (
              <div className="draft-list">
                {savedDrafts.map((draft) => (
                  <article key={draft.id}>
                    <div className="draft-icon"><ReceiptText size={20} /></div>
                    <div><h3>{draft.restaurant}</h3><p>{draft.invoiceNumber || 'Receipt'} · {new Date(draft.createdAt).toLocaleString('en-IN')}</p></div>
                    <strong>{formatRupees(draft.total)}</strong>
                    <button onClick={() => {
                      setCart(draft.cart)
                      setInvoiceNumber(draft.invoiceNumber)
                      setCustomer(draft.customer)
                      setDiscount(draft.discount)
                      setDiscountType(draft.discountType)
                      setDelivery(draft.delivery)
                      setPackaging(draft.packaging)
                      setBillDate(draft.billDate || draft.createdAt.slice(0, 10))
                      setSelectedRestaurant({ id: draft.id, name: draft.restaurant, city: draft.restaurantCity, address: draft.restaurantAddress, category: 'Restaurant', source: 'real' })
                      setPage('editor')
                    }}>Open <ArrowRight size={15} /></button>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}
      </main>
      {toast && <div className="toast"><Check size={16} /> {toast}</div>}
    </div>
  )
}

export default App
