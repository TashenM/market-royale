// Browsing help for the Trade tab: categories with subgroups, a plain line about each company,
// hand-picked collections, and product or brand names people actually type.
// The tick function refreshes prices for every symbol here (synced by scripts/sync-catalog.mjs on deploy).

export const CATS = [
  { id: "tech", name: "Tech", icon: "💻", groups: [
    { name: "Phones and computers", items: [
      ["AAPL", "Makes the iPhone, Mac and AirPods"], ["DELL", "Makes laptops, PCs and servers"],
      ["HPQ", "Makes laptops and printers"], ["LOGI", "Makes keyboards, mice and webcams"] ] },
    { name: "Software", items: [
      ["MSFT", "Makes Windows, Office and Xbox"], ["ORCL", "Runs databases and cloud for big companies"],
      ["CRM", "Salesforce: software for sales teams"], ["ADBE", "Makes Photoshop and Acrobat"],
      ["NOW", "ServiceNow: software that runs office work"], ["INTU", "Makes TurboTax and QuickBooks"] ] },
    { name: "Chips", items: [
      ["NVDA", "Makes the chips that power AI"], ["AMD", "Makes computer and AI chips"],
      ["INTC", "Makes computer chips"], ["AVGO", "Broadcom: networking and custom chips"],
      ["QCOM", "Makes chips for phones"], ["TSM", "Builds chips for Apple, Nvidia and others"],
      ["MU", "Micron: makes memory chips"], ["ARM", "Designs the chip blueprints in most phones"],
      ["ASML", "Makes the machines that make chips"] ] },
    { name: "Social media and search", items: [
      ["META", "Runs Facebook, Instagram and WhatsApp"], ["GOOGL", "Runs Google Search and YouTube"],
      ["SNAP", "Runs Snapchat"], ["PINS", "Runs Pinterest"], ["RDDT", "Runs Reddit"] ] },
    { name: "AI, cloud and security", items: [
      ["PLTR", "Palantir: data and AI software"], ["SNOW", "Snowflake: stores company data in the cloud"],
      ["NET", "Cloudflare: keeps websites fast and safe"], ["CRWD", "CrowdStrike: protects computers from hackers"],
      ["PANW", "Palo Alto Networks: cybersecurity"], ["SMCI", "Super Micro: builds AI servers"] ] },
  ] },
  { id: "food", name: "Food and drink", icon: "🍔", groups: [
    { name: "Fast food and coffee", items: [
      ["MCD", "McDonald's"], ["SBUX", "Starbucks"], ["CMG", "Chipotle"], ["YUM", "Owns KFC, Taco Bell and Pizza Hut"],
      ["DPZ", "Domino's Pizza"], ["QSR", "Owns Burger King, Popeyes and Tim Hortons"], ["WING", "Wingstop"] ] },
    { name: "Drinks", items: [
      ["KO", "Coca-Cola, Sprite and Fanta"], ["PEP", "Pepsi and Gatorade, plus Lay's and Doritos"],
      ["MNST", "Monster Energy"], ["CELH", "Celsius energy drinks"], ["KDP", "Dr Pepper and Keurig coffee"],
      ["BUD", "Budweiser, Corona and Stella Artois"], ["DEO", "Johnnie Walker, Guinness and Smirnoff"] ] },
    { name: "Snacks and food brands", items: [
      ["MDLZ", "Oreo, Cadbury and Toblerone"], ["HSY", "Hershey's and Reese's"],
      ["GIS", "Cheerios and Pillsbury"], ["KHC", "Heinz ketchup and Kraft mac and cheese"] ] },
    { name: "Groceries", items: [
      ["WMT", "Walmart"], ["COST", "Costco"], ["KR", "Kroger supermarkets"] ] },
  ] },
  { id: "shop", name: "Shopping", icon: "🛍️", groups: [
    { name: "Online", items: [
      ["AMZN", "Amazon: the online store, Prime and AWS"], ["SHOP", "Shopify: lets anyone run an online store"],
      ["EBAY", "eBay"], ["ETSY", "Etsy: handmade and vintage"], ["MELI", "MercadoLibre: Latin America's Amazon"],
      ["BABA", "Alibaba: China's biggest online shops"], ["PDD", "Owns Temu"] ] },
    { name: "Stores", items: [
      ["TGT", "Target"], ["HD", "The Home Depot"], ["LOW", "Lowe's home improvement"],
      ["TJX", "TJ Maxx, Marshalls and HomeGoods"], ["BBY", "Best Buy"], ["ULTA", "Ulta Beauty"] ] },
    { name: "Clothing and sneakers", items: [
      ["NKE", "Nike, Jordan and Converse"], ["LULU", "Lululemon"], ["DECK", "Hoka running shoes and UGG"],
      ["ONON", "On running shoes"], ["CROX", "Crocs"], ["TPR", "Coach and Kate Spade"] ] },
  ] },
  { id: "fun", name: "Entertainment", icon: "🎬", groups: [
    { name: "Streaming and TV", items: [
      ["NFLX", "Netflix"], ["DIS", "Disney, Marvel, Pixar, ESPN and Disney+"] ] },
    { name: "Gaming", items: [
      ["RBLX", "Roblox"], ["TTWO", "Makes GTA and NBA 2K"], ["SONY", "PlayStation, plus TVs and films"],
      ["U", "Unity: the engine behind many mobile games"] ] },
    { name: "Music and live events", items: [
      ["SPOT", "Spotify"], ["LYV", "Live Nation and Ticketmaster"] ] },
    { name: "Sport and betting", items: [
      ["MANU", "Manchester United"], ["DKNG", "DraftKings sports betting"] ] },
  ] },
  { id: "cars", name: "Cars and travel", icon: "🚗", groups: [
    { name: "Electric cars", items: [
      ["TSLA", "Tesla"], ["RIVN", "Rivian electric trucks"], ["LCID", "Lucid electric cars"], ["NIO", "NIO, Chinese electric cars"] ] },
    { name: "Carmakers", items: [
      ["F", "Ford"], ["GM", "General Motors: Chevrolet and Cadillac"], ["TM", "Toyota and Lexus"],
      ["RACE", "Ferrari"], ["STLA", "Jeep, Dodge, Fiat and Peugeot"] ] },
    { name: "Rides and delivery", items: [
      ["UBER", "Uber rides and Uber Eats"], ["LYFT", "Lyft rides"], ["DASH", "DoorDash food delivery"] ] },
    { name: "Planes and airlines", items: [
      ["BA", "Boeing: builds passenger jets"], ["DAL", "Delta Air Lines"], ["UAL", "United Airlines"],
      ["AAL", "American Airlines"], ["LUV", "Southwest Airlines"] ] },
    { name: "Hotels and trips", items: [
      ["ABNB", "Airbnb"], ["BKNG", "Booking.com and Priceline"], ["EXPE", "Expedia and Vrbo"],
      ["MAR", "Marriott hotels"], ["HLT", "Hilton hotels"], ["CCL", "Carnival cruises"], ["RCL", "Royal Caribbean cruises"] ] },
  ] },
  { id: "health", name: "Health", icon: "💊", groups: [
    { name: "Medicine", items: [
      ["LLY", "Eli Lilly: Mounjaro and Zepbound"], ["NVO", "Novo Nordisk: Ozempic and Wegovy"],
      ["PFE", "Pfizer"], ["JNJ", "Johnson & Johnson: medicines and medical devices"],
      ["MRNA", "Moderna vaccines"], ["ABBV", "AbbVie: Humira and Botox"] ] },
    { name: "Healthcare", items: [
      ["UNH", "UnitedHealth: health insurance"], ["ISRG", "Builds robots that help surgeons"],
      ["CVS", "CVS pharmacies"], ["HIMS", "Hims & Hers online health"] ] },
  ] },
  { id: "money", name: "Money", icon: "💳", groups: [
    { name: "Banks", items: [
      ["JPM", "JPMorgan Chase"], ["BAC", "Bank of America"], ["WFC", "Wells Fargo"], ["C", "Citi"], ["GS", "Goldman Sachs"] ] },
    { name: "Payments", items: [
      ["V", "Visa"], ["MA", "Mastercard"], ["AXP", "American Express"], ["PYPL", "PayPal and Venmo"],
      ["XYZ", "Block: Cash App and Square"], ["AFRM", "Affirm: buy now, pay later"] ] },
    { name: "Investing and crypto", items: [
      ["HOOD", "Robinhood trading app"], ["COIN", "Coinbase crypto exchange"], ["MSTR", "Strategy: owns a lot of Bitcoin"],
      ["SCHW", "Charles Schwab investing"], ["BRK.B", "Berkshire Hathaway, Warren Buffett's company"] ] },
  ] },
  { id: "energy", name: "Energy", icon: "⚡", groups: [
    { name: "Oil and gas", items: [
      ["XOM", "ExxonMobil"], ["CVX", "Chevron"], ["SHEL", "Shell"], ["BP", "BP"] ] },
    { name: "Clean energy and nuclear", items: [
      ["NEE", "NextEra: the biggest US wind and solar power"], ["FSLR", "First Solar panels"],
      ["ENPH", "Enphase: home solar equipment"], ["CEG", "Constellation: nuclear power plants"] ] },
  ] },
  { id: "funds", name: "Funds", icon: "🧺", groups: [
    { name: "The whole market", items: [
      ["SPY", "The 500 biggest US companies in one buy"], ["VOO", "The 500 biggest US companies, by Vanguard"],
      ["VTI", "Almost every US company in one buy"], ["QQQ", "The 100 biggest Nasdaq companies, mostly tech"],
      ["DIA", "The 30 companies in the Dow"] ] },
    { name: "Themes", items: [
      ["SMH", "A basket of chip companies"], ["XLE", "A basket of energy companies"], ["ARKK", "Cathie Wood's picks of new tech"],
      ["GLD", "Follows the price of gold"], ["IBIT", "Follows the price of Bitcoin"] ] },
  ] },
];

