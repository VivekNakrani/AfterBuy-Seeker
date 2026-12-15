import { useState, type ReactNode } from 'react'
import { Alert, Linking, Modal, PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useQuery } from '@tanstack/react-query'
import { fetchBriefing, type Briefing, type Range } from './briefing-data'
import { Rise, TapIcon, Coin, Sky, Loading } from './morning'
import { dark, light, useColors, type Palette, fonts } from './theme'
import { stamp, clock, Calendar, zone } from './range'
import { Copy } from './copy'
import { MarketChart } from './market-chart'
import type { EvidenceSection } from './blind-spots'
import { money, pct, short, compact } from './format'
export const symbol = (b: Briefing) => b.token.symbol || short(b.token.mint)
const sections = ['Market', 'Swaps', 'Liquidity', 'Holders'] as const
type Section = (typeof sections)[number]
type Story = {
  section: Section
  title: string
  note: string
  score: number
}

export function stories(data: Briefing) {
  const { market, liquidity, observations: obs } = data
  const result: Story[] = []
  function add(section: Section, title: string, note: string, score: number) {
    result.push({ section, title, note, score })
  }
  for (const item of data.highlights ?? []) {
    if (item.kind === 'liquidity') {
      const event = liquidity.events.find((row) => row.id === item.eventId)
      if (event)
        add(
          'Liquidity',
          money(event.amountUsd) + ' removed in one transaction',
          (event.pool ?? data.pool).dex + '  ' + stamp(event.timestamp),
          6,
        )
    }
    if (item.kind === 'sellPressure')
      add(
        'Swaps',
        'Sells rose from ' + item.previousShare.toFixed(0) + '% to ' + item.currentShare.toFixed(0) + '% of volume',
        'Swaps above ' + money(data.sellPressure?.minimumUsd ?? null) + ' · ' + data.pool.dex,
        4,
      )
    if (item.kind === 'volume')
      add(
        'Market',
        'Trading volume ' + pct(market.volumeChangePercent),
        money(market.previousVolumeUsd) +
          ' → ' +
          money(market.volumeUsd) +
          ' · Price ' +
          pct(market.priceChangePercent),
        3,
      )
    if (item.kind === 'price')
      add(
        'Market',
        'Price moved ' + pct(market.priceChangePercent),
        money(market.startPriceUsd) + ' → ' + money(market.endPriceUsd),
        2,
      )
  }
  const holder = obs?.changes[0]
  if (holder && obs?.before && obs.after)
    add(
      'Holders',
      'Holder #' + holder.rank + ' balance ' + pct(holder.pct),
      short(holder.address) + ' · ' + clock(obs.before) + ' – ' + clock(obs.after),
      5,
    )
  if (obs?.prior && obs.reserve !== null && obs.priorAt && obs.pool === data.pool.address) {
    const delta = 100 * (obs.reserve / obs.prior - 1)
    if (Math.abs(delta) >= 10)
      add(
        'Liquidity',
        'Pool reserves ' + pct(delta) + ' in USD',
        clock(obs.priorAt) + ' – ' + clock(obs.at) + ' · ' + data.pool.dex,
        4,
      )
  }
  return result
}

function Link({ url, children }: { url: string; children: ReactNode }) {
  const s = useStyles()

  return (
    <Text
      accessibilityRole="link"
      style={s.link}
      onPress={() => void Linking.openURL(url).catch(() => Alert.alert('Could not open link'))}
    >
      {children} ↗
    </Text>
  )
}

function Row({ name, value }: { name: string; value: string }) {
  const s = useStyles()

  return (
    <View style={s.row}>
      <Text style={[s.sub, { flex: 1 }]}>{name}</Text>
      <Text selectable style={s.value}>
        {value}
      </Text>
    </View>
  )
}

