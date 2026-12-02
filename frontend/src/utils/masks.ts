import type { ChangeEvent } from 'react'

/**
 * Formats as the user types, following a pattern where 0 is a digit and A is a letter or digit.
 * Separators only appear once the next character exists, so deleting never gets stuck on a dot or dash.
 */
export function applyPattern(value: string, pattern: string) {
  const chars = [...value].filter((c) => /[0-9a-zA-Z]/.test(c))
  let out = ''
  let i = 0
  for (const slot of pattern) {
    if (i >= chars.length) break
    if (slot === '0') {
      if (!/\d/.test(chars[i])) {
        i++
        continue
      }
      out += chars[i++]
    } else if (slot === 'A') {
      out += chars[i++].toUpperCase()
    } else {
      out += slot
    }
  }
  return out
}

const digits = (value: string) => value.replace(/\D/g, '')

/** CPF up to 11 digits, CNPJ beyond that. */
export const maskDocument = (value: string) =>
  digits(value).length <= 11 ? applyPattern(digits(value), '000.000.000-00') : applyPattern(digits(value), '00.000.000/0000-00')

/** Landline (10 digits) or mobile (11 digits). */
export const maskPhone = (value: string) =>
  digits(value).length <= 10 ? applyPattern(digits(value), '(00) 0000-0000') : applyPattern(digits(value), '(00) 00000-0000')

export const maskCep = (value: string) => applyPattern(digits(value), '00000-000')

/** Old (ABC-1234) and Mercosul (ABC1D23) plates: letters and digits only, uppercase, 7 characters. */
export const maskPlate = (value: string) =>
  value
    .replace(/[^0-9a-zA-Z]/g, '')
    .toUpperCase()
    .slice(0, 7)

/** Wraps react-hook-form register() props so the field is masked while typing. */
export function withMask<P extends { onChange: (event: ChangeEvent<HTMLInputElement>) => unknown }>(
  props: P,
  mask: (value: string) => string,
): P {
  return {
    ...props,
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      event.target.value = mask(event.target.value)
      return props.onChange(event)
    },
  }
}