// Crypto trades around the clock. Kept apart from ALL (the stocks the price job refreshes as stocks).
export const CRYPTO_CAT = { id: "crypto", name: "Crypto", icon: "🪙", crypto: true, groups: [
  { name: "Biggest coins", items: [
    ["BTC-USD", "Bitcoin, the first and biggest"], ["ETH-USD", "Ethereum, runs apps and other tokens"],
    ["SOL-USD", "Solana, fast and cheap transfers"], ["XRP-USD", "XRP, built for sending money"] ] },
  { name: "Popular coins", items: [
    ["DOGE-USD", "Dogecoin, started as a joke"], ["ADA-USD", "Cardano"], ["AVAX-USD", "Avalanche"],
    ["LINK-USD", "Chainlink, brings real-world data to apps"] ] },
] };
export const CRYPTO = CRYPTO_CAT.groups.flatMap((g) => g.items.map(([s]) => s));

export const COLLECTIONS = [
  { name: "AI", icon: "🤖", symbols: ["NVDA", "MSFT", "GOOGL", "META", "PLTR", "AMD", "SMCI", "TSM"] },
  { name: "Streaming", icon: "📺", symbols: ["NFLX", "DIS", "SPOT", "SONY"] },
  { name: "Gaming", icon: "🎮", symbols: ["RBLX", "TTWO", "SONY", "U", "NVDA"] },
  { name: "Sneakers", icon: "👟", symbols: ["NKE", "ONON", "DECK", "CROX", "LULU"] },
  { name: "Fast food", icon: "🍟", symbols: ["MCD", "SBUX", "CMG", "YUM", "DPZ", "QSR", "WING"] },
  { name: "Electric cars", icon: "🔋", symbols: ["TSLA", "RIVN", "LCID", "NIO"] },
  { name: "Social media", icon: "💬", symbols: ["META", "SNAP", "PINS", "RDDT"] },
  { name: "Crypto stocks", icon: "🪙", symbols: ["COIN", "HOOD", "MSTR", "IBIT"] },
];

