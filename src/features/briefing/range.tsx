import { useState } from 'react'
import { Modal, Pressable, ScrollView, Text, TextInput, View, KeyboardAvoidingView, Platform } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import type { Range } from './briefing-data'
import { fonts, navy, apricot, useColors } from './theme'
import { TapIcon } from './morning'

const pad = (n: number) => String(n).padStart(2, '0')
export function clock(at: number | string) {
  const date = new Date(at)
  return pad(date.getHours()) + ':' + pad(date.getMinutes())
}
export function day(at: number | string, year = false) {
  return new Date(at).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(year ? { year: 'numeric' } : {}),
  })
}
export const stamp = (at: number | string) => day(at) + '  ' + clock(at)
export function zone(at: number) {
  const offset = -new Date(at).getTimezoneOffset()
  const label =
    'UTC' + (offset >= 0 ? '+' : '−') + pad(Math.floor(Math.abs(offset) / 60)) + ':' + pad(Math.abs(offset) % 60)
  try {
    const name = Intl.DateTimeFormat().resolvedOptions().timeZone
    return name && name !== 'UTC' ? name.split('/').pop()?.replaceAll('_', ' ') + '  ' + label : label
  } catch {
    return label
  }
}
function parts(ms: number) {
  const date = new Date(ms)
  return {
    year: date.getFullYear(),
    month: date.getMonth(),
    day: date.getDate(),
    hour: pad(date.getHours()),
    minute: pad(date.getMinutes()),
    original: ms,
  }
}
export function localTime(p: ReturnType<typeof parts>) {
  if (!/^\d{1,2}$/.test(p.hour) || !/^\d{1,2}$/.test(p.minute)) return NaN
  const matches = (d: Date) =>
    d.getFullYear() === p.year &&
    d.getMonth() === p.month &&
    d.getDate() === p.day &&
    d.getHours() === Number(p.hour) &&
    d.getMinutes() === Number(p.minute)
  if (matches(new Date(p.original))) return p.original
  const date = new Date(p.year, p.month, p.day, Number(p.hour), Number(p.minute))
  return matches(date) ? date.getTime() : NaN
}
export function Calendar({ initial, close, apply }: { initial: Range; close: () => void; apply: (v: Range) => void }) {
  const c = useColors()
  const [draft, setDraft] = useState(() => [parts(initial.start), parts(initial.end)])
  const [field, setField] = useState(0)
  const [error, setError] = useState('')
  const selected = draft[field]
  const [page, setPage] = useState(() => new Date(selected.year, selected.month, 1))
  const y = page.getFullYear(),
    m = page.getMonth()
  const first = (page.getDay() + 6) % 7
  const last = new Date(y, m + 1, 0).getDate()
  const subtle = { fontFamily: fonts.medium, fontSize: 13, color: c.muted }
  function update(change: Partial<typeof selected>) {
    setError('')
    setDraft(draft.map((v, i) => (field === i ? { ...v, ...change } : v)))
  }
  function submit() {
    const [start, end] = draft.map(localTime)
    if (!Number.isFinite(start) || !Number.isFinite(end)) return setError('Enter a valid local time in 24-hour format.')
    if (start >= end) return setError('End must be after start.')
    if (end > Date.now()) return setError('Choose an end time in the past.')
    if (start < Date.UTC(2020, 0)) return setError('Choose a date in 2020 or later.')
    apply({ start, end })
  }
  const timestamp = localTime(selected)
  return (
    <Modal animationType="slide" transparent onRequestClose={close}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#091D3977' }}
      >
        <Pressable onPress={close} accessibilityLabel="Close date picker" style={{ flex: 1 }} />
        <SafeAreaView
          edges={['bottom']}
          style={{ backgroundColor: c.paper, borderTopLeftRadius: 30, borderTopRightRadius: 30, maxHeight: '94%' }}
        >
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 18, gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ fontFamily: fonts.bold, color: c.ink, fontSize: 24 }}>Time range</Text>
              <TapIcon icon="close" label="Close" onPress={close} />
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {draft.map((p, i) => (
                <Pressable
                  key={i}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: field === i }}
                  onPress={() => {
                    setField(i)
                    setPage(new Date(p.year, p.month, 1))
                  }}
                  style={{
                    flex: 1,
                    padding: 12,
                    borderRadius: 18,
                    backgroundColor: c.surface,
                    borderWidth: 1,
                    borderColor: i === field ? c.accent : c.line,
                  }}
                >
                  <Text style={subtle}>{i ? 'To' : 'From'}</Text>
                  <Text style={{ fontFamily: fonts.bold, fontSize: 16, color: c.ink }}>
                    {day(new Date(p.year, p.month, p.day).getTime())} {p.hour}:{p.minute}
                  </Text>
                </Pressable>
              ))}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <TapIcon icon="chevron-back" label="Previous month" onPress={() => setPage(new Date(y, m - 1, 1))} />
              <Text style={{ fontFamily: fonts.bold, fontSize: 17, color: c.ink }}>
                {page.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
              </Text>
              <TapIcon icon="chevron-forward" label="Next month" onPress={() => setPage(new Date(y, m + 1, 1))} />
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {'MTWTFSS'.split('').map((d, i) => (
                <Text key={i} style={[subtle, { width: '14.28%', textAlign: 'center', marginBottom: 6 }]}>
                  {d}
                </Text>
              ))}
              {Array.from({ length: first + last }, (_, i) => {
                const date = i - first + 1
                const active = selected.year === y && selected.month === m && selected.day === date
                return (
                  <View style={{ width: '14.28%', alignItems: 'center' }} key={i}>
                    {date > 0 && (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        onPress={() => update({ year: y, month: m, day: date })}
                        style={{
                          height: 38,
                          width: 38,
                          borderRadius: 19,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: active ? apricot : 'transparent',
                        }}
                      >
                        <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: active ? navy : c.ink }}>
                          {date}
                        </Text>
                      </Pressable>
                    )}
                  </View>
                )
              })}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={{ flex: 1 }}>
                <Text style={[subtle, { color: c.ink }]}>{field ? 'End time' : 'Start time'}</Text>
                <Text style={subtle}>{zone(Number.isFinite(timestamp) ? timestamp : selected.original)}</Text>
              </View>
              {(['hour', 'minute'] as const).map((part) => (
                <View key={field + part} style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                  {part === 'minute' && <Text style={subtle}>:</Text>}
                  <TextInput
                    value={selected[part]}
                    accessibilityLabel={part}
                    keyboardType="number-pad"
                    selectTextOnFocus
                    maxLength={2}
                    onChangeText={(value) => update({ [part]: value.replace(/\D/g, '') })}
                    style={{
                      padding: 10,
                      width: 56,
                      fontFamily: fonts.bold,
                      fontSize: 21,
                      color: c.ink,
                      backgroundColor: c.tint,
                      borderRadius: 12,
                      textAlign: 'center',
                    }}
                  />
                </View>
              ))}
            </View>
            {!!error && (
              <Text accessibilityRole="alert" style={[subtle, { color: c.negative }]}>
                {error}
              </Text>
            )}
            <Pressable
              accessibilityRole="button"
              onPress={submit}
              style={{ borderRadius: 28, padding: 16, alignItems: 'center', backgroundColor: apricot }}
            >
              <Text style={{ fontFamily: fonts.bold, fontSize: 17, color: navy }}>Apply range</Text>
            </Pressable>
          </ScrollView>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  )
}
