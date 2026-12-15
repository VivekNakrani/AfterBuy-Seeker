import { useState } from 'react'
import { Animated, Pressable, Text, View } from 'react-native'
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg'
import { fonts, tone, useColors } from './theme'
import { useProgress } from './morning'
import type { Briefing } from './briefing-data'
import { clock, day, stamp } from './range'
import { money, pct } from './format'

export function MarketChart({ data, initialVolume = false }: { data: Briefing; initialVolume?: boolean }) {
  const c = useColors()
  const [volume, setVolume] = useState(initialVolume)
  const [picked, setPicked] = useState<number | null>(null)
  const [width, setWidth] = useState(300)
  const { market: m } = data
  const start = Date.parse(data.window.start)
  const end = Date.parse(data.window.end)
  const values = volume ? (m.hourly ?? []) : (m.prices ?? [])
  const times = m.times ?? Array.from({ length: (m.hourly?.length ?? 0) + 1 }, (_, i) => start + 3600000 * i)
  const valid = values.filter((v): v is number => v !== null)
  const low = volume ? 0 : Math.min(...valid)
  const high = Math.max(...valid)
  const delta = volume ? m.volumeChangePercent : m.priceChangePercent
  const color = volume || !delta ? c.accent : tone(delta, c)
  const x = (t: number) => 6 + ((t - start) / (end - start)) * (width - 12)
  const y = (value: number) => (high === low ? 93 : 171 - ((value - low) / (high - low)) * 152)
  const progress = useProgress(620)
  const label = end - start >= 48 * 3600_000 ? day : clock
  const segments: string[] = []
  let path = ''
  for (let i = 0; i < values.length; i++) {
    const v = values[i]
    if (v === null) {
      if (path) segments.push(path)
      path = ''
      continue
    }
    path += (path ? 'L' : 'M') + x(times[i]) + ' ' + y(v)
  }
  if (path) segments.push(path)
  function select(index: number) {
    setPicked(index === picked ? null : index)
  }
  const caption = { fontFamily: fonts.medium, fontSize: 13, color: c.muted }
  function metric(isVol: boolean) {
    const active = isVol === volume
    const change = isVol ? m.volumeChangePercent : m.priceChangePercent
    return (
      <Pressable
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        onPress={() => {
          setVolume(isVol)
          setPicked(null)
        }}
        style={{
          flex: 1,
          borderRadius: 18,
          padding: 12,
          borderWidth: 1,
          borderColor: active ? c.accent : c.line,
          backgroundColor: active ? c.glass : c.surface,
          gap: 5,
        }}
      >
        <Text style={caption}>{isVol ? 'Volume' : 'Price'}</Text>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={{ color: c.ink, fontFamily: fonts.bold, fontSize: 21, letterSpacing: -0.6 }}
        >
          {money(isVol ? m.volumeUsd : m.endPriceUsd)}
        </Text>
        <Text style={[caption, { color: tone(change, c) }]}>{change === null ? 'No comparison' : pct(change)}</Text>
      </Pressable>
    )
  }
  const idx = picked ?? 0
  const current = values[idx]
  const markerX = volume ? (x(times[idx]) + x(times[idx + 1])) / 2 : x(times[idx])
  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {metric(false)}
        {metric(true)}
      </View>
      {valid.length > 0 ? (
        <View
          style={{
            borderRadius: 24,
            borderColor: c.rim,
            borderWidth: 1,
            padding: 14,
            backgroundColor: c.surface,
            gap: 8,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <Text style={[caption, { flex: 1 }]}>
              {picked !== null
                ? volume
                  ? stamp(times[idx]) + ' – ' + stamp(times[idx + 1])
                  : stamp(times[idx])
                : volume
                  ? 'Previous period'
                  : 'Opening price'}
            </Text>
            <Text style={{ color: c.ink, fontFamily: fonts.bold, fontSize: 16 }}>
              {money(picked !== null ? current : volume ? m.previousVolumeUsd : m.startPriceUsd)}
            </Text>
          </View>
          <Pressable
            accessibilityRole="adjustable"
            accessibilityLabel={volume ? 'Trading volume' : 'Closing prices'}
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
            onAccessibilityAction={({ nativeEvent }) =>
              setPicked(
                Math.min(values.length - 1, Math.max(0, idx + (nativeEvent.actionName === 'increment' ? 1 : -1))),
              )
            }
            onLayout={({ nativeEvent }) => setWidth(Math.max(24, nativeEvent.layout.width))}
            onPress={({ nativeEvent }) => {
              const at = start + ((nativeEvent.locationX - 6) / (width - 12)) * (end - start)
              if (volume) {
                const i = times.findIndex((t) => t > at)
                select(i === -1 ? values.length - 1 : Math.max(0, i - 1))
              } else select(times.reduce((best, t, i) => (Math.abs(t - at) < Math.abs(times[best] - at) ? i : best), 0))
            }}
          >
            <Animated.View
              pointerEvents="none"
              style={{ transform: [{ scaleY: progress.interpolate({ inputRange: [0, 1], outputRange: [0.18, 1] }) }] }}
            >
              <Svg width={width} height={180}>
                <Defs>
                  <LinearGradient id="wash" x1="0%" y1="0%" x2="0%" y2="100%">
                    <Stop offset="0%" stopColor={color} stopOpacity={0.25} />
                    <Stop offset="100%" stopColor={color} stopOpacity={0} />
                  </LinearGradient>
                </Defs>
                {[19, 57, 95, 133, 171].map((h) => (
                  <Path key={h} d={'M0 ' + h + 'H' + width} stroke={c.line} strokeDasharray="4 5" />
                ))}
                {!volume && valid.length === values.length && (
                  <Path d={path + 'L' + x(end) + ' 176H6Z'} fill="url(#wash)" />
                )}
                {!volume &&
                  segments.map((d, i) => (
                    <Path
                      key={i}
                      d={d}
                      stroke={color}
                      strokeWidth={2.7}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      fill="none"
                    />
                  ))}
                {values.map((v, i) => {
                  if (v === null) return null
                  if (!volume)
                    return values.length < 14 ||
                      i === values.length - 1 ||
                      values[i - 1] === null ||
                      values[i + 1] === null ? (
                      <Circle key={i} cx={x(times[i])} cy={y(v)} r={3.3} fill={color} />
                    ) : null
                  const gap = x(times[i + 1]) - x(times[i])
                  const top = high === 0 ? 170 : y(v)
                  return (
                    <Rect
                      key={i}
                      x={x(times[i]) + gap * 0.1}
                      y={top}
                      width={Math.max(0.6, gap * 0.8)}
                      height={Math.max(1, 171 - top)}
                      rx={Math.min(5, gap * 0.3)}
                      fill={color}
                      opacity={picked === null || picked === i ? 1 : 0.35}
                    />
                  )
                })}
                {picked !== null && <Path d={'M' + markerX + ' 5V175'} stroke={c.ink} strokeDasharray="3 4" />}
                {!volume && picked !== null && current != null && (
                  <Circle cx={markerX} cy={y(current)} r={6} fill={color} stroke={c.paper} strokeWidth={2} />
                )}
              </Svg>
            </Animated.View>
          </Pressable>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            {[start, (start + end) / 2, end].map((at) => (
              <Text key={at} style={caption}>
                {label(at)}
              </Text>
            ))}
          </View>
          {valid.length !== values.length && <Text style={caption}>Partial history</Text>}
        </View>
      ) : (
        <Text style={caption}>No {volume ? 'volume' : 'price'} data for this range.</Text>
      )}
      {volume ? (
        <Text style={caption}>
          Compared with {stamp(Date.parse(data.window.previousStart))} – {stamp(start)}
        </Text>
      ) : null}
    </View>
  )
}