// What people type → the company behind it.
export const ALIASES = {
  iphone: "AAPL", ipad: "AAPL", macbook: "AAPL", airpods: "AAPL", "apple watch": "AAPL",
  windows: "MSFT", xbox: "MSFT", office: "MSFT", linkedin: "MSFT", outlook: "MSFT",
  google: "GOOGL", youtube: "GOOGL", android: "GOOGL", gmail: "GOOGL", alphabet: "GOOGL",
  facebook: "META", instagram: "META", whatsapp: "META", threads: "META",
  "prime video": "AMZN", aws: "AMZN", alexa: "AMZN", kindle: "AMZN", "whole foods": "AMZN",
  chatgpt: "MSFT", openai: "MSFT", geforce: "NVDA",
  coke: "KO", "coca cola": "KO", "coca-cola": "KO", sprite: "KO", fanta: "KO",
  pepsi: "PEP", gatorade: "PEP", doritos: "PEP", lays: "PEP", "lay's": "PEP",
  monster: "MNST", "red bull": "MNST", "dr pepper": "KDP", keurig: "KDP",
  budweiser: "BUD", corona: "BUD", stella: "BUD", guinness: "DEO", "johnnie walker": "DEO", smirnoff: "DEO",
  oreo: "MDLZ", cadbury: "MDLZ", toblerone: "MDLZ", reeses: "HSY", "reese's": "HSY", heinz: "KHC",
  kfc: "YUM", "taco bell": "YUM", "pizza hut": "YUM", "burger king": "QSR", popeyes: "QSR", "tim hortons": "QSR",
  "mcdonalds": "MCD", "mcdonald's": "MCD", dominos: "DPZ", "domino's": "DPZ",
  temu: "PDD", aliexpress: "BABA", "tj maxx": "TJX", marshalls: "TJX", homegoods: "TJX",
  jordan: "NKE", converse: "NKE", hoka: "DECK", ugg: "DECK", "on running": "ONON", coach: "TPR", "kate spade": "TPR",
  marvel: "DIS", pixar: "DIS", espn: "DIS", "disney+": "DIS", "star wars": "DIS",
  gta: "TTWO", rockstar: "TTWO", "nba 2k": "TTWO", playstation: "SONY", ps5: "SONY", ticketmaster: "LYV",
  "man united": "MANU", "man utd": "MANU",
  chevy: "GM", chevrolet: "GM", cadillac: "GM", lexus: "TM", toyota: "TM", jeep: "STLA", dodge: "STLA",
  fiat: "STLA", peugeot: "STLA", mustang: "F", "uber eats": "UBER", doordash: "DASH",
  "booking.com": "BKNG", priceline: "BKNG", vrbo: "EXPE",
  ozempic: "NVO", wegovy: "NVO", mounjaro: "LLY", zepbound: "LLY", botox: "ABBV", humira: "ABBV",
  chase: "JPM", venmo: "PYPL", "cash app": "XYZ", square: "XYZ", amex: "AXP",
  bitcoin: "BTC-USD", btc: "BTC-USD", ethereum: "ETH-USD", eth: "ETH-USD", ether: "ETH-USD", solana: "SOL-USD", sol: "SOL-USD",
  ripple: "XRP-USD", xrp: "XRP-USD", dogecoin: "DOGE-USD", doge: "DOGE-USD", cardano: "ADA-USD", ada: "ADA-USD",
  avalanche: "AVAX-USD", avax: "AVAX-USD", chainlink: "LINK-USD", "bitcoin etf": "IBIT", coinbase: "COIN", buffett: "BRK.B", berkshire: "BRK.B",
  "s&p": "SPY", "s&p 500": "SPY", sp500: "SPY", "s and p": "SPY", nasdaq: "QQQ", dow: "DIA", gold: "GLD",
};

