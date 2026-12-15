import { memo, useEffect, useState } from 'react'
import type { ComponentProps, ReactNode } from 'react'
import { AccessibilityInfo, Animated, Image, Pressable, StyleSheet, Text, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop, RadialGradient } from 'react-native-svg'
import { popular, type Token } from './briefing-data'

import { fonts, useColors, tone, apricot, navy } from './theme'
export type IconName = ComponentProps<typeof Ionicons>['name']
export function Fade({ children }: { children: ReactNode }) {
  const [value] = useState(() => new Animated.Value(0.65))
  useEffect(() => {
    let active = true
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduced) => {
        if (active)
          Animated.timing(value, {
            toValue: 1,
            duration: reduced ? 0 : 230,
            useNativeDriver: true,
          }).start()
      })
      .catch(() => value.setValue(1))
    return () => {
      active = false
      value.stopAnimation()
    }
  }, [value])
  return <Animated.View style={{ opacity: value }}>{children}</Animated.View>
}

export function Coin({ data, mint, size = 38 }: { data?: { token: Token }; mint: string; size?: number }) {
  const { accent, tint } = useColors()
  const [failed, setFailed] = useState(false)
  const fallback = popular.find((token) => token.mint === mint)
  const uri = data?.token.image || fallback?.image
  return (
    <View
      style={[
        ui.coin,
        {
          backgroundColor: tint,
          width: size,
          height: size,
          borderRadius: size / 2,
        },
      ]}
    >
      {uri?.startsWith('https://') && !failed ? (
        <Image
          source={{ uri }}
          style={{ width: size, height: size, borderRadius: size / 2 }}
          onError={() => setFailed(true)}
        />
      ) : (
        <Text style={{ fontFamily: fonts.bold, fontSize: size * 0.48, color: accent }}>
          {(data?.token.symbol || fallback?.symbol || mint)[0].toUpperCase()}
        </Text>
      )}
    </View>
  )
}

export function TapIcon({
  icon,
  label,
  onPress,
  selected,
  disabled,
}: {
  icon: IconName
  label: string
  onPress: () => void
  selected?: boolean
  disabled?: boolean
}) {
  const { accent, ink, surface } = useColors()
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      style={({ pressed }) => [
        ui.tap,
        pressed && [ui.press, { backgroundColor: surface }],
        disabled && { opacity: 0.35 },
      ]}
    >
      <Ionicons name={icon} size={22} color={selected ? accent : ink} />
    </Pressable>
  )
}

export function Loading() {
  const { line } = useColors()
  return (
    <View accessibilityLabel="Loading token observations" accessibilityRole="progressbar" style={ui.loading}>
      {[0, 1, 2].map((n) => (
        <View key={n} style={ui.placeholder}>
          <View style={[ui.disk, { backgroundColor: line }]} />
          <View style={{ flex: 1, gap: 10 }}>
            <View style={[ui.stub, { backgroundColor: line, width: '30%' }]} />
            <View style={[ui.stub, { backgroundColor: line, width: n === 1 ? '64%' : '85%' }]} />
          </View>
        </View>
      ))}
    </View>
  )
}

const ui = StyleSheet.create({
  coin: {
    alignItems: 'center',
    justifyContent: 'center',

    overflow: 'hidden',
  },
  tap: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
  },
  press: { transform: [{ scale: 0.95 }] },
  loading: { gap: 32, paddingVertical: 24 },
  placeholder: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  disk: { width: 38, height: 38, borderRadius: 20 },
  stub: { height: 13, borderRadius: 3 },
})

export function Mark({ size = 38 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" accessibilityLabel="Afterbuy">
      <Rect width={64} height={64} rx={20} fill={navy} />
      <Path
        d="M10 46L25 17H32V46M17 34H32"
        stroke="#FFF8E7"
        strokeWidth="5.6"
        fill="none"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <Path
        d="M32 17H42C54 17 54 31 42 31H32M42 31C56 31 56 46 42 46H32"
        stroke={apricot}
        strokeWidth="5.6"
        strokeLinecap="round"
        fill="none"
      />
    </Svg>
  )
}

export function useProgress(duration: number, loop = false) {
  const [progress] = useState(() => new Animated.Value(0))
  useEffect(() => {
    let live = true
    let animation: Animated.CompositeAnimation | undefined
    const start = (reduced: boolean) => {
      if (!live) return
      animation?.stop()
      if (reduced) {
        progress.setValue(1)
        return
      }
      progress.setValue(0)
      const move = (toValue: number) =>
        Animated.timing(progress, {
          toValue,
          duration,
          useNativeDriver: true,
          isInteraction: false,
        })
      animation = loop ? Animated.loop(Animated.sequence([move(1), move(0)])) : move(1)
      animation.start()
    }
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', start)
    AccessibilityInfo.isReduceMotionEnabled()
      .then(start)
      .catch(() => start(true))
    return () => {
      live = false
      sub.remove()
      animation?.stop()
    }
  }, [progress, duration, loop])
  return progress
}