function Split({ name, buy, sell }: { name: string; buy: number; sell: number }) {
  const s = useStyles()

  const { positive, negative } = useColors()
  const total = buy + sell
  if (!total) return <Row name={name} value="No swaps" />
  const share = (100 * sell) / total
  return (
    <View style={{ gap: 9 }}>
      <Row name={name} value={share.toFixed(1) + '% sells'} />
      <View style={s.split}>
        <View style={{ flex: share, backgroundColor: negative }} />
        <View style={{ flex: 100 - share, backgroundColor: positive }} />
      </View>
    </View>
  )
}
function Evidence({
  data,
  section,
  initialVolume = false,
}: {
  data: Briefing
  section: Section
  initialVolume?: boolean
}) {
  const s = useStyles()

  const { sellPressure: flow, observations: obs, liquidity, pool } = data
  if (section === 'Market') return <MarketChart data={data} initialVolume={initialVolume} />
  if (section === 'Swaps') {
    if (!flow?.current || !flow.previous)
      return (
        <Text style={s.body}>
          {flow?.status === 'partial' ? 'Incomplete trade history for this range.' : 'No swap data for this range.'}
        </Text>
      )
    return (
      <View style={s.box}>
        <Text style={s.h}>Swaps above {money(flow.minimumUsd)}</Text>
        <Text style={s.sub}>Previous period → Selected period</Text>
        <Split name="Previous sell share" buy={flow.previous.buyUsd} sell={flow.previous.sellUsd} />
        <Split name="Selected sell share" buy={flow.current.buyUsd} sell={flow.current.sellUsd} />
        <Row name="Sold" value={money(flow.previous.sellUsd) + ' → ' + money(flow.current.sellUsd)} />
        <Row name="Bought" value={money(flow.previous.buyUsd) + ' → ' + money(flow.current.buyUsd)} />
        <Row name="Swaps" value={flow.previous.count + ' → ' + flow.current.count} />
        {flow.largestSell && (
          <>
            <Row name="Largest sell" value={money(flow.largestSell.amountUsd)} />
            {flow.largestSell.transactionUrl && (
              <Link url={flow.largestSell.transactionUrl}>{stamp(flow.largestSell.timestamp)} Solscan</Link>
            )}
          </>
        )}
      </View>
    )
  }
  if (section === 'Liquidity')
    return (
      <>
        {obs && obs.pool === pool.address && (
          <View style={s.box}>
            <Text style={s.h}>Pool reserves</Text>
            {obs.priorAt && obs.prior !== null && <Row name={stamp(obs.priorAt)} value={money(obs.prior)} />}
            <Row name={stamp(obs.at)} value={money(obs.reserve)} />
            <Text style={s.sub}>Token prices can also move the dollar value of reserves.</Text>
          </View>
        )}
        <View style={s.box}>
          <Text style={s.h}>Removals of $500 or more</Text>
          {liquidity.status !== 'available' && <Text style={s.sub}>Coverage is {liquidity.status}</Text>}
          {liquidity.status === 'available' && !liquidity.events.length && (
            <Text style={s.sub}>None found in the pools checked.</Text>
          )}
          {liquidity.events.map((e) => (
            <View key={e.id}>
              <Row name={(e.pool ?? pool).dex} value={money(e.amountUsd)} />
              <Link url={e.transactionUrl}>{stamp(e.timestamp)} Solscan</Link>
            </View>
          ))}
        </View>
      </>
    )
  if (!obs?.before || !obs.after) return <Text style={s.body}>No holder snapshots in this range.</Text>
  return (
    <View style={s.box}>
      <Text style={s.h}>Largest holders</Text>
      <Text style={s.sub}>
        {stamp(obs.before)} → {stamp(obs.after)}
      </Text>
      {obs.before === obs.after ? (
        <Text style={s.body}>One snapshot in this range.</Text>
      ) : (
        !obs.changes.length && <Text style={s.body}>No changes of 1% or more in matching wallets.</Text>
      )}
      {obs.changes.map((h) => (
        <View key={h.address}>
          <Row name={'Initial rank #' + h.rank} value={pct(h.pct)} />
          <Text style={s.body}>
            {compact(h.amount)} → {compact(h.current)} tokens
          </Text>
          <Link url={'https://solscan.io/account/' + h.address}>{h.label || short(h.address)} Solscan</Link>
        </View>
      ))}
      <Text style={s.sub}>A transfer can also reduce a balance.</Text>
    </View>
  )
}

