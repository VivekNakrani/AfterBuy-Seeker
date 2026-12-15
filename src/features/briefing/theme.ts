import { useColorScheme } from 'react-native'

export const apricot = '#FFB576'
export const navy = '#142E4B'
export const fonts = { regular: 'SpaceRegular', medium: 'SpaceMedium', bold: 'SpaceBold' }
export const light = {
  dark: false,
  paper: '#F3F8FC',
  surface: '#FFFFFFA8',
  glass: '#FCFDFFDD',
  ink: '#142F49',
  muted: '#50687D',
  line: '#7299B735',
  rim: '#FFFFFFEF',
  accent: '#155E98',
  positive: '#087953',
  negative: '#C13B50',
  tint: '#E3F0FB',
  sky: '#C7E6FF',
  dawn: '#FFE7CC',
  haze: '#FFE6DE',
  sea: '#95C9E3',
}
export const dark = {
  dark: true,
  paper: '#101D31',
  surface: '#263C58AC',
  glass: '#192E48E3',
  ink: '#F8FBFF',
  muted: '#BED0DF',
  line: '#B4D8FF33',
  rim: '#DEF0FF32',
  accent: '#FFC391',
  positive: '#62DFB0',
  negative: '#FF92A1',
  tint: '#294662',
  sky: '#1A3458',
  dawn: '#764E57',
  haze: '#533744',
  sea: '#416E90',
}
export type Palette = typeof light
export function useColors() {
  return useColorScheme() === 'dark' ? dark : light
}
export function tone(n: number | null, colors: Palette) {
  return n === null || n === 0 ? colors.muted : n > 0 ? colors.positive : colors.negative
}