export function Rise({ children }: { children: ReactNode }) {
  const progress = useProgress(540)
  return (
    <Animated.View
      style={{
        transform: [
          {
            translateY: progress.interpolate({
              inputRange: [0, 1],
              outputRange: [12, 0],
            }),
          },
        ],
        opacity: progress.interpolate({
          inputRange: [0, 1],
          outputRange: [0.5, 1],
        }),
      }}
    >
      {children}
    </Animated.View>
  )
}

export const Spark = memo(function Spark({
  values,
  delta,
  width = 82,
  height = 38,
}: {
  values?: (number | null)[]
  delta: number | null
  width?: number
  height?: number
}) {
  const colors = useColors()
  const progress = useProgress(680)
  const prices = (values ?? []).filter((v): v is number => v !== null && Number.isFinite(v))
  if (!values || prices.length < 2) return null
  const min = Math.min(...prices)
  const range = Math.max(...prices) - min
  const d = values
    .map((v, i) => {
      if (v === null) return ''
      const x = 2 + (i * (width - 4)) / (values.length - 1)
      const y = range ? height - 4 - ((v - min) / range) * (height - 8) : height / 2
      return (i === 0 || values[i - 1] === null ? 'M' : 'L') + x + ' ' + y
    })
    .join(' ')
  return (
    <Animated.View
      accessibilityLabel="Hourly price"
      style={{
        width,
        height,
        transform: [
          {
            scaleY: progress.interpolate({
              inputRange: [0, 1],
              outputRange: [0.1, 1],
            }),
          },
        ],
      }}
    >
      <Svg width={width} height={height}>
        <Path
          d={d}
          stroke={tone(delta, colors)}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2.25}
          fill="none"
        />
      </Svg>
    </Animated.View>
  )
})

export function Sky() {
  const c = useColors()
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="sky" x1="0%" y1="0%" x2="18%" y2="100%">
            <Stop offset="0%" stopColor={c.sky} />
            <Stop offset="26%" stopColor={c.paper} />
            <Stop offset="65%" stopColor={c.sky} stopOpacity={0.55} />
            <Stop offset="100%" stopColor={c.paper} />
          </LinearGradient>
          <RadialGradient id="haze" cx="80%" cy="37%" rx="62%" ry="58%">
            <Stop offset="0%" stopColor={c.haze} />
            <Stop offset="100%" stopColor={c.haze} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#sky)" />
        <Rect width="100%" height="100%" fill="url(#haze)" />
      </Svg>
    </View>
  )
}

