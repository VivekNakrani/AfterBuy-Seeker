import { useState, useEffect } from 'react'
import { Alert, TurboModuleRegistry, type TurboModule } from 'react-native'
import { TapIcon } from './morning'

interface ClipboardModule extends TurboModule {
  setString: (value: string) => void
}
export function Copy({ value, label = 'mint address' }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timeout = setTimeout(() => setCopied(false), 1500)
    return () => clearTimeout(timeout)
  }, [copied])
  function copy() {
    try {
      TurboModuleRegistry.getEnforcing<ClipboardModule>('Clipboard').setString(value)
      setCopied(true)
    } catch {
      Alert.alert('Copy unavailable', value)
    }
  }
  return (
    <TapIcon
      icon={copied ? 'checkmark' : 'copy-outline'}
      selected={copied}
      label={copied ? 'Copied' : 'Copy ' + label}
      onPress={copy}
    />
  )
}
