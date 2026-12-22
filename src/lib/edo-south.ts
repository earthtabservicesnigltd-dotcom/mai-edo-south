export const EDO_SOUTH_LGAS = [
  'Egor',
  'Ikpoba-Okha',
  'Oredo',
  'Orhionmwon',
  'Ovia North-East',
  'Ovia South-West',
  'Uhunmwonde',
] as const

export type EdoSouthLga = (typeof EDO_SOUTH_LGAS)[number]

export const EDO_SOUTH_WARD_COUNTS: Record<EdoSouthLga, number> = {
  Egor: 10,
  'Ikpoba-Okha': 10,
  Oredo: 12,
  Orhionmwon: 12,
  'Ovia North-East': 13,
  'Ovia South-West': 10,
  Uhunmwonde: 10,
}

export const EDO_SOUTH_WARDS: Record<EdoSouthLga, string[]> = Object.fromEntries(
  EDO_SOUTH_LGAS.map((lga) => [
    lga,
    Array.from({ length: EDO_SOUTH_WARD_COUNTS[lga] }, (_, i) => `Ward ${i + 1}`),
  ])
) as Record<EdoSouthLga, string[]>

export const TOTAL_EDO_SOUTH_LGAS = EDO_SOUTH_LGAS.length // 7
export const TOTAL_EDO_SOUTH_WARDS = Object.values(EDO_SOUTH_WARD_COUNTS).reduce(
  (sum, count) => sum + count,
  0
) // 77

export const NIGERIAN_BANKS = [
  'Access Bank',
  'Citibank Nigeria',
  'Ecobank Nigeria',
  'Fidelity Bank',
  'First Bank of Nigeria',
  'First City Monument Bank (FCMB)',
  'Globus Bank',
  'Guaranty Trust Bank (GTBank)',
  'Keystone Bank',
  'Kuda Bank',
  'Moniepoint MFB',
  'OPay',
  'Optimus Bank',
  'PalmPay',
  'Parallex Bank',
  'Polaris Bank',
  'PremiumTrust Bank',
  'Providus Bank',
  'Signature Bank',
  'Stanbic IBTC Bank',
  'Standard Chartered Bank',
  'Sterling Bank',
  'SunTrust Bank',
  'TAJBank',
  'Titan Trust Bank',
  'Union Bank of Nigeria',
  'United Bank for Africa (UBA)',
  'Unity Bank',
  'Wema Bank',
  'Zenith Bank',
  'Jaiz Bank',
  'Lotus Bank',
] as const

export type AgentLevel = 'lga' | 'ward'
export type VerificationStatus = 'pending' | 'verified' | 'rejected'
export type PaymentStatus = 'unpaid' | 'paid'

export interface ElectionAgent {
  id: string
  agent_code: string
  full_name: string
  phone: string
  email: string | null
  gender: string | null
  agent_level: AgentLevel
  lga: EdoSouthLga
  ward: string | null
  polling_unit: string | null
  pvc_vin: string
  pvc_image_url: string | null
  photo_url: string | null
  bank_name: string
  account_number: string
  account_name: string
  verification_status: VerificationStatus
  verified_at: string | null
  payment_status: PaymentStatus
  paid_at: string | null
  notes: string | null
  created_at: string
  updated_at: string
}

export function isValidEdoSouthLga(value: string): value is EdoSouthLga {
  return (EDO_SOUTH_LGAS as readonly string[]).includes(value)
}

export function isValidWardForLga(lga: EdoSouthLga, ward: string): boolean {
  return EDO_SOUTH_WARDS[lga].includes(ward)
}

export function normalizePvcVin(vin: string): string {
  return vin.trim().replace(/\s+/g, ' ').toUpperCase()
}

export function normalizeAccountNumber(accountNumber: string): string {
  return accountNumber.replace(/\D/g, '')
}

export function isValidAccountNumber(accountNumber: string): boolean {
  return /^\d{10}$/.test(normalizeAccountNumber(accountNumber))
}

export function parseWardNumber(ward: string | null | undefined): number {
  if (!ward) return 0
  const match = ward.match(/\d+/)
  return match ? parseInt(match[0], 10) : 0
}
