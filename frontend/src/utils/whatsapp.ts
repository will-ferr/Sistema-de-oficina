import { formatCurrency, formatDate, formatPlate } from './format'
import { onlyDigits } from './validation'

/**
 * wa.me link that opens WhatsApp (app or web) with the message already typed: the attendant only
 * presses send. No account or API key needed; Brazilian numbers get the country code 55.
 */
export function whatsAppUrl(phone: string, text: string) {
  const digits = onlyDigits(phone)
  const international = digits.length <= 11 ? `55${digits}` : digits
  return `https://wa.me/${international}?text=${encodeURIComponent(text)}`
}

const firstName = (name: string) => name.trim().split(/\s+/)[0]

export const messages = {
  vehicleReady: (p: { workshop: string; customer: string; brand: string; model: string; plate: string; order: string; total: number }) =>
    `Olá, ${firstName(p.customer)}! Aqui é da ${p.workshop}. Seu ${p.brand} ${p.model} (placa ${formatPlate(p.plate)}) está pronto para retirada. ` +
    `Ordem de serviço ${p.order}, total de ${formatCurrency(p.total)}.`,

  overdueInstallment: (p: { workshop: string; customer: string; description: string; dueDate: string; amount: number }) =>
    `Olá, ${firstName(p.customer)}! Aqui é da ${p.workshop}. Consta em aberto "${p.description}", vencida em ${formatDate(p.dueDate)}, ` +
    `no valor de ${formatCurrency(p.amount)}. Se já pagou, por favor desconsidere esta mensagem.`,

  quoteLink: (p: { workshop: string; customer: string; brand: string; model: string; order: string; total: number; url: string }) =>
    `Olá, ${firstName(p.customer)}! Aqui é da ${p.workshop}. O orçamento do seu ${p.brand} ${p.model} (${p.order}) ficou em ${formatCurrency(p.total)}. ` +
    `Veja os detalhes e aprove por este link: ${p.url}`,

  maintenanceReminder: (p: { workshop: string; customer: string; brand: string; model: string; plate: string; service: string }) =>
    `Olá, ${firstName(p.customer)}! Aqui é da ${p.workshop}. Pelo histórico do seu ${p.brand} ${p.model} (placa ${formatPlate(p.plate)}), ` +
    `está na hora de: ${p.service}. Quer agendar um horário?`,
}
