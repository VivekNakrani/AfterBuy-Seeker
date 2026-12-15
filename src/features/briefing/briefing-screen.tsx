import Ionicons from '@expo/vector-icons/Ionicons'
import { useQueries, useQuery } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { Copy } from './copy'
import { useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  AppState,
  BackHandler,
  Keyboard,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  Linking,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { WalletCard } from './wallet-card'
import {
  fetchBriefing,
  fetchWallet,
  popular,
  readWatchlist,
  saveWatchlist,
  searchTokens,
  storage,
  type Briefing,
  type Token,
} from './briefing-data'
import { Details, stories, symbol } from './details'
import { blindSpots, evidenceReceipt, type EvidenceSection } from './blind-spots'
import { compact, money, short, pct } from './format'
import { clock, day, zone } from './range'
import { Coin, Fade, Loading, Mark, Rise, Spark, Sunshine, TapIcon, Sky } from './morning'
import { navy, dark, light, apricot, tone, useColors, type Palette, fonts } from './theme'

const archive = require('./replay.json') as Briefing[]
type Screen = 'replay' | 'welcome' | 'connect' | 'pick' | 'Home' | 'Search' | 'Profile'
function Button({ label, run, disabled = false }: { label: string; run: () => void; disabled?: boolean }) {
  const s = useStyles()
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      accessibilityState={{ disabled }}
      onPress={run}
      style={({ pressed }) => [s.button, disabled && { opacity: 0.48 }, pressed && s.press]}
    >
      <Text style={s.buttonText}>{label}</Text>
      <View style={s.arrow}>
        <Ionicons name="arrow-forward" color={apricot} size={22} />
      </View>
    </Pressable>
  )
}
function Welcome({ next, preview }: { next: () => void; preview: () => void }) {
  const s = useStyles()
  const c = useColors()
  return (
    <SafeAreaView style={s.page}>
      <Sky />
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: 'space-between',
          paddingVertical: 18,
        }}
      >
        <View style={[s.row, { alignSelf: 'center' }]}>
          <Mark size={42} />
          <Text style={s.brand}>Afterbuy</Text>
        </View>
        <View style={{ maxWidth: 460, width: '100%', alignSelf: 'center' }}>
          <Sunshine />
        </View>
        <View style={{ paddingHorizontal: 24 }}>
          <Rise>
            <Text style={s.hero}>
              While you{'\n'}were <Text style={{ color: c.accent }}>away.</Text>
            </Text>
            <Text style={[s.body, { marginTop: 16, marginBottom: 28 }]}>
              Catch up on price moves, big holders and liquidity across your tokens in one morning briefing.
            </Text>
            <Button label="Get started now" run={next} />
            <Pressable accessibilityRole="button" onPress={preview} style={s.pad}>
              <Text style={[s.label, { textAlign: 'center' }]}>Explore a sample briefing</Text>
            </Pressable>
          </Rise>
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

