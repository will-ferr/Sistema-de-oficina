import { describe, expect, it } from 'vitest'
import { maskCep, maskDocument, maskPhone, maskPlate } from './masks'

describe('input masks', () => {
  it('formats CPF while typing and switches to CNPJ after 11 digits', () => {
    expect(maskDocument('529')).toBe('529')
    expect(maskDocument('5299')).toBe('529.9')
    expect(maskDocument('52998224725')).toBe('529.982.247-25')
    expect(maskDocument('112223330001')).toBe('11.222.333/0001')
    expect(maskDocument('11.222.333/0001-81')).toBe('11.222.333/0001-81')
    expect(maskDocument('112223330001819999')).toBe('11.222.333/0001-81')
  })

  it('formats landlines and mobiles', () => {
    expect(maskPhone('11')).toBe('(11')
    expect(maskPhone('1133334444')).toBe('(11) 3333-4444')
    expect(maskPhone('11987654321')).toBe('(11) 98765-4321')
  })

  it('formats CEP and plates', () => {
    expect(maskCep('01001000')).toBe('01001-000')
    expect(maskPlate('abc-1d23x')).toBe('ABC1D23')
  })

  it('ignores letters typed in numeric fields', () => {
    expect(maskPhone('11a98765')).toBe('(11) 9876-5')
  })
})