export const Sunshine = memo(function Sunshine({ compact = false }: { compact?: boolean }) {
  const c = useColors()
  const float = useProgress(4900, true)
  const rise = useProgress(1350)
  const shift = float.interpolate({ inputRange: [0, 1], outputRange: [-5, 6] })
  const scene = '0 0 400 205'
  return (
    <View
      accessible={false}
      pointerEvents="none"
      style={{ width: '100%', aspectRatio: compact ? 400 / 205 : 1.04, overflow: 'hidden' }}
    >
      <View style={{ width: '100%', aspectRatio: 400 / 205 }}>
        <Svg width="100%" height="100%" viewBox={scene} style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id="air" x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor={c.sky} stopOpacity={0} />
              <Stop offset="38%" stopColor={c.sky} stopOpacity={0.8} />
              <Stop offset="69%" stopColor={c.dawn} />
              <Stop offset="100%" stopColor={c.paper} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect width={400} height={205} fill="url(#air)" />
        </Svg>
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            {
              transform: [
                { translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [38, 0] }) },
                { translateY: shift },
              ],
            },
          ]}
        >
          <Svg width="100%" height="100%" viewBox={scene}>
            <Defs>
              <RadialGradient id="glow" cx="50%" cy="50%" rx="50%" ry="50%">
                <Stop offset="0%" stopColor="#FFFBDD" />
                <Stop offset="40%" stopColor="#FFD5A0" stopOpacity={0.74} />
                <Stop offset="100%" stopColor="#FFD788" stopOpacity={0} />
              </RadialGradient>
              <LinearGradient id="disk" x1="0%" y1="0%" x2="0%" y2="100%">
                <Stop offset="0%" stopColor="#FFFFE1" />
                <Stop offset="50%" stopColor="#FFD17D" />
                <Stop offset="100%" stopColor="#FF8758" />
              </LinearGradient>
            </Defs>
            <Circle cx={200} cy={119} r={124} fill="url(#glow)" />
            {[53, 68, 85].map((r) => (
              <Circle key={r} cx={200} cy={119} r={r} stroke="#FFF8DB" strokeOpacity={0.47} fill="none" />
            ))}
            <Circle cx={200} cy={119} r={42} fill="url(#disk)" />
          </Svg>
        </Animated.View>
        <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} viewBox={scene}>
          <Defs>
            <LinearGradient id="water" x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor={c.sea} stopOpacity={0.85} />
              <Stop offset="100%" stopColor={c.paper} stopOpacity={0} />
            </LinearGradient>
            <LinearGradient id="wake" x1="0%" y1="0%" x2="100%" y2="0%">
              <Stop offset="0%" stopColor="#FFBD81" stopOpacity={0} />
              <Stop offset="50%" stopColor="#FFEEC0" />
              <Stop offset="100%" stopColor="#FFBD81" stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Path
            d="M0 94Q22 90 44 92Q64 79 82 92Q98 88 122 95ZM265 103Q287 97 302 99Q321 83 344 96Q370 90 400 98V103Z"
            fill="#FFF9E6"
            opacity={0.44}
          />
          <Path
            d="M0 96L55 114L80 108L111 122L138 117L192 139L240 125L258 130L320 106L355 113L400 94V142H0Z"
            fill={c.dark ? '#715F80' : '#BBA9BE'}
            opacity={0.65}
          />
          <Path
            d="M0 110Q55 113 85 127T171 140H0ZM400 103Q363 122 322 126T236 140H400Z"
            fill={c.dark ? '#334B6C' : '#86AABD'}
          />
          <Path d="M0 126Q54 129 104 140H0ZM400 123Q368 133 304 140H400Z" fill={c.dark ? '#233E5D' : '#5A879F'} />
          <Rect x={0} y={140} width={400} height={65} fill="url(#water)" />
          <Rect x={90} y={140} width={220} height={18} fill="url(#wake)" />
          {Array.from({ length: 13 }, (_, i) => (
            <Path
              key={i}
              d={'M' + (154 + i * 3 + Math.sin(i * 3) * 6) + ' ' + (141 + i * 3.6) + 'h' + (94 - i * 6)}
              stroke="#FFF9D1"
              opacity={1 - i / 15}
              strokeWidth={1.7}
              strokeLinecap="round"
            />
          ))}
        </Svg>
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateX: Animated.multiply(shift, 2) }] }]}>
          <Svg width="100%" height="100%" viewBox={scene}>
            <Path
              d="M93 70q6 -1 9 4q3 -6 9 -6M116 59q4 0 6 3q2 -4 5 -4M125 78q4 0 6 3q3 -4 7 -4"
              stroke={c.ink}
              fill="none"
              strokeLinecap="round"
              opacity={0.63}
              strokeWidth={1.5}
            />
          </Svg>
        </Animated.View>
      </View>
      {!compact && (
        <>
          <Animated.View
            style={{
              position: 'absolute',
              top: '51%',
              right: '9%',
              width: '56%',
              transform: [{ rotate: '13deg' }, { translateY: shift }],
            }}
          >
            <GlassChart token={popular[1]} secondary />
          </Animated.View>
          <Animated.View
            style={{
              position: 'absolute',
              top: '41%',
              left: '10%',
              width: '58%',
              transform: [{ rotate: '-11deg' }, { translateY: Animated.multiply(shift, -1) }],
            }}
          >
            <GlassChart token={popular[0]} />
          </Animated.View>
        </>
      )}
    </View>
  )
})
function GlassChart({ token, secondary = false }: { token: Token; secondary?: boolean }) {
  const progress = useProgress(1450)
  return (
    <View
      style={{
        padding: 16,
        borderRadius: 23,
        borderColor: '#FFFFFF55',
        borderWidth: 1,
        backgroundColor: secondary ? '#FFE4CBE8' : '#1E4464DF',
        gap: 13,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Coin mint={token.mint} size={29} />
        <Text
          style={{
            fontFamily: fonts.bold,
            fontSize: 17,
            color: secondary ? navy : 'white',
          }}
        >
          {token.symbol}
        </Text>
        <View style={{ flex: 1 }} />
        <Ionicons name="trending-up" color={secondary ? navy : apricot} size={22} />
      </View>
      <Animated.View
        style={{
          transform: [
            {
              scaleY: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [0.15, 1],
              }),
            },
          ],
        }}
      >
        <Svg height={66} width="100%" viewBox="0 0 200 65" preserveAspectRatio="none">
          {[10, 31, 53].map((y) => (
            <Path
              key={y}
              d={'M0 ' + y + 'h200'}
              stroke={secondary ? navy : 'white'}
              strokeOpacity={0.24}
              strokeDasharray="3 4"
            />
          ))}
          <Path
            d={
              secondary
                ? 'M0 43L20 30L36 42L55 21L76 32L99 12L125 36L149 24L172 35L198 11'
                : 'M1 57L15 52L24 40L38 44L51 31L61 37L74 28L93 44L110 40L126 22L139 26L149 16L161 22L174 8L183 16L199 4'
            }
            stroke={secondary ? navy : apricot}
            strokeWidth={3}
            strokeLinejoin="round"
            fill="none"
          />
        </Svg>
      </Animated.View>
    </View>
  )
}