function Finder({
  picking,
  watch,
  toggle,
  finish,
  known,
}: {
  picking: boolean
  watch: string[]
  toggle: (token: Token) => void
  finish: () => void
  known: Map<string, Token>
}) {
  const insets = useSafeAreaInsets()
  const [input, setInput] = useState('')
  const query = input.trim()
  const [term, setTerm] = useState('')
  const s = useStyles()
  const c = useColors()
  useEffect(() => {
    const timer = setTimeout(() => setTerm(query), 350)
    return () => clearTimeout(timer)
  }, [query])
  const result = useQuery({
    queryKey: ['search', term],
    enabled: !!term && query === term,
    staleTime: 120000,
    queryFn: ({ signal }) => searchTokens(term, signal),
  })
  const selected = new Set(watch)
  const local = [...known.values()].filter(
    (t) => t.mint === query || [t.name, t.symbol].some((v) => v?.toLowerCase().includes(query.toLowerCase())),
  )
  const matches = new Map<string, Token>()
  for (const t of [...local, ...(term === query ? (result.data ?? []) : [])]) matches.set(t.mint, t)
  const pending = query !== term || result.isFetching
  function row(token: Token) {
    const checked = selected.has(token.mint)
    return (
      <Pressable
        key={token.mint}
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        onPress={() => toggle(token)}
        style={({ pressed }) => [s.item, pressed && s.press]}
      >
        <Coin data={{ token }} mint={token.mint} />
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={s.label} numberOfLines={1}>
            {token.symbol || short(token.mint)} <Text style={s.small}>{token.name}</Text>
          </Text>
          <Text selectable style={s.small}>
            {short(token.mint)}
          </Text>
        </View>
        <View style={[s.round, checked && { backgroundColor: apricot, borderColor: apricot }]}>
          <Ionicons name={checked ? 'checkmark' : 'add'} size={19} color={checked ? navy : c.ink} />
        </View>
      </Pressable>
    )
  }
  return (
    <View style={[s.fill, { paddingHorizontal: 20, paddingBottom: picking ? insets.bottom : 0 }]}>
      <Text style={s.title}>{picking ? 'Pick your tokens' : 'Search'}</Text>
      {picking && <Text style={s.body}>Choose at least three for your first briefing.</Text>}
      <View style={s.input}>
        <Ionicons name="search" color={c.muted} size={20} />
        <TextInput
          autoCorrect={false}
          autoCapitalize="none"
          value={input}
          onChangeText={setInput}
          returnKeyType="search"
          onSubmitEditing={() => setTerm(query)}
          placeholder="Token name, symbol or mint"
          placeholderTextColor={c.muted}
          accessibilityLabel="Find a Solana token"
          style={[s.body, { color: c.ink, flex: 1, paddingVertical: 12 }]}
        />
        {!!input && <TapIcon icon="close-circle" label="Clear search" onPress={() => setInput('')} />}
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: picking ? 26 : 104 + insets.bottom }}
      >
        {query ? (
          <>
            <View style={s.between}>
              <Text style={s.heading}>Solana tokens</Text>
              {pending && <ActivityIndicator color={c.accent} />}
            </View>
            {[...matches.values()].map(row)}
            {!pending &&
              (result.isError ? (
                <Pressable style={s.pad} onPress={() => void result.refetch()}>
                  <Text style={s.body}>Search unavailable. Tap to retry.</Text>
                </Pressable>
              ) : (
                !matches.size && <Text style={s.body}>No match. Try a full Solana mint address.</Text>
              ))}
          </>
        ) : (
          <>
            {!!watch.length && (
              <>
                <Text style={s.heading}>Following · {watch.length}</Text>
                {watch.map((mint) => row(known.get(mint) ?? { mint, symbol: null }))}
              </>
            )}
            {popular.some((t) => !selected.has(t.mint)) && (
              <>
                <Text style={s.heading}>Popular on Solana</Text>
                {popular.filter((t) => !selected.has(t.mint)).map(row)}
              </>
            )}
          </>
        )}
        <Attribution />
      </ScrollView>
      {picking && (
        <View style={{ paddingVertical: 12 }}>
          <Button
            label={watch.length >= 3 ? 'See my briefing · ' + watch.length : 'Choose ' + (3 - watch.length) + ' more'}
            disabled={watch.length < 3}
            run={finish}
          />
        </View>
      )}
    </View>
  )
}

