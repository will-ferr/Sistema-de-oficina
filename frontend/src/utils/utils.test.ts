import { describe, expect, it } from 'vitest'
import { formatDate, formatDocument, formatPhone, formatPlate } from './format'
import { isValidCnpj, isValidCpf, isValidPlate } from './validation'

describe('document validation', () => {
  it.each(['529.982.247-25', '52998224725'])('accepts valid CPF %s', (cpf) => expect(isValidCpf(cpf)).toBe(true))
  it.each(['529.982.247-24', '111.111.111-11', '123'])('rejects invalid CPF %s', (cpf) => expect(isValidCpf(cpf)).toBe(false))
  it('accepts a valid CNPJ', () => expect(isValidCnpj('11.222.333/0001-81')).toBe(true))
  it('rejects an invalid CNPJ', () => expect(isValidCnpj('11.222.333/0001-80')).toBe(false))
})

describe('plates', () => {
  it.each(['ABC1234', 'abc-1234', 'BRA2E19'])('accepts %s', (plate) => expect(isValidPlate(plate)).toBe(true))
  it.each(['AB12345', 'ABCD123', ''])('rejects %s', (plate) => expect(isValidPlate(plate)).toBe(false))
  it('formats old plates with hyphen and Mercosul without', () => {
    expect(formatPlate('abc1234')).toBe('ABC-1234')
    expect(formatPlate('bra2e19')).toBe('BRA2E19')
  })
})

describe('formatting', () => {
  it('formats CPF, CNPJ and phones', () => {
    expect(formatDocument('52998224725')).toBe('529.982.247-25')
    expect(formatDocument('11222333000181')).toBe('11.222.333/0001-81')
    expect(formatPhone('11987654321')).toBe('(11) 98765-4321')
  })

  it('does not shift date-only values across time zones', () => {
    expect(formatDate('2026-01-01')).toBe('01/01/2026')
  })
})
