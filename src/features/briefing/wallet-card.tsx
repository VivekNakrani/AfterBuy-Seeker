import { Animated, StyleSheet, Text, View } from 'react-native'
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg'
import { useProgress } from './morning'
import { fonts, useColors } from './theme'
import { money, short, compact } from './format'
import { Copy } from './copy'

type Props = { owner: string; sol?: number; count?: number; priced: number; total: number }
export function WalletCard({ owner, sol, count, priced, total }: Props) {
  const c = useColors()
  const motion = useProgress(5300, true)
  const small = { fontFamily: fonts.medium, fontSize: 14, color: c.ink }
  return (
    <View
      style={{
        marginTop: 8,
        borderRadius: 28,
        borderColor: c.rim,
        borderWidth: 1,
        overflow: 'hidden',
        padding: 19,
        gap: 6,
        backgroundColor: c.glass,
      }}
    >
      <Svg style={StyleSheet.absoluteFill} height="100%" width="100%">
        <Defs>
          <LinearGradient id="tide" x1="0%" y1="0%" x2="95%" y2="100%">
            <Stop offset="0%" stopColor={c.sky} />
            <Stop offset="55%" stopColor={c.paper} />
            <Stop offset="100%" stopColor={c.dawn} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#tide)" />
      </Svg>
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { transform: [{ translateY: motion.interpolate({ inputRange: [0, 1], outputRange: [-6, 7] }) }] },
        ]}
      >
        <Svg width="100%" height="100%" viewBox="0 0 360 224" preserveAspectRatio="xMaxYMid slice">
          <Circle cx={334} cy={95} r={61} fill="#FFAD61" opacity={0.45} />
          <Circle cx={334} cy={95} r={48} fill="#FFE5A1" opacity={0.68} />
          {Array.from({ length: 12 }, (_, i) => (
            <Path
              key={i}
              d={'M70 ' + (206 + i * 4) + 'C198 ' + (122 + i * 5) + ' 271 ' + (225 + i * 4) + ' 380 ' + (86 + i * 7)}
              fill="none"
              stroke={c.sea}
              strokeWidth={2}
              opacity={0.6}
            />
          ))}
        </Svg>
      </Animated.View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Text style={small}>Solana</Text>
        <Text style={[small, { color: c.muted }]}>{short(owner)}</Text>
        <Copy label="wallet address" value={owner} />
      </View>
      <Text style={small}>Estimated balance</Text>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        style={{ fontFamily: fonts.bold, fontSize: 42, color: c.ink, letterSpacing: -1.6, maxWidth: '87%' }}
      >
        {priced ? money(total) : count === 0 ? '$0.00' : '—'}
      </Text>
      {count !== undefined && count > 0 && (
        <Text style={[small, { fontSize: 12 }]}>
          {priced} of {count} priced at hourly close
        </Text>
      )}
      {sol !== undefined && (
        <View
          style={{
            alignSelf: 'flex-start',
            marginTop: 10,
            paddingHorizontal: 14,
            paddingVertical: 8,
            backgroundColor: c.glass,
            borderRadius: 22,
          }}
        >
          <Text style={small}>{compact(sol)} SOL</Text>
        </View>
      )}
    </View>
  )
}