type Open = (data: Briefing, section?: EvidenceSection, volume?: boolean) => void
function Attribution() {
  const c = useColors()
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel="Market data by CoinGecko"
      onPress={() => void Linking.openURL('https://www.coingecko.com/en/api').catch(() => {})}
    >
      <Text
        style={{ color: c.muted, fontFamily: fonts.medium, fontSize: 12, textAlign: 'center', paddingVertical: 12 }}
      >
        Market data by CoinGecko ↗
      </Text>
    </Pressable>
  )
}
function BlindSpotRadar({ tokens, open }: { tokens: Briefing[]; open: Open }) {
  const [expanded, setExpanded] = useState(false)
  const spots = tokens.flatMap((data) => blindSpots(data).slice(0, 1)).sort((a, b) => b.score - a.score)
  if (!spots.length) return null
  return (
    <View style={{ backgroundColor: navy, borderRadius: 24, padding: 16, gap: 12, marginTop: 16, marginBottom: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
        <Ionicons name="scan-outline" color={apricot} size={22} />
        <Text style={{ color: '#FFF8E7', fontFamily: fonts.bold, fontSize: 20, flex: 1 }}>Price blind spots</Text>
        <View style={{ backgroundColor: apricot, borderRadius: 12, paddingHorizontal: 9, paddingVertical: 4 }}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 13, color: navy }}>{spots.length} found</Text>
        </View>
      </View>
      <Text style={{ fontSize: 13, lineHeight: 19, fontFamily: fonts.regular, color: '#D6E4F3' }}>
        Price moved 3% or less. Look at what changed underneath.
      </Text>
      {(expanded ? spots : spots.slice(0, 1)).map((spot) => (
        <View
          key={spot.data.token.mint}
          style={{ padding: 13, borderRadius: 18, backgroundColor: '#FFFFFF12', gap: 9 }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={'Inspect price blind spot for ' + symbol(spot.data)}
            onPress={() => open(spot.data, spot.section, spot.section === 'Market')}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <Text style={{ color: 'white', fontFamily: fonts.bold, fontSize: 15 }}>{symbol(spot.data)}</Text>
              <Text style={{ color: '#D6E4F3', fontFamily: fonts.medium, fontSize: 12 }}>{spot.data.pool.dex}</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 10, marginBottom: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 12, color: '#D6E4F3', fontFamily: fonts.medium }}>Price</Text>
                <Text
                  style={{ fontSize: 24, color: '#F7FAFF', fontFamily: fonts.bold }}
                  adjustsFontSizeToFit
                  numberOfLines={1}
                >
                  {pct(spot.data.market.priceChangePercent)}
                </Text>
              </View>
              <View style={{ width: 1, height: 35, backgroundColor: '#FFFFFF26' }} />
              <View style={{ flex: 1.55 }}>
                <Text style={{ fontSize: 12, color: '#D6E4F3', fontFamily: fonts.medium }}>{spot.metric}</Text>
                <Text
                  style={{ fontSize: 24, color: apricot, fontFamily: fonts.bold }}
                  adjustsFontSizeToFit
                  numberOfLines={1}
                >
                  {spot.comparison}
                </Text>
              </View>
            </View>
            <Text style={{ fontSize: 12, lineHeight: 18, color: '#D6E4F3', fontFamily: fonts.regular }}>
              {spot.evidence}
            </Text>
            <Text style={{ fontSize: 11, color: '#D6E4F3', fontFamily: fonts.regular, marginTop: 4 }}>
              {day(spot.data.window.end)} · {clock(spot.data.window.start)} – {clock(spot.data.window.end)}
            </Text>
          </Pressable>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={'Open evidence for ' + symbol(spot.data)}
              onPress={() => open(spot.data, spot.section, spot.section === 'Market')}
              style={{ paddingVertical: 7 }}
            >
              <Text style={{ color: apricot, fontFamily: fonts.bold, fontSize: 13 }}>Inspect evidence →</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={'Share evidence for ' + symbol(spot.data)}
              onPress={() =>
                void Share.share({ message: evidenceReceipt(spot) }).catch(() =>
                  Alert.alert('Unable to share evidence'),
                )
              }
              style={{ padding: 7 }}
            >
              <Ionicons name="share-social-outline" size={19} color="#D6E4F3" />
            </Pressable>
          </View>
        </View>
      ))}
      {spots.length > 1 && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          style={{ padding: 9, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 }}
          onPress={() => setExpanded(!expanded)}
        >
          <Text style={{ fontSize: 14, color: apricot, fontFamily: fonts.bold }}>
            {expanded ? 'Show top blind spot' : 'See all ' + spots.length + ' blind spots'}
          </Text>
          <Ionicons color={apricot} name={expanded ? 'chevron-up' : 'chevron-down'} size={15} />
        </Pressable>
      )}
      <Text style={{ fontSize: 11, color: '#D6E4F3', fontFamily: fonts.regular }}>
        Market data by CoinGecko · observed changes
      </Text>
    </View>
  )
}
function Digest({ tokens, open }: { tokens: Briefing[]; open: Open }) {
  const [direction, setDirection] = useState(0)
  const c = useColors()
  const s = useStyles()
  const rows = tokens
    .map((data) => ({
      data,
      lead: stories(data).sort((a, b) => b.score - a.score)[0],
    }))
    .sort((a, b) => (b.lead?.score ?? 0) - (a.lead?.score ?? 0))
  const report = tokens[0]
  if (!report) return null
  const filter = (sign: number) =>
    rows.filter(({ data }) => !sign || Math.sign(data.market.priceChangePercent ?? 0) === sign)
  return (
    <>
      <View style={s.between}>
        <Text style={s.small}>
          {report.replay ? 'Replay  ' : ''}
          {clock(report.window.start)} – {clock(report.window.end)} {zone(Date.parse(report.window.end))}
        </Text>
        <Text style={s.small}>
          {tokens.length} {tokens.length === 1 ? 'token' : 'tokens'}
        </Text>
      </View>
      <BlindSpotRadar tokens={tokens} open={open} />
      <View style={[s.row, { marginVertical: 14 }]}>
        {[1, -1].map((sign) => {
          const count = filter(sign).length
          const active = direction === sign
          return (
            <Pressable
              key={sign}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setDirection(active ? 0 : sign)}
              style={({ pressed }) => [
                s.tile,
                active && { backgroundColor: apricot, borderColor: apricot },
                pressed && s.press,
              ]}
            >
              <Ionicons
                name={sign > 0 ? 'trending-up' : 'trending-down'}
                color={active ? navy : tone(sign, c)}
                size={22}
              />
              <Text style={[s.label, { color: active ? navy : c.ink }]}>
                {count} {sign > 0 ? 'up' : 'down'}
              </Text>
            </Pressable>
          )
        })}
      </View>
      <Fade key={direction}>
        {!filter(direction).length && (
          <Pressable onPress={() => setDirection(0)} style={s.pad}>
            <Text style={s.body}>No matches. Show all tokens</Text>
          </Pressable>
        )}
        {filter(direction).map(({ data, lead }) => {
          const delta = data.market.priceChangePercent
          return (
            <Pressable
              key={data.token.mint}
              accessibilityRole="button"
              onPress={() => open(data)}
              style={({ pressed }) => [s.panel, pressed && s.press]}
            >
              <View style={s.row}>
                <Coin data={data} mint={data.token.mint} />
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={s.label}>
                    {symbol(data)}
                  </Text>
                  <Text style={s.small} numberOfLines={1}>
                    {data.token.name || short(data.token.mint)}
                  </Text>
                </View>
                <Spark values={data.market.prices} delta={delta} width={66} />
                <View style={{ alignItems: 'flex-end', maxWidth: '35%' }}>
                  <Text style={s.label} adjustsFontSizeToFit numberOfLines={1}>
                    {money(data.market.endPriceUsd)}
                  </Text>
                  <Text style={[s.small, { fontFamily: fonts.bold, color: tone(delta, c) }]}>{pct(delta)}</Text>
                </View>
              </View>
              <View
                style={[
                  s.row,
                  {
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderColor: c.line,
                    paddingTop: 12,
                  },
                ]}
              >
                <Text style={[s.small, { flex: 1, color: lead ? c.ink : c.muted }]}>
                  {lead?.title ??
                    (data.market.volumeChangePercent === null
                      ? 'Limited market data'
                      : 'Trading volume ' + pct(data.market.volumeChangePercent))}
                </Text>
                {lead && (lead.section === 'Liquidity' || lead.section === 'Holders') && (
                  <Text style={[s.small, { maxWidth: '44%' }]} numberOfLines={1}>
                    {lead.note}
                  </Text>
                )}
                <Ionicons name="chevron-forward" color={c.muted} size={15} />
              </View>
            </Pressable>
          )
        })}
      </Fade>
      <Attribution />
    </>
  )
}

