'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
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
import Link from 'next/link'
import Image from 'next/image'

const selectClass =
  'w-full px-3 py-2 rounded-lg border border-border text-sm bg-white focus:outline-none focus:border-[#f97316]'
const labelClass = 'block text-xs font-bold text-ink-muted uppercase tracking-wider mb-1'

export default function AgentDetailPage() {
  const { id } = useParams()
  const router = useRouter()
  const [agent, setAgent] = useState<ElectionAgent | null>(null)
  const [loading, setLoading] = useState(true)
  const [updating, setUpdating] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [savingEdit, setSavingEdit] = useState(false)
  const [uploadingPvc, setUploadingPvc] = useState(false)
  const [editForm, setEditForm] = useState({
    full_name: '',
    phone: '',
    email: '',
    gender: '',
    agent_level: 'ward' as AgentLevel,
    lga: 'Oredo' as EdoSouthLga,
    ward: '',
    polling_unit: '',
    pvc_vin: '',
    pvc_image_url: '',
    bank_name: '',
    account_number: '',
    account_name: '',
    notes: '',
  })

  useEffect(() => {
    async function fetchAgent() {
      try {
        const res = await fetch(`/api/admin/agents/${id}`)
        const data = await res.json()
        if (res.ok && data.agent) {
          setAgent(data.agent)
          hydrateEditForm(data.agent)
        }
      } finally {
        setLoading(false)
      }
    }
    fetchAgent()
  }, [id])

  function hydrateEditForm(a: ElectionAgent) {
    setEditForm({
      full_name: a.full_name,
      phone: a.phone,
      email: a.email ?? '',
      gender: a.gender ?? '',
      agent_level: a.agent_level,
      lga: a.lga,
      ward: a.ward ?? '',
      polling_unit: a.polling_unit ?? '',
      pvc_vin: a.pvc_vin,
      pvc_image_url: a.pvc_image_url ?? '',
      bank_name: a.bank_name,
      account_number: a.account_number,
      account_name: a.account_name,
      notes: a.notes ?? '',
    })
  }

  async function updateStatus(payload: {
    verification_status?: string
    payment_status?: string
  }) {
    setUpdating(true)
    try {
      const res = await fetch('/api/admin/agents', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...payload }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || 'Update failed')
        return
      }
      setAgent(data.agent)
      hydrateEditForm(data.agent)
      if (payload.verification_status) {
        toast.success(`Verification status updated to ${payload.verification_status}.`)
      } else if (payload.payment_status) {
        toast.success(`Payment status updated to ${payload.payment_status}.`)
      }
    } finally {
      setUpdating(false)
    }
  }

  async function handlePvcUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 3 * 1024 * 1024) {
      toast.error('File is too large. Maximum size is 3MB.')
      return
    }
    setUploadingPvc(true)
    try {
      const supabase = supabaseBrowser()
      const filePath = `agents/pvc/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.\-_]/g, '_')}`
      const { error } = await supabase.storage.from('site-uploads').upload(filePath, file)
      if (error) {
        toast.error('Upload failed: ' + error.message)
        return
      }
      const { data } = supabase.storage.from('site-uploads').getPublicUrl(filePath)
      setEditForm((prev) => ({ ...prev, pvc_image_url: data.publicUrl }))
      toast.success('PVC image uploaded')
    } finally {
      setUploadingPvc(false)
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault()
    setSavingEdit(true)
    try {
      const res = await fetch(`/api/admin/agents/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editForm),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || 'Failed to save changes')
        return
      }
      setAgent(data.agent)
      hydrateEditForm(data.agent)
      setEditOpen(false)
      toast.success('Agent details updated.')
    } finally {
      setSavingEdit(false)
    }
  }

  async function handleDelete() {
    if (!confirm('Permanently delete this party agent record?')) return
    setUpdating(true)
    try {
      const res = await fetch('/api/admin/agents', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      })
      if (!res.ok) {
        toast.error('Failed to delete agent')
        return
      }
      toast.success('Agent deleted')
      router.push('/admin/agents')
    } finally {
      setUpdating(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="loader" />
      </div>
    )
  }

  if (!agent) {
    return (
      <div className="text-center py-20">
        <p className="text-ink-muted">Party agent not found.</p>
        <Link
          href="/admin/agents"
          className="text-[#f97316] font-semibold hover:underline mt-4 block"
        >
          Back to Party Agents
        </Link>
      </div>
    )
  }

  const editWards = EDO_SOUTH_WARDS[editForm.lga] ?? []

  return (
    <div className="space-y-6 max-w-3xl">
      {/* Back + Edit */}
      <div className="flex items-center justify-between">
        <Link
          href="/admin/agents"
          className="text-[#f97316] text-sm font-semibold hover:underline"
        >
          ← Back to Party Agents
        </Link>
        <div className="flex gap-2">
          <button
            onClick={() => setEditOpen(true)}
            className="px-3 py-1.5 bg-[#01381d] text-white text-xs font-bold rounded-lg hover:bg-[#015b2d] transition-colors"
          >
            Edit Details
          </button>
          <button
            onClick={handleDelete}
            disabled={updating}
            className="px-3 py-1.5 bg-red-100 text-red-700 text-xs font-bold rounded-lg hover:bg-red-200 transition-colors"
          >
            Delete
          </button>
        </div>
      </div>

      {/* Header Card */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-start gap-5">
            <div className="w-20 h-20 rounded-2xl overflow-hidden bg-gray-100 border border-border shrink-0">
              {agent.photo_url ? (
                <Image
                  src={agent.photo_url}
                  alt={agent.full_name}
                  width={80}
                  height={80}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-gray-300 text-3xl">
                  👤
                </div>
              )}
            </div>

            <div className="flex-1">
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <div>
                  <h1 className="font-heading text-2xl text-[#01381d]">
                    {agent.full_name}
                  </h1>
                  <p className="font-mono text-sm text-[#f97316] font-bold mt-1">
                    {agent.agent_code}
                  </p>
                </div>
                <div className="flex gap-2">
                  <span
                    className={`inline-block px-3 py-1 rounded-full text-xs font-bold capitalize ${
                      agent.verification_status === 'verified'
                        ? 'bg-green-100 text-green-700'
                        : agent.verification_status === 'rejected'
                        ? 'bg-red-100 text-red-700'
                        : 'bg-orange-100 text-orange-700'
                    }`}
                  >
                    PVC: {agent.verification_status}
                  </span>
                  <span
                    className={`inline-block px-3 py-1 rounded-full text-xs font-bold capitalize ${
                      agent.payment_status === 'paid'
                        ? 'bg-green-100 text-green-700'
                        : 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    {agent.payment_status}
                  </span>
                </div>
              </div>

              <div className="flex gap-4 mt-3 flex-wrap text-sm text-ink-muted">
                <span>{agent.phone}</span>
                {agent.email && <span>{agent.email}</span>}
                {agent.gender && <span>{agent.gender}</span>}
              </div>

              <p className="text-xs text-ink-faint mt-2">
                Registered on{' '}
                {new Date(agent.created_at).toLocaleDateString('en-GB', {
                  day: '2-digit',
                  month: 'long',
                  year: 'numeric',
                })}
              </p>
            </div>
          </div>

          {/* Action Bar */}
          <div className="flex flex-wrap gap-2 mt-5 pt-5 border-t border-border">
            {agent.verification_status !== 'verified' && (
              <button
                onClick={() => updateStatus({ verification_status: 'verified' })}
                disabled={updating}
                className="px-4 py-2 bg-green-100 text-green-700 text-xs font-bold rounded-lg hover:bg-green-200 transition-colors"
              >
                ✅ Verify PVC
              </button>
            )}
            {agent.verification_status !== 'rejected' && (
              <button
                onClick={() => updateStatus({ verification_status: 'rejected' })}
                disabled={updating}
                className="px-4 py-2 bg-red-100 text-red-700 text-xs font-bold rounded-lg hover:bg-red-200 transition-colors"
              >
                Reject Agent
              </button>
            )}
            {agent.payment_status !== 'paid' ? (
              <button
                onClick={() => updateStatus({ payment_status: 'paid' })}
                disabled={updating}
                className="px-4 py-2 bg-orange-100 text-[#f97316] text-xs font-bold rounded-lg hover:bg-orange-200 transition-colors"
              >
                💳 Mark as Paid
              </button>
            ) : (
              <button
                onClick={() => updateStatus({ payment_status: 'unpaid' })}
                disabled={updating}
                className="px-4 py-2 bg-gray-100 text-gray-700 text-xs font-bold rounded-lg hover:bg-gray-200 transition-colors"
              >
                Mark as Unpaid
              </button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Assignment Card */}
      <Card>
        <CardHeader>
          <CardTitle className="font-heading text-xl text-[#01381d]">
            ELECTION ASSIGNMENT
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-4">
            <Field
              label="Agent Level"
              value={agent.agent_level === 'lga' ? 'LGA Collation Agent' : 'Ward Agent'}
            />
            <Field label="LGA (Edo South)" value={agent.lga} />
            <Field
              label="Ward"
              value={agent.agent_level === 'ward' ? agent.ward : 'All Wards (LGA Level)'}
            />
            <Field label="Polling Unit" value={agent.polling_unit} />
          </div>
        </CardContent>
      </Card>

      {/* PVC Verification Card */}
      <Card>
        <CardHeader>
          <CardTitle className="font-heading text-xl text-[#01381d]">
            PVC VERIFICATION
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-xs font-bold text-ink-muted uppercase tracking-wider mb-1">
                PVC / VIN Number (Unique)
              </p>
              <p className="text-base font-mono font-bold text-[#01381d]">
                {agent.pvc_vin}
              </p>
            </div>
            <Field
              label="Verified At"
              value={
                agent.verified_at
                  ? new Date(agent.verified_at).toLocaleString('en-GB')
                  : 'Not yet verified'
              }
            />
          </div>

          {agent.pvc_image_url && (
            <div>
              <p className="text-xs font-bold text-ink-muted uppercase tracking-wider mb-2">
                PVC Card Image
              </p>
              <a
                href={agent.pvc_image_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block"
              >
                <img
                  src={agent.pvc_image_url}
                  alt="PVC Card"
                  className="max-h-64 rounded-xl border border-border object-contain bg-gray-50"
                />
              </a>
            </div>
          )}

          {agent.notes && (
            <div>
              <p className="text-xs font-bold text-ink-muted uppercase tracking-wider mb-1">
                Admin Notes
              </p>
              <p className="text-sm leading-relaxed bg-gray-50 rounded-xl p-4">
                {agent.notes}
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Bank & Payment Details Card */}
      <Card>
        <CardHeader>
          <CardTitle className="font-heading text-xl text-[#01381d]">
            BANK &amp; PAYMENT DETAILS
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Bank Name" value={agent.bank_name} />
            <div>
              <p className="text-xs font-bold text-ink-muted uppercase tracking-wider mb-1">
                Account Number (Unique)
              </p>
              <p className="text-base font-mono font-bold text-[#01381d]">
                {agent.account_number}
              </p>
            </div>
            <Field label="Account Name" value={agent.account_name} />
            <Field
              label="Paid At"
              value={
                agent.paid_at
                  ? new Date(agent.paid_at).toLocaleString('en-GB')
                  : 'Not yet paid'
              }
            />
          </div>
        </CardContent>
      </Card>

      {/* Edit Dialog */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-heading text-2xl text-[#01381d]">
              EDIT PARTY AGENT
            </DialogTitle>
            <DialogDescription>
              Update agent details. PVC/VIN, account number, and ward/LGA uniqueness remain enforced.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveEdit} className="space-y-4 mt-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Full Name *</label>
                <Input
                  required
                  value={editForm.full_name}
                  onChange={(e) =>
                    setEditForm((prev) => ({ ...prev, full_name: e.target.value }))
                  }
                  className="field"
                />
              </div>
              <div>
                <label className={labelClass}>Phone *</label>
                <Input
                  required
                  value={editForm.phone}
                  onChange={(e) =>
                    setEditForm((prev) => ({ ...prev, phone: e.target.value }))
                  }
                  className="field"
                />
              </div>
              <div>
                <label className={labelClass}>Agent Level *</label>
                <select
                  value={editForm.agent_level}
                  onChange={(e) =>
                    setEditForm((prev) => ({
                      ...prev,
                      agent_level: e.target.value as AgentLevel,
                      ward: '',
                    }))
                  }
                  className={selectClass}
                >
                  <option value="ward">Ward Agent</option>
                  <option value="lga">LGA Agent</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>LGA *</label>
                <select
                  value={editForm.lga}
                  onChange={(e) =>
                    setEditForm((prev) => ({
                      ...prev,
                      lga: e.target.value as EdoSouthLga,
                      ward: '',
                    }))
                  }
                  className={selectClass}
                >
                  {EDO_SOUTH_LGAS.map((lga) => (
                    <option key={lga} value={lga}>
                      {lga}
                    </option>
                  ))}
                </select>
              </div>
              {editForm.agent_level === 'ward' && (
                <div>
                  <label className={labelClass}>Ward *</label>
                  <select
                    required
                    value={editForm.ward}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, ward: e.target.value }))
                    }
                    className={selectClass}
                  >
                    <option value="">Select Ward...</option>
                    {editWards.map((w) => (
                      <option key={w} value={w}>
                        {w}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className={labelClass}>Polling Unit</label>
                <Input
                  value={editForm.polling_unit}
                  onChange={(e) =>
                    setEditForm((prev) => ({ ...prev, polling_unit: e.target.value }))
                  }
                  className="field"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border">
              <div className="sm:col-span-2">
                <label className={labelClass}>PVC / VIN Number *</label>
                <Input
                  required
                  value={editForm.pvc_vin}
                  onChange={(e) =>
                    setEditForm((prev) => ({
                      ...prev,
                      pvc_vin: e.target.value.toUpperCase(),
                    }))
                  }
                  className="field font-mono uppercase"
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass}>Update PVC Image (Optional)</label>
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploadingPvc}
                  onChange={handlePvcUpload}
                  className="block w-full text-xs text-gray-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-full file:border-0 file:text-xs file:font-semibold file:bg-[#f97316] file:text-white"
                />
              </div>
              <div>
                <label className={labelClass}>Bank Name *</label>
                <select
                  required
                  value={editForm.bank_name}
                  onChange={(e) =>
                    setEditForm((prev) => ({ ...prev, bank_name: e.target.value }))
                  }
                  className={selectClass}
                >
                  {NIGERIAN_BANKS.map((b) => (
                    <option key={b} value={b}>
                      {b}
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
                  value={editForm.account_number}
                  onChange={(e) =>
                    setEditForm((prev) => ({
                      ...prev,
                      account_number: e.target.value.replace(/\D/g, '').slice(0, 10),
                    }))
                  }
                  className="field font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass}>Account Name *</label>
                <Input
                  required
                  value={editForm.account_name}
                  onChange={(e) =>
                    setEditForm((prev) => ({ ...prev, account_name: e.target.value }))
                  }
                  className="field"
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass}>Admin Notes</label>
                <textarea
                  rows={2}
                  value={editForm.notes}
                  onChange={(e) =>
                    setEditForm((prev) => ({ ...prev, notes: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-border text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="px-4 py-2 bg-gray-100 text-gray-700 text-xs font-bold rounded-xl"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit || uploadingPvc}
                className="px-4 py-2 bg-[#f97316] text-white text-xs font-bold rounded-xl hover:bg-[#01381d] transition-colors disabled:opacity-60"
              >
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function Field({
  label,
  value,
  full,
}: {
  label: string
  value: string | null | undefined
  full?: boolean
}) {
  return (
    <div className={full ? 'col-span-2' : ''}>
      <p className="text-xs font-bold text-ink-muted uppercase tracking-wider mb-1">
        {label}
      </p>
      <p className="text-sm font-semibold">{value || '—'}</p>
    </div>
  )
}
