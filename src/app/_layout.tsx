import '../global.css'
import { useFonts } from 'expo-font'
import { Appearance } from 'react-native'
import { useEffect } from 'react'
import { useColors } from '@/features/briefing/theme'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createSolanaMainnet, MobileWalletProvider } from '@wallet-ui/react-native-kit'
import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { SafeAreaProvider } from 'react-native-safe-area-context'

const identity = { name: 'Afterbuy', uri: 'afterbuy://afterbuy' }
const cluster = createSolanaMainnet({
  label: 'Mainnet',
  url: 'https://api.mainnet-beta.solana.com',
})
const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
})

export default function Layout() {
  const colors = useColors()
  const [loaded, fontError] = useFonts({
    SpaceRegular: require('../../assets/fonts/SpaceGrotesk_400Regular.ttf'),
    SpaceMedium: require('../../assets/fonts/SpaceGrotesk_500Medium.ttf'),
    SpaceBold: require('../../assets/fonts/SpaceGrotesk_700Bold.ttf'),
  })
  useEffect(() => {
    Appearance.setColorScheme('auto')
  }, [])
  if (!loaded && !fontError) return null
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <MobileWalletProvider cluster={cluster} identity={identity}>
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: colors.paper },
              }}
            />
            <StatusBar style="auto" />
          </MobileWalletProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  )
}
