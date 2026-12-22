'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useSidebar } from '@/components/ui/sidebar'
import { supabaseBrowser } from '@/lib/supabase'
import {
  AgentLevel,
  EDO_SOUTH_LGAS,
  EDO_SOUTH_WARDS,
  EdoSouthLga,
  ElectionAgent,
  NIGERIAN_BANKS,
} from '@/lib/edo-south'
import { toast } from 'sonner'

const INITIAL_FORM = {
  full_name: '',
  phone: '',
  email: '',
  gender: '',
  agent_level: 'ward' as AgentLevel,
  lga: '' as '' | EdoSouthLga,
  ward: '',
  polling_unit: '',
  pvc_vin: '',
  pvc_image_url: '',
  photo_url: '',
  bank_name: '',
  account_number: '',
  account_name: '',
  notes: '',
  markVerified: true,
}

const selectClass =
  'w-full px-3 py-2.5 rounded-lg border border-border text-sm bg-white focus:outline-none focus:border-[#f97316]'
const labelClass = 'block text-xs font-bold text-ink-muted uppercase tracking-wider mb-1.5'

export default function RegisterPartyAgentPage() {
  const router = useRouter()
  const { toggleSidebar } = useSidebar()
  const [agents, setAgents] = useState<ElectionAgent[]>([])
  const [form, setForm] = useState(INITIAL_FORM)
  const [submitting, setSubmitting] = useState(false)
  const [saveAndContinue, setSaveAndContinue] = useState(false)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [uploadingPvc, setUploadingPvc] = useState(false)

  useEffect(() => {
    async function loadExistingSlots() {
      try {
        const res = await fetch('/api/admin/agents')
        const data = await res.json()
        if (res.ok) {
          setAgents(data.agents ?? [])
        }
      } catch {
        // Non-blocking: server still validates uniqueness on submit
      }
    }
    loadExistingSlots()
  }, [])

  const occupiedLgaSlots = useMemo(() => {
    const map = new Map<string, ElectionAgent>()
    agents
      .filter((a) => a.agent_level === 'lga' && a.verification_status !== 'rejected')
      .forEach((a) => map.set(a.lga, a))
    return map
  }, [agents])

  const occupiedWardSlots = useMemo(() => {
    const map = new Map<string, ElectionAgent>()
    agents
      .filter((a) => a.agent_level === 'ward' && a.ward && a.verification_status !== 'rejected')
      .forEach((a) => map.set(`${a.lga}::${a.ward}`, a))
    return map
  }, [agents])

  async function handleFileUpload(
    e: React.ChangeEvent<HTMLInputElement>,
    folder: 'agents/photos' | 'agents/pvc',
    field: 'photo_url' | 'pvc_image_url'
  ) {
    const file = e.target.files?.[0]
    if (!file) return

    if (file.size > 3 * 1024 * 1024) {
      toast.error('File is too large. Maximum size is 3MB.')
      e.target.value = ''
      return
    }

    const setUploading = field === 'photo_url' ? setUploadingPhoto : setUploadingPvc
    setUploading(true)
    try {
      const supabase = supabaseBrowser()
      const filePath = `${folder}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.\-_]/g, '_')}`
      const { error } = await supabase.storage.from('site-uploads').upload(filePath, file)
      if (error) {
        toast.error('Upload failed: ' + error.message)
        return
      }
      const { data } = supabase.storage.from('site-uploads').getPublicUrl(filePath)
      setForm((prev) => ({ ...prev, [field]: data.publicUrl }))
      toast.success(field === 'photo_url' ? 'Passport photo uploaded' : 'PVC image uploaded')
    } finally {
      setUploading(false)
    }
  }

  async function submitAgent(redirectAfter: boolean) {
    setSubmitting(true)
    try {
      const res = await fetch('/api/admin/agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || 'Failed to register agent')
        return
      }

      toast.success(`Agent ${data.agent.full_name} registered successfully!`)
      if (redirectAfter) {
        router.push('/admin/agents')
      } else {
        setAgents((prev) => [data.agent, ...prev])
        setForm({
          ...INITIAL_FORM,
          agent_level: form.agent_level,
          lga: form.lga,
        })
      }
    } catch {
      toast.error('Failed to register agent')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    await submitAgent(!saveAndContinue)
    setSaveAndContinue(false)
  }

  const availableWards = form.lga ? EDO_SOUTH_WARDS[form.lga] : []

  return (
    <div className="space-y-6 max-w-3xl">
      {/* Back link */}
      <div>
        <Link
          href="/admin/agents"
          className="text-[#f97316] text-sm font-semibold hover:underline"
        >
          ← Back to Party Agents
        </Link>
      </div>

      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-heading text-4xl text-[#01381d]">REGISTER PARTY AGENT</h1>
          <p className="text-ink-muted text-sm mt-1">
            Strictly 1 agent per LGA and 1 agent per Ward. PVC/VIN and Bank Account Number must be unique.
          </p>
        </div>
        <button
          className="lg:hidden p-2 text-gray-700"
          onClick={toggleSidebar}
          aria-label="Toggle menu"
        >
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M4 6h16M4 12h16M4 18h16"
            />
          </svg>
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* 1. Election Assignment */}
        <Card>
          <CardHeader>
            <CardTitle className="font-heading text-xl text-[#01381d]">
              1. ELECTION ASSIGNMENT
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Agent Level *</label>
              <select
                required
                value={form.agent_level}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    agent_level: e.target.value as AgentLevel,
                    ward: '',
                  }))
                }
                className={selectClass}
              >
                <option value="ward">Ward Agent (1 per Ward)</option>
                <option value="lga">LGA Collation Agent (1 per LGA)</option>
              </select>
            </div>

            <div>
              <label className={labelClass}>Edo South LGA *</label>
              <select
                required
                value={form.lga}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    lga: e.target.value as EdoSouthLga,
                    ward: '',
                  }))
                }
                className={selectClass}
              >
                <option value="">Select LGA...</option>
                {EDO_SOUTH_LGAS.map((lga) => {
                  const lgaTaken =
                    form.agent_level === 'lga' && occupiedLgaSlots.has(lga)
                  return (
                    <option key={lga} value={lga} disabled={lgaTaken}>
                      {lga} {lgaTaken ? '(Already Assigned)' : ''}
                    </option>
                  )
                })}
              </select>
            </div>

            {form.agent_level === 'ward' && (
              <div>
                <label className={labelClass}>Ward *</label>
                <select
                  required
                  disabled={!form.lga}
                  value={form.ward}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, ward: e.target.value }))
                  }
                  className={selectClass}
                >
                  <option value="">
                    {form.lga ? 'Select Ward...' : 'Select LGA first'}
                  </option>
                  {availableWards.map((ward) => {
                    const taken = occupiedWardSlots.has(`${form.lga}::${ward}`)
                    return (
                      <option key={ward} value={ward} disabled={taken}>
                        {ward} {taken ? '(Already Assigned)' : ''}
                      </option>
                    )
                  })}
                </select>
              </div>
            )}

            <div>
              <label className={labelClass}>Polling Unit (Optional)</label>
              <Input
                value={form.polling_unit}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, polling_unit: e.target.value }))
                }
                placeholder="e.g. PU 004, Primary School"
                className="field"
              />
            </div>
          </CardContent>
        </Card>

        {/* 2. Agent Personal Details */}
        <Card>
          <CardHeader>
            <CardTitle className="font-heading text-xl text-[#01381d]">
              2. AGENT PERSONAL DETAILS
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Full Name *</label>
                <Input
                  required
                  value={form.full_name}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, full_name: e.target.value }))
                  }
                  placeholder="Full name as on PVC"
                  className="field"
                />
              </div>
              <div>
                <label className={labelClass}>Phone Number *</label>
                <Input
                  required
                  value={form.phone}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, phone: e.target.value }))
                  }
                  placeholder="08012345678"
                  className="field"
                />
              </div>
              <div>
                <label className={labelClass}>Email (Optional)</label>
                <Input
                  type="email"
                  value={form.email}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, email: e.target.value }))
                  }
                  placeholder="agent@example.com"
                  className="field"
                />
              </div>
              <div>
                <label className={labelClass}>Gender (Optional)</label>
                <select
                  value={form.gender}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, gender: e.target.value }))
                  }
                  className={selectClass}
                >
                  <option value="">Select...</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </select>
              </div>
            </div>

            <div>
              <label className={labelClass}>Passport Photo (Optional)</label>
              <input
                type="file"
                accept="image/*"
                disabled={uploadingPhoto}
                onChange={(e) => handleFileUpload(e, 'agents/photos', 'photo_url')}
                className="block w-full text-xs text-gray-500 file:mr-3 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-xs file:font-semibold file:bg-[#015b2d] file:text-white hover:file:bg-[#01381d]"
              />
              {uploadingPhoto && (
                <p className="text-xs text-ink-muted mt-1">Uploading photo...</p>
              )}
              {form.photo_url && (
                <img
                  src={form.photo_url}
                  alt="Agent preview"
                  className="mt-3 h-20 w-20 rounded-xl object-cover border border-border"
                />
              )}
            </div>
          </CardContent>
        </Card>

        {/* 3. PVC Verification */}
        <Card>
          <CardHeader>
            <CardTitle className="font-heading text-xl text-[#01381d]">
              3. PVC VERIFICATION (MUST BE UNIQUE)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className={labelClass}>
                PVC / Voter Identification Number (VIN) *
              </label>
              <Input
                required
                value={form.pvc_vin}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    pvc_vin: e.target.value.toUpperCase(),
                  }))
                }
                placeholder="e.g. 90F5 B123 4567 8901 234"
                className="field font-mono uppercase"
              />
            </div>

            <div>
              <label className={labelClass}>PVC Card Photo / Scan (Optional)</label>
              <input
                type="file"
                accept="image/*"
                disabled={uploadingPvc}
                onChange={(e) => handleFileUpload(e, 'agents/pvc', 'pvc_image_url')}
                className="block w-full text-xs text-gray-500 file:mr-3 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-xs file:font-semibold file:bg-[#f97316] file:text-white hover:file:bg-[#01381d]"
              />
              {uploadingPvc && (
                <p className="text-xs text-ink-muted mt-1">Uploading PVC image...</p>
              )}
              {form.pvc_image_url && (
                <img
                  src={form.pvc_image_url}
                  alt="PVC preview"
                  className="mt-3 max-h-40 rounded-xl object-contain border border-border bg-gray-50"
                />
              )}
            </div>

            <label className="flex items-center gap-2.5 text-sm font-semibold text-gray-700 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={form.markVerified}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, markVerified: e.target.checked }))
                }
                className="rounded border-gray-300 w-4 h-4"
              />
              Mark PVC as Verified immediately (physical PVC inspected)
            </label>
          </CardContent>
        </Card>

        {/* 4. Bank & Payment Details */}
        <Card>
          <CardHeader>
            <CardTitle className="font-heading text-xl text-[#01381d]">
              4. PAYMENT / BANK DETAILS (ACCOUNT NUMBER MUST BE UNIQUE)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Bank Name *</label>
                <select
                  required
                  value={form.bank_name}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, bank_name: e.target.value }))
                  }
                  className={selectClass}
                >
                  <option value="">Select Bank...</option>
                  {NIGERIAN_BANKS.map((bank) => (
                    <option key={bank} value={bank}>
                      {bank}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={labelClass}>Account Number (10 Digits) *</label>
                <Input
                  required
                  maxLength={10}
                  inputMode="numeric"
                  value={form.account_number}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      account_number: e.target.value.replace(/\D/g, '').slice(0, 10),
                    }))
                  }
                  placeholder="0123456789"
                  className="field font-mono"
                />
              </div>

              <div className="sm:col-span-2">
                <label className={labelClass}>Account Name *</label>
                <Input
                  required
                  value={form.account_name}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, account_name: e.target.value }))
                  }
                  placeholder="Account holder's full name"
                  className="field"
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>Verification Notes (Optional)</label>
              <textarea
                rows={3}
                value={form.notes}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, notes: e.target.value }))
                }
                placeholder="Any notes about this agent or PVC verification..."
                className="w-full px-3 py-2 rounded-lg border border-border text-sm"
              />
            </div>
          </CardContent>
        </Card>

        {/* Submit Bar */}
        <div className="flex flex-wrap items-center justify-end gap-3 pb-8">
          <Link
            href="/admin/agents"
            className="px-5 py-2.5 bg-gray-100 text-gray-700 text-xs font-bold rounded-xl hover:bg-gray-200 transition-colors uppercase tracking-wider"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={submitting || uploadingPhoto || uploadingPvc}
            onClick={() => setSaveAndContinue(true)}
            className="px-5 py-2.5 bg-[#01381d] text-white text-xs font-bold rounded-xl hover:bg-[#015b2d] transition-colors uppercase tracking-wider disabled:opacity-60"
          >
            {submitting && saveAndContinue ? 'Saving...' : 'Save & Add Another'}
          </button>
          <button
            type="submit"
            disabled={submitting || uploadingPhoto || uploadingPvc}
            onClick={() => setSaveAndContinue(false)}
            className="px-6 py-2.5 bg-[#f97316] text-white text-xs font-bold rounded-xl hover:bg-[#01381d] transition-colors uppercase tracking-wider disabled:opacity-60"
          >
            {submitting && !saveAndContinue ? 'Saving...' : 'Register Agent'}
          </button>
        </div>
      </form>
    </div>
  )
}