/* ── derived lookups ── */
export const INFO = {};   // symbol → { line, cat, group }
for (const c of CATS) for (const g of c.groups) for (const [s, line] of g.items) if (!INFO[s]) INFO[s] = { line, cat: c, group: g.name };
export const ALL = Object.keys(INFO);
for (const g of CRYPTO_CAT.groups) for (const [s, line] of g.items) INFO[s] = { line, cat: CRYPTO_CAT, group: g.name, crypto: true };

/** Catalog matches for a typed query: product names first, then companies whose line or group fits. */
export function catalogMatches(q) {
  const t = q.trim().toLowerCase();
  if (t.length < 2) return [];
  const out = [], seen = new Set(), add = (s, why) => { if (!seen.has(s) && INFO[s]) { seen.add(s); out.push({ symbol: s, why }); } };
  for (const [k, s] of Object.entries(ALIASES)) if (k === t || (t.length >= 3 && k.startsWith(t))) add(s, k);
  if (t.length >= 3) {
    for (const s of ALL) {
      const i = INFO[s];
      if (i.line.toLowerCase().includes(t) || i.group.toLowerCase().includes(t) || i.cat.name.toLowerCase().includes(t)) add(s, null);
    }
    for (const c of COLLECTIONS) if (c.name.toLowerCase().includes(t)) c.symbols.forEach((s) => add(s, null));
  }
  return out;
}

/** How a symbol is shown: coins without their "-USD". */
export const label = (s) => String(s ?? "").replace(/-USD$/, "");
export const isCrypto = (s) => /-USD$/.test(String(s ?? ""));