const tabs = [
  { name: 'Home', icon: 'home' },
  { name: 'Search', icon: 'search' },
] as const
function rememberedTokens(): Token[] {
  try {
    return JSON.parse(storage.getString('token-info') ?? '[]')
  } catch {
    return []
  }
}
export function BriefingScreen() {
  const s = useStyles()
  const c = useColors()
  const insets = useSafeAreaInsets()
  const { account, connect, disconnect } = useMobileWallet()
  const [guest, setGuest] = useState(() => storage.getBoolean('guest-mode') ?? false)
  const owner = guest ? undefined : account?.address
  const [watch, setWatch] = useState(readWatchlist)
  const [extra, setExtra] = useState(rememberedTokens)
  const [screen, setScreen] = useState<Screen>(() => (storage.getBoolean('morning-ready') ? 'Home' : 'welcome'))
  const [detail, setDetail] = useState<{ data: Briefing; section: EvidenceSection; volume: boolean } | null>(null)
  const [dismissed, setDismissed] = useState<string[]>([])
  const [walletHidden, hideWalletError] = useState(false)
  const [busy, setBusy] = useState(false)
  const [showFailures, setShowFailures] = useState(false)
  const [previous, setPrevious] = useState<Screen>('Home')
  const started = screen !== 'replay' && screen !== 'pick' && screen !== 'welcome' && screen !== 'connect'
  const wallet = useQuery({
    queryKey: ['balances', owner],
    enabled: !!owner && started,
    staleTime: 60000,
    queryFn: ({ signal }) => {
      if (!owner) throw new Error('Connect your wallet first.')
      return fetchWallet(owner, signal)
    },
  })
  const balances = owner ? wallet.data?.balances : undefined
  const mints = started ? [...new Set([...watch, ...(balances?.keys() ?? [])])] : []
  const queries = useQueries({
    queries: mints.map((mint) => ({
      queryKey: ['briefing', mint],
      staleTime: 5 * 60_000,
      queryFn: ({ signal }: { signal: AbortSignal }) => fetchBriefing(mint, signal),
    })),
  })
  const tokens = queries.flatMap((q) => (q.data ? [q.data] : []))
  const reports = new Map(tokens.map((b) => [b.token.mint, b]))
  const known = new Map([...popular, ...extra, ...tokens.map((b) => b.token)].map((t) => [t.mint, t]))
  const failed = queries.flatMap((q, i) =>
    q.isError && !dismissed.includes(mints[i]) ? [{ mint: mints[i], message: q.error.message }] : [],
  )
  const loading = queries.some((q) => q.isFetching) || wallet.isFetching
  const valued = tokens.flatMap((b) => {
    const amount = balances?.get(b.token.mint)
    const price = b.market.endPriceUsd
    return amount && price !== null && !b.replay ? [amount * price] : []
  })
  const total = valued.reduce((sum, value) => sum + value, 0)
  function refresh() {
    setDismissed([])
    hideWalletError(false)
    if (owner) void wallet.refetch()
    for (const q of queries) void q.refetch()
  }
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state !== 'active' || !started) return
      if (owner && wallet.isStale) void wallet.refetch()
      for (const q of queries) if (q.isStale) void q.refetch()
    })
    return () => listener.remove()
  }, [queries, started, owner, wallet])
  function go(next: Screen) {
    Keyboard.dismiss()
    if (next === 'Profile') setPrevious(screen)
    setScreen(next)
  }
  function back() {
    switch (screen) {
      case 'replay':
        go(storage.getBoolean('morning-ready') ? 'Home' : 'welcome')
        return true
      case 'Profile':
        go(previous)
        return true
      case 'Search':
        go('Home')
        return true
      case 'connect':
        go('welcome')
        return true
      case 'pick':
        go('connect')
        return true
      default:
        return false
    }
  }
  useEffect(() => {
    const handler = BackHandler.addEventListener('hardwareBackPress', back)
    return () => handler.remove()
  })
  function finish(asGuest = true) {
    storage.set('guest-mode', asGuest)
    setGuest(asGuest)
    storage.set('morning-ready', true)
    go('Home')
  }
  function toggle(token: Token) {
    if (!owner && screen === 'Search' && watch.includes(token.mint) && watch.length <= 3) {
      Alert.alert('Keep three tokens', 'Add another token first, then remove this one.')
      return
    }
    const next = watch.includes(token.mint) ? watch.filter((m) => m !== token.mint) : [...watch, token.mint]
    const metadata = next.map((m) => (m === token.mint ? token : (known.get(m) ?? { mint: m, symbol: null })))
    saveWatchlist(next)
    storage.set('token-info', JSON.stringify(metadata))
    setWatch(next)
    setExtra(metadata)
  }
  async function walletAction(action: 'connect' | 'disconnect') {
    if (busy) return
    setBusy(true)
    try {
      if (action === 'connect') {
        if (!account) await connect()
        finish(false)
      } else {
        await disconnect()
        hideWalletError(false)
        if (watch.length < 3) {
          storage.set('morning-ready', false)
          go('pick')
        } else go('Home')
      }
    } catch (error) {
      Alert.alert('Wallet request stopped', error instanceof Error ? error.message : 'Please try again.')
    } finally {
      setBusy(false)
    }
  }
  const open: Open = (data, section = 'Market', volume = false) => setDetail({ data, section, volume })
  const profile = screen === 'Profile'
  const main = screen === 'Home' || screen === 'Search'
  if (screen === 'welcome') return <Welcome next={() => go('connect')} preview={() => go('replay')} />
  if (screen === 'replay')
    return (
      <SafeAreaView style={s.page}>
        <Sky />
        <View style={[s.row, { paddingHorizontal: 16 }]}>
          <TapIcon icon="arrow-back" label="Exit replay" onPress={back} />
          <Text style={s.label}>Historical replay</Text>
        </View>
        <ScrollView contentContainerStyle={[s.content, { paddingTop: 10, paddingBottom: 40 }]}>
          <Text style={s.title}>While you were away</Text>
          <Text style={[s.body, { marginBottom: 12 }]}>
            Dec 14, 2026 · Archived CoinGecko data. Tap a token to see the evidence.
          </Text>
          <Digest tokens={archive} open={open} />
        </ScrollView>
        {detail && (
          <Details
            data={detail.data}
            initialSection={detail.section}
            initialVolume={detail.volume}
            archived
            close={() => setDetail(null)}
          />
        )}
      </SafeAreaView>
    )
  const walletPrompt = (
    <Rise>
      <View style={{ marginHorizontal: -20 }}>
        <Sunshine compact />
      </View>
      <View style={s.intro}>
        <View style={s.walletIcon}>
          <Ionicons name="wallet-outline" size={40} color={navy} />
        </View>
        <Text style={s.title}>Connect your wallet</Text>
        <Text style={s.body}>Get a briefing for the tokens you hold on Solana.</Text>
        <Button
          label={busy ? 'Opening wallet…' : owner ? 'Use ' + short(owner) : 'Connect wallet'}
          disabled={busy}
          run={() => void walletAction('connect')}
        />
        {screen === 'connect' && (
          <Pressable disabled={busy} style={s.pad} onPress={() => go('pick')}>
            <Text style={s.label}>Skip and choose tokens</Text>
          </Pressable>
        )}
      </View>
    </Rise>
  )
  const walletError =
    owner && wallet.isError && !walletHidden ? (
      <View style={s.panel}>
        <Text style={s.body}>
          Couldn’t load wallet balances from Solana RPC. Check your internet connection and retry.
        </Text>
        <View style={s.between}>
          <Pressable onPress={() => void wallet.refetch()} style={s.pad}>
            <Text style={s.label}>Retry</Text>
          </Pressable>
          <Pressable onPress={() => hideWalletError(true)} style={s.pad}>
            <Text style={s.label}>Dismiss</Text>
          </Pressable>
        </View>
      </View>
    ) : null
  const topPad = insets.top + 64
  return (
    <View style={s.page}>
      <Sky />
      <View style={[s.top, { paddingTop: insets.top + 8 }, screen === 'Home' && s.overlay]} pointerEvents="box-none">
        {main ? (
          <View />
        ) : (
          <View style={s.row}>
            <TapIcon icon="arrow-back" label="Back" onPress={back} />
            {profile && <Text style={s.label}>Profile</Text>}
          </View>
        )}
        {main && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Profile and wallet"
            onPress={() => go('Profile')}
            style={({ pressed }) => [s.profile, pressed && s.press]}
          >
            <Ionicons name="person-outline" color={c.ink} size={20} />
            {!!owner && <View style={[s.dot, { backgroundColor: c.positive }]} />}
          </Pressable>
        )}
      </View>
      {screen === 'Search' || screen === 'pick' ? (
        <Finder
          key={screen}
          picking={screen === 'pick'}
          known={known}
          watch={watch}
          toggle={toggle}
          finish={() => finish(true)}
        />
      ) : (
        <ScrollView
          key={screen}
          contentContainerStyle={[s.content, { paddingBottom: (main ? 106 : 28) + insets.bottom }]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            screen === 'Home' || profile ? (
              <RefreshControl
                progressViewOffset={main ? topPad : 0}
                refreshing={loading && !!tokens.length}
                colors={[c.accent]}
                progressBackgroundColor={c.surface}
                onRefresh={refresh}
              />
            ) : undefined
          }
        >
          {screen === 'connect' && walletPrompt}
          {profile &&
            (owner ? (
              <Rise>
                <WalletCard
                  owner={owner}
                  sol={wallet.data?.sol}
                  count={balances?.size}
                  priced={valued.length}
                  total={total}
                />
                {walletError}
                {wallet.isFetching && <ActivityIndicator color={c.accent} />}
                <Text style={s.heading}>Holdings</Text>
                <Attribution />
                {balances?.size === 0 && <Text style={s.body}>No positive balances found.</Text>}
                {Array.from(balances ?? []).map(([mint, amount]) => {
                  const data = reports.get(mint)
                  const info = known.get(mint)
                  return (
                    <View key={mint} style={s.item}>
                      <Pressable
                        accessibilityRole="button"
                        disabled={!data}
                        onPress={() => data && open(data)}
                        style={[s.row, s.fill]}
                      >
                        <Coin data={info ? { token: info } : undefined} mint={mint} />
                        <View style={s.fill}>
                          <Text numberOfLines={1} style={s.label}>
                            {info?.symbol ?? short(mint)}
                          </Text>
                          <Text style={s.small}>{short(mint)}</Text>
                        </View>
                        <View style={{ alignItems: 'flex-end', maxWidth: '44%' }}>
                          <Text style={s.label} numberOfLines={1} adjustsFontSizeToFit>
                            {compact(amount)}
                          </Text>
                          <Text style={s.small}>
                            {data && !data.replay && data.market.endPriceUsd !== null
                              ? money(amount * data.market.endPriceUsd)
                              : '—'}
                          </Text>
                        </View>
                      </Pressable>
                      <Copy value={mint} />
                    </View>
                  )
                })}
                <Pressable disabled={busy} style={s.pad} onPress={() => void walletAction('disconnect')}>
                  <Text style={[s.label, { color: c.negative }]}>Disconnect wallet</Text>
                </Pressable>
              </Rise>
            ) : (
              walletPrompt
            ))}
          {screen === 'Home' && (
            <>
              <View style={{ marginHorizontal: -20, paddingTop: insets.top }}>
                <Sunshine compact />
              </View>
              <View style={[s.between, { marginBottom: 6, marginTop: -12 }]}>
                <Text style={s.title}>Your briefing</Text>
                {!!tokens.length && <Text style={s.small}>{day(tokens[0].window.end)}</Text>}
              </View>
              {walletError}
              {loading && !tokens.length && <Loading />}
              {!mints.length && !loading && (
                <View style={{ gap: 20 }}>
                  <Text style={s.body}>
                    {owner
                      ? 'No wallet tokens available. Pick tokens to follow.'
                      : 'Choose tokens to start your briefing.'}
                  </Text>
                  <Button label="Choose tokens" run={() => go('Search')} />
                </View>
              )}
              {!!failed.length && (
                <View style={s.panel}>
                  <Pressable style={s.between} onPress={() => setShowFailures(!showFailures)}>
                    <Text style={s.body}>
                      {failed.length} {failed.length === 1 ? 'token' : 'tokens'} couldn’t refresh
                    </Text>
                    <Ionicons name={showFailures ? 'chevron-up' : 'chevron-down'} size={18} color={c.ink} />
                  </Pressable>
                  {showFailures &&
                    failed.map((f) => (
                      <View key={f.mint} style={s.between}>
                        <Text style={[s.small, s.fill]}>
                          {known.get(f.mint)?.symbol ?? short(f.mint)} {f.message}
                        </Text>
                        <TapIcon
                          icon="close"
                          label={'Dismiss ' + short(f.mint)}
                          onPress={() => setDismissed((rows) => [...rows, f.mint])}
                        />
                      </View>
                    ))}
                  <View style={s.between}>
                    <Pressable
                      style={s.pad}
                      onPress={() => {
                        for (const q of queries) if (q.isError) void q.refetch()
                      }}
                    >
                      <Text style={s.label}>Retry</Text>
                    </Pressable>
                    <Pressable
                      style={s.pad}
                      onPress={() => setDismissed((list) => [...list, ...failed.map((f) => f.mint)])}
                    >
                      <Text style={s.label}>Dismiss</Text>
                    </Pressable>
                  </View>
                </View>
              )}
              {!!mints.length && !tokens.length && !loading && !failed.length && (
                <Button label="Choose tokens" run={() => go('Search')} />
              )}
              <Digest tokens={tokens} open={open} />
              <Pressable accessibilityRole="button" style={s.pad} onPress={() => go('replay')}>
                <Text style={[s.label, { textAlign: 'center' }]}>Explore a sample briefing</Text>
              </Pressable>
            </>
          )}
        </ScrollView>
      )}
      {main && (
        <View style={[s.nav, { bottom: insets.bottom + 10 }]}>
          {tabs.map(({ name, icon }) => {
            const active = screen === name
            return (
              <Pressable
                key={name}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={[s.tab, active && { backgroundColor: apricot }]}
                onPress={() => go(name)}
              >
                <Ionicons name={icon} size={19} color={active ? navy : c.muted} />
                <Text style={[s.label, { fontSize: 14, color: active ? navy : c.muted }]}>{name}</Text>
              </Pressable>
            )
          })}
        </View>
      )}
      {detail && (
        <Details
          data={detail.data}
          initialSection={detail.section}
          initialVolume={detail.volume}
          close={() => setDetail(null)}
        />
      )}
    </View>
  )
}
function styles({ ink, muted, surface, paper, line, glass, rim }: Palette) {
  return StyleSheet.create({
    page: { flex: 1, backgroundColor: paper },
    fill: { flex: 1 },
    overlay: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 3, backgroundColor: 'transparent' },
    dot: {
      width: 10,
      height: 10,
      borderRadius: 6,
      position: 'absolute',
      bottom: 1,
      right: 1,
      borderWidth: 1,
      borderColor: paper,
    },
    top: {
      paddingHorizontal: 18,
      paddingVertical: 9,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    content: { paddingHorizontal: 20, paddingBottom: 36, flexGrow: 1 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    between: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    hero: {
      fontFamily: fonts.bold,
      fontSize: 52,
      lineHeight: 55,
      color: ink,
      letterSpacing: -2.6,
    },
    brand: { fontFamily: fonts.bold, letterSpacing: -1.1, color: ink, fontSize: 23 },
    title: {
      fontSize: 32,
      fontFamily: fonts.bold,
      color: ink,
      letterSpacing: -1.5,
      flexShrink: 1,
    },
    heading: {
      fontSize: 19,
      fontFamily: fonts.bold,
      color: ink,
      letterSpacing: -0.5,
      marginTop: 20,
      marginBottom: 8,
    },
    body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 23, color: muted, flexShrink: 1 },
    small: {
      fontSize: 13,
      lineHeight: 19,
      fontFamily: fonts.regular,
      color: muted,
      flexShrink: 1,
    },
    label: {
      fontSize: 16,
      color: ink,
      fontFamily: fonts.bold,
      letterSpacing: -0.3,
      flexShrink: 1,
    },
    item: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingVertical: 14,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: line,
    },
    panel: {
      boxShadow: '0 4px 18px #204F7D0A',
      backgroundColor: surface,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: rim,
      padding: 16,
      marginBottom: 12,
      gap: 12,
    },
    tile: {
      backgroundColor: surface,
      borderRadius: 18,
      flex: 1,
      paddingVertical: 14,
      gap: 8,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      borderColor: rim,
      borderWidth: 1,
    },
    round: {
      width: 32,
      height: 32,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: line,
      alignItems: 'center',
      justifyContent: 'center',
    },
    profile: {
      boxShadow: '0 3px 14px #18395E12',
      width: 44,
      height: 44,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: rim,
      backgroundColor: surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    button: {
      flexDirection: 'row',
      gap: 10,
      paddingLeft: 24,
      paddingRight: 8,
      paddingVertical: 8,
      minHeight: 60,
      backgroundColor: apricot,
      borderRadius: 36,
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    buttonText: {
      color: navy,
      fontSize: 17,
      fontFamily: fonts.bold,
      flexShrink: 1,
      letterSpacing: -0.35,
    },
    arrow: {
      backgroundColor: navy,
      width: 44,
      height: 44,
      borderRadius: 22,
      justifyContent: 'center',
      alignItems: 'center',
    },
    pad: { paddingVertical: 16, alignItems: 'center' },
    walletIcon: {
      backgroundColor: apricot,
      borderRadius: 26,
      width: 78,
      height: 78,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 15,
    },
    intro: { marginTop: 6, gap: 22 },
    input: {
      marginTop: 16,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: line,
      flexDirection: 'row',
      gap: 10,
      alignItems: 'center',
      paddingLeft: 15,
      paddingRight: 6,
      backgroundColor: surface,
      minHeight: 52,
    },
    nav: {
      position: 'absolute',
      zIndex: 4,
      boxShadow: '0 6px 26px #102F521F',
      alignSelf: 'center',
      flexDirection: 'row',
      gap: 4,
      padding: 5,
      backgroundColor: glass,
      borderWidth: 1,
      borderColor: rim,
      borderRadius: 38,

      maxWidth: '94%',
    },
    tab: {
      flexDirection: 'row',
      gap: 8,
      paddingHorizontal: 24,
      borderRadius: 28,
      minHeight: 46,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 1,
    },
    press: { opacity: 0.73, transform: [{ scale: 0.985 }] },
  })
}
const dayStyles = styles(light)
const nightStyles = styles(dark)
function useStyles() {
  return useColors().dark ? nightStyles : dayStyles
}