const presets = [
  { label: '1H', hours: 1 },
  { label: '8H', hours: 8 },
  { label: '1D', hours: 24 },
  { label: '7D', hours: 168 },
]
export function Details({
  data,
  close,
  archived = false,
  initialSection = 'Market',
  initialVolume = false,
}: {
  data: Briefing
  close: () => void
  archived?: boolean
  initialSection?: EvidenceSection
  initialVolume?: boolean
}) {
  const c = useColors()
  const s = useStyles()
  const [section, setSection] = useState<Section>(initialSection)
  const [custom, setCustom] = useState<Range | null>(null)
  const [editing, setEditing] = useState(false)
  const [hours, setHours] = useState<number | null>(8)
  const [forward, setForward] = useState(1)
  const range = custom ?? { start: Date.parse(data.window.start), end: Date.parse(data.window.end) }
  const query = useQuery({
    queryKey: ['range', data.token.mint, range.start, range.end],
    enabled: !!custom,
    staleTime: 5 * 60_000,
    queryFn: ({ signal }) => fetchBriefing(data.token.mint, signal, range),
  })
  const report = custom ? query.data : data
  function preset(value: number) {
    const end = Date.parse(data.window.end)
    setHours(value)
    setCustom(value === 8 ? null : { start: end - value * 3600_000, end })
  }
  const pan = PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) > 14 && Math.abs(g.dx) > 1.5 * Math.abs(g.dy),
    onPanResponderRelease: (_, g) => {
      if (Math.abs(g.dx) < 40) return
      const index = sections.indexOf(section)
      const sign = Math.sign(g.dx)
      // Either swipe from Market advances. Keep that direction until returning to Market.
      if (index === 0) {
        setForward(sign)
        setSection('Swaps')
        return
      }
      const next = sections[index + sign * forward]
      if (next) setSection(next)
    },
  })
  function openPool() {
    void Linking.openURL((report ?? data).pool.url).catch(() => Alert.alert('Unable to open GeckoTerminal'))
  }
  return (
    <Modal animationType="slide" onRequestClose={editing ? () => setEditing(false) : close}>
      <SafeAreaView style={s.page}>
        <Sky />
        <View style={s.header}>
          <TapIcon icon="arrow-back" label="Back" onPress={close} />
          <Coin mint={data.token.mint} data={data} size={36} />
          <View style={{ flexShrink: 1, marginLeft: 8 }}>
            <Text style={s.h} numberOfLines={1}>
              {data.token.name || symbol(data)}
            </Text>
            <Text style={s.sub} selectable>
              {short(data.token.mint)}
            </Text>
          </View>
          <Copy value={data.token.mint} />
          <TapIcon icon="open-outline" label="Open pool on GeckoTerminal" onPress={openPool} />
        </View>
        <View style={{ paddingHorizontal: 18, paddingTop: 14, gap: 12 }}>
          {archived ? (
            <Text style={s.choice}>Historical replay · CoinGecko · 8 hours</Text>
          ) : (
            <View style={s.row}>
              {presets.map((p) => (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: hours === p.hours }}
                  key={p.label}
                  style={[s.chip, hours === p.hours && s.active]}
                  onPress={() => preset(p.hours)}
                >
                  <Text style={[s.choice, hours === p.hours && { color: c.accent }]}>{p.label}</Text>
                </Pressable>
              ))}
              <Pressable
                accessibilityRole="button"
                style={[s.chip, { flex: 1.75 }, hours === null && s.active]}
                onPress={() => setEditing(true)}
              >
                <Text style={[s.choice, hours === null && { color: c.accent }]}>Custom</Text>
              </Pressable>
            </View>
          )}
          <Pressable
            disabled={archived}
            accessibilityRole={archived ? 'text' : 'button'}
            accessibilityLabel={archived ? undefined : 'Edit dates and times'}
            style={s.dates}
            onPress={() => setEditing(true)}
          >
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={s.choice}>
                {stamp(range.start)} → {stamp(range.end)}
              </Text>
              <Text style={s.sub}>{zone(range.end)}</Text>
            </View>
            {!archived && <TapIcon icon="calendar-outline" label="Edit time range" onPress={() => setEditing(true)} />}
          </Pressable>
        </View>
        <View style={s.flex} {...pan.panHandlers}>
          <View style={s.tabs}>
            {sections.map((name) => (
              <Pressable
                key={name}
                accessibilityRole="tab"
                accessibilityState={{ selected: name === section }}
                onPress={() => setSection(name)}
                style={[s.tab, name === section && { borderColor: c.accent }]}
              >
                <Text style={[s.choice, { color: name === section ? c.accent : c.muted }]}>{name}</Text>
              </Pressable>
            ))}
          </View>
          <ScrollView
            key={section + range.start + range.end}
            contentContainerStyle={s.content}
            showsVerticalScrollIndicator={false}
          >
            {report ? (
              <Rise>
                <Evidence data={report} section={section} initialVolume={initialVolume} />
              </Rise>
            ) : query.isError ? (
              <Pressable accessibilityRole="button" style={s.box} onPress={() => void query.refetch()}>
                <Text style={s.body}>{query.error.message}</Text>
                <Text style={s.link}>Try again</Text>
              </Pressable>
            ) : (
              <Loading />
            )}
            <View style={{ alignItems: 'center', paddingVertical: 12 }}>
              <Link url="https://www.coingecko.com/en/api">Market data by CoinGecko</Link>
            </View>
          </ScrollView>
        </View>
        {editing && (
          <Calendar
            initial={range}
            close={() => setEditing(false)}
            apply={(v) => {
              setHours(null)
              setCustom(v)
              setEditing(false)
            }}
          />
        )}
      </SafeAreaView>
    </Modal>
  )
}

