const fs = require('fs'),
  assert = require('node:assert/strict')
const local = require('module').createRequire(process.cwd() + '/package.json')
const React = local('react'),
  ts = local('typescript'),
  { renderToStaticMarkup: render } = local('react-dom/server')
const primitive = ({ children, accessibilityLabel, onPress }) => {
  if (onPress && accessibilityLabel) buttons.set(accessibilityLabel, onPress)
  return React.createElement('div', null, children)
}
const animated = {
  Value: class {
    interpolate() {
      return 1
    }
  },
  multiply: () => 1,
  View: primitive,
}
const buttons = new Map()
let mode = 'light',
  page = 'welcome',
  address,
  section = 'Market',
  copied,
  shared,
  external,
  initialRange
const rn = {
  View: primitive,
  Text: primitive,
  Pressable: primitive,
  Animated: animated,
  ActivityIndicator: primitive,
  StyleSheet: { create: (x) => x },
  ScrollView: primitive,
  SafeAreaView: primitive,
  Modal: primitive,
  Image: primitive,
  RefreshControl: primitive,
  TextInput: primitive,
  useColorScheme: () => mode,
  PanResponder: { create: () => ({ panHandlers: {} }) },
  useSafeAreaInsets: () => ({ top: 36, bottom: 22 }),
  TurboModuleRegistry: {
    getEnforcing: () => ({
      setString: (v) => {
        copied = v
      },
    }),
  },
  Share: {
    share: async ({ message }) => {
      shared = message
    },
  },
  Linking: {
    openURL: async (url) => {
      external = url
    },
  },
  Platform: { OS: 'android' },
  KeyboardAvoidingView: primitive,
}
const svg = { __esModule: true, default: primitive }
for (const k of ['Defs', 'Circle', 'LinearGradient', 'Path', 'Rect', 'Stop', 'RadialGradient']) svg[k] = primitive
const memo = new Map()
const mockStorage = { getBoolean: () => false, getString: (k) => memo.get(k), set: (k, v) => memo.set(k, v) }
let data
const archive = local('./src/features/briefing/replay.json')
const libs = {
  './replay.json': archive,
  'react-native': rn,
  'react-native-safe-area-context': rn,
  'react-native-svg': svg,
  '@wallet-ui/react-native-kit': { useMobileWallet: () => ({ account: address ? { address } : undefined }) },
  '@expo/vector-icons/Ionicons': primitive,
  '@solana/kit': local('@solana/kit'),
  'react-native-mmkv': { createMMKV: () => mockStorage },
  '@/features/wallet/data-access/mainnet-rpc': {},
  '@tanstack/react-query': {
    useQueries: () => [{ data }, { error: { message: 'failure' }, isError: true }],
    useQuery: ({ queryKey }) =>
      queryKey[0] === 'search' ? {} : { data: { sol: 1, balances: new Map([[data.token.mint, 1]]) } },
  },
}
for (const name of [
  'theme',
  'briefing-data',
  'format',
  'morning',
  'copy',
  'range',
  'wallet-card',
  'market-chart',
  'blind-spots',
  'details',
  'briefing-screen',
]) {
  let source = fs.readFileSync(
    'src/features/briefing/' +
      name +
      (['theme', 'briefing-data', 'format', 'blind-spots'].includes(name) ? '.ts' : '.tsx'),
    'utf8',
  )
  source = source
    .replace("storage.getBoolean('morning-ready') ? 'Home' : 'welcome'", 'getPage()')
    .replace('useState<Section>(initialSection)', 'useState<Section>(getSection())')
  const js = ts.transpileModule(source, {
    compilerOptions: {
      esModuleInterop: true,
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText
  const out = {}
  new Function('require', 'exports', 'getPage', 'getSection', js)(
    (n) => libs[n] || local(n),
    out,
    () => page,
    () => section,
  )
  libs['./' + name] = out
}
const api = libs['./briefing-data']
api.saveWatchlist(api.popular.map((t) => t.mint))
assert.equal(api.readWatchlist().length, 6)
data = {
  token: api.popular[0],
  window: { start: '2026-12-14T00:00:00Z', end: '2026-12-14T08:00:00Z' },
  market: {
    prices: [1, 3, 2, 4, null, 9, 10, 5, 8],
    hourly: [1, 2, 1, 1, 1, 1, 1, 1],
    priceChangePercent: 0.35,
    hoursCovered: 8,
    previousHoursCovered: 8,
    startPriceUsd: 1,
    endPriceUsd: 1.0035,
    volumeChangePercent: 40,
    previousVolumeUsd: 1400,
    volumeUsd: 1960,
  },
  liquidity: { events: [], status: 'unsupported' },
  pool: { name: 'Example', dex: 'Example', url: 'https://example.com' },
  highlights: [{ kind: 'volume' }],
}
for (mode of ['light', 'dark']) {
  for (const [key, expected] of Object.entries({
    replay: 'Historical replay',
    welcome: 'Get started now',
    connect: 'Skip and choose tokens',
    pick: 'See my briefing',
    Search: 'Following',
    Home: 'Trading volume',
    Profile: 'Holdings',
  })) {
    page = key
    address = page === 'Profile' ? api.SOL : undefined
    const screen = render(React.createElement(libs['./briefing-screen'].BriefingScreen))
    assert.ok(screen.includes(expected), page)
    if (page === 'replay') {
      for (const b of archive) assert.ok(screen.includes(b.token.symbol))
      assert.ok(screen.includes('CoinGecko'))
      assert.ok(screen.includes('Price blind spots'))
      assert.ok(screen.includes('See all 3 blind spots'))
      buttons.get('Share evidence for $WIF')()
      assert.match(shared, /45.0 pp/)
      assert.match(shared, /Historical replay/)
      assert.match(shared, /CoinGecko/)
    }
    if (page === 'Home') {
      assert.ok(screen.includes('Dismiss'))
      assert.ok(screen.includes('Price blind spots'))
    }
  }
  for (section of ['Market', 'Liquidity', 'Swaps', 'Holders']) {
    const screen = render(React.createElement(libs['./details'].Details, { data }))
    for (const row of archive) {
      const preview = render(React.createElement(libs['./details'].Details, { data: row, archived: true }))
      assert.ok(preview.includes('Historical replay') && !preview.includes('Custom'))
      assert.ok(!/NaN|undefined|Infinity/.test(preview))
    }
    assert.ok(screen.includes('Custom') && screen.includes('CoinGecko'))
    if (section === 'Market') assert.ok(screen.includes('Opening price'))
  }
  buttons.get('Copy mint address')()
  assert.equal(copied, archive.at(-1).token.mint)
  buttons.get('Open pool on GeckoTerminal')()
  assert.equal(external, archive.at(-1).pool.url)
  assert.ok(
    render(
      React.createElement(libs['./range'].Calendar, {
        initial: { start: Date.parse(data.window.start), end: Date.parse(data.window.end) },
      }),
    ).includes('Apply range'),
  )
}
const { blindSpots, evidenceReceipt } = libs['./blind-spots']
const pengu = archive.find((b) => b.token.symbol === 'PENGU')
const wif = archive.find((b) => b.token.symbol === '$WIF')
assert.equal(blindSpots(pengu)[0].comparison, '+71.47%')
assert.equal(blindSpots(wif)[0].section, 'Swaps')
assert.match(evidenceReceipt(blindSpots(pengu)[0]), /2026-12-14T06:00:00.000Z/)
assert.equal(blindSpots({ ...pengu, market: { ...pengu.market, hoursCovered: 7 } }).length, 0)
assert.equal(blindSpots({ ...pengu, market: { ...pengu.market, priceChangePercent: 8 } }).length, 0)
assert.equal(blindSpots({ ...pengu, market: { ...pengu.market, previousHoursCovered: 7 } }).length, 0)
assert.equal(blindSpots({ ...wif, sellPressure: { ...wif.sellPressure, status: 'partial' } }).length, 0)
const time = libs['./range']
process.env.TZ = 'Asia/Kolkata'
assert.equal(time.clock('2026-01-02T00:00:00Z'), '05:30')
assert.equal(
  time.localTime({ year: 2026, month: 0, day: 2, hour: '05', minute: '30', original: 0 }),
  Date.parse('2026-01-02T00:00:00Z'),
)
process.env.TZ = 'Europe/Berlin'
assert.ok(Number.isNaN(time.localTime({ year: 2026, month: 2, day: 29, hour: '02', minute: '30', original: 0 })))
console.log(
  'Simulated light/dark render, seven screens and six archived reports, calendar, all evidence tabs, clipboard, pool link, time zones and DST checks passed',
)
