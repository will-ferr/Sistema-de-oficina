import { z } from 'zod'

export const passwordSchema = z
  .string()
  .min(8, 'A senha deve ter pelo menos 8 caracteres.')
  .regex(/[A-Z]/, 'A senha deve conter uma letra maiúscula.')
  .regex(/[a-z]/, 'A senha deve conter uma letra minúscula.')
  .regex(/[0-9]/, 'A senha deve conter um número.')

export const emailSchema = z.string().trim().min(1, 'Informe o e-mail.').email('E-mail inválido.')

export const optionalEmailSchema = z.union([z.literal(''), z.string().trim().email('E-mail inválido.')])

/** Digits only, for CPF, CNPJ, CEP and phone numbers. */
export const onlyDigits = (value: string) => value.replace(/\D/g, '')

export function isValidCpf(value: string): boolean {
  const cpf = onlyDigits(value)
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false
  const digit = (length: number) => {
    const sum = cpf
      .slice(0, length)
      .split('')
      .reduce((acc, d, i) => acc + Number(d) * (length + 1 - i), 0)
    const rest = (sum * 10) % 11
    return rest === 10 ? 0 : rest
  }
  return digit(9) === Number(cpf[9]) && digit(10) === Number(cpf[10])
}

export function isValidCnpj(value: string): boolean {
  const cnpj = onlyDigits(value)
  if (cnpj.length !== 14 || /^(\d)\1{13}$/.test(cnpj)) return false
  const digit = (length: number) => {
    const weights = length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
    const sum = weights.reduce((acc, w, i) => acc + Number(cnpj[i]) * w, 0)
    const rest = sum % 11
    return rest < 2 ? 0 : 11 - rest
  }
  return digit(12) === Number(cnpj[12]) && digit(13) === Number(cnpj[13])
}

/** Old (ABC1234) and Mercosul (ABC1D23) plates. */
export const isValidPlate = (value: string) => /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(value.replace(/[^A-Za-z0-9]/g, '').toUpperCase())