function styles({ paper, ink, muted, accent, line, surface, glass, rim }: Palette) {
  return StyleSheet.create({
    page: { flex: 1, backgroundColor: paper },
    flex: { flex: 1 },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 8,
      paddingVertical: 8,
      backgroundColor: surface,
      borderBottomWidth: 1,
      borderColor: rim,
    },
    content: { paddingHorizontal: 18, paddingBottom: 36, paddingTop: 16, flexGrow: 1 },
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 7 },
    sub: { color: muted, fontFamily: fonts.regular, fontSize: 13, lineHeight: 19 },
    value: { color: ink, fontFamily: fonts.medium, fontSize: 15, textAlign: 'right', maxWidth: '68%' },
    box: {
      gap: 14,
      borderWidth: 1,
      borderRadius: 22,
      padding: 16,
      marginBottom: 12,
      borderColor: rim,
      backgroundColor: surface,
    },
    h: { color: ink, fontFamily: fonts.bold, fontSize: 19, letterSpacing: -0.45, flexShrink: 1 },
    body: { color: ink, fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 },
    link: { color: accent, fontFamily: fonts.medium, fontSize: 14, paddingVertical: 10 },
    split: { flexDirection: 'row', borderRadius: 5, overflow: 'hidden', height: 10 },
    dates: {
      flexDirection: 'row',
      gap: 8,
      alignItems: 'center',
      paddingLeft: 14,
      paddingRight: 5,
      paddingVertical: 7,
      borderRadius: 18,
      backgroundColor: glass,
      borderColor: rim,
      borderWidth: 1,
    },
    chip: {
      minHeight: 40,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 20,
      flex: 1,
      borderWidth: 1,
      borderColor: line,
    },
    active: { backgroundColor: glass, borderColor: accent },
    choice: { fontFamily: fonts.bold, color: ink, fontSize: 14 },
    tabs: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 8,
      marginHorizontal: 18,
      borderBottomWidth: 1,
      borderColor: line,
      flexWrap: 'wrap',
    },
    tab: {
      minHeight: 48,
      paddingHorizontal: 5,
      borderBottomWidth: 2,
      borderColor: 'transparent',
      justifyContent: 'center',
    },
  })
}
const dayStyles = styles(light)
const nightStyles = styles(dark)
function useStyles() {
  return useColors().dark ? nightStyles : dayStyles
}
