'use client'

import { useEffect, useMemo, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useSidebar } from '@/components/ui/sidebar'
import { supabaseBrowser } from '@/lib/supabase'
import {
  AgentLevel,
  EDO_SOUTH_LGAS,
  EDO_SOUTH_WARDS,
  EdoSouthLga,
  ElectionAgent,
  NIGERIAN_BANKS,
  parseWardNumber,
  TOTAL_EDO_SOUTH_LGAS,
  TOTAL_EDO_SOUTH_WARDS,
} from '@/lib/edo-south'
import Image from 'next/image'
import Link from 'next/link'
import { toast } from 'sonner'
import * as XLSX from 'xlsx'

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
  'w-full px-3 py-2 rounded-lg border border-border text-sm bg-white focus:outline-none focus:border-[#f97316]'
const labelClass = 'block text-xs font-bold text-ink-muted uppercase tracking-wider mb-1'

export default function PartyAgentsPage() {
  const [agents, setAgents] = useState<ElectionAgent[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [levelFilter, setLevelFilter] = useState<'all' | AgentLevel>('all')
  const [lgaFilter, setLgaFilter] = useState('all')
  const [modalOpen, setModalOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [uploadingPvc, setUploadingPvc] = useState(false)
  const [form, setForm] = useState(INITIAL_FORM)
  const { toggleSidebar } = useSidebar()

  async function fetchAgents() {
    try {
      const res = await fetch('/api/admin/agents')
      const data = await res.json()
      if (res.ok) {
        setAgents(data.agents ?? [])
      } else {
        toast.error(data.error || 'Failed to load party agents')
      }
    } catch {
      toast.error('Failed to load party agents')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchAgents()
  }, [])

  // Track occupied LGA and Ward slots (excluding rejected agents)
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

  const summary = useMemo(() => {
    return {
      lgaCovered: occupiedLgaSlots.size,
      wardCovered: occupiedWardSlots.size,
      verified: agents.filter((a) => a.verification_status === 'verified').length,
      pending: agents.filter((a) => a.verification_status === 'pending').length,
      paid: agents.filter((a) => a.payment_status === 'paid').length,
    }
  }, [agents, occupiedLgaSlots, occupiedWardSlots])

  const filtered = useMemo(() => {
    let result = agents
    if (statusFilter !== 'all') {
      result = result.filter((a) => a.verification_status === statusFilter)
    }
    if (levelFilter !== 'all') {
      result = result.filter((a) => a.agent_level === levelFilter)
    }
    if (lgaFilter !== 'all') {
      result = result.filter((a) => a.lga === lgaFilter)
    }
    if (search.trim()) {
      const q = search.toLowerCase().trim()
      result = result.filter(
        (a) =>
          a.full_name.toLowerCase().includes(q) ||
          a.agent_code.toLowerCase().includes(q) ||
          a.pvc_vin.toLowerCase().includes(q) ||
          a.account_number.toLowerCase().includes(q) ||
          a.phone.toLowerCase().includes(q) ||
          a.lga.toLowerCase().includes(q) ||
          (a.ward && a.ward.toLowerCase().includes(q)) ||
          a.bank_name.toLowerCase().includes(q)
      )
    }
    return result
  }, [agents, statusFilter, levelFilter, lgaFilter, search])

  function exportToExcel() {
    const exportData = [...filtered]
      .sort((a, b) => {
        const lgaCompare = a.lga.localeCompare(b.lga)
        if (lgaCompare !== 0) return lgaCompare
        if (a.agent_level !== b.agent_level) {
          return a.agent_level === 'lga' ? -1 : 1
        }
        return parseWardNumber(a.ward) - parseWardNumber(b.ward)
      })
      .map((a) => ({
        'Agent Code': a.agent_code,
        'Full Name': a.full_name,
        Level: a.agent_level === 'lga' ? 'LGA Agent' : 'Ward Agent',
        LGA: a.lga,
        Ward: a.ward || 'All Wards (LGA)',
        'Polling Unit': a.polling_unit || '',
        Phone: a.phone,
        Email: a.email || '',
        'PVC / VIN': a.pvc_vin,
        'Bank Name': a.bank_name,
        'Account Number': a.account_number,
        'Account Name': a.account_name,
        'PVC Status': a.verification_status,
        'Payment Status': a.payment_status,
        'Date Registered': new Date(a.created_at).toLocaleDateString('en-GB'),
      }))

    const worksheet = XLSX.utils.json_to_sheet(exportData)
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Party Agents')
    XLSX.writeFile(
      workbook,
      `MAI-Party-Agents-${new Date().toISOString().split('T')[0]}.xlsx`
    )
  }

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

  async function handleCreateAgent(e: React.FormEvent) {
    e.preventDefault()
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

      setAgents((prev) => [data.agent, ...prev])
      setForm(INITIAL_FORM)
      setModalOpen(false)
      toast.success(`Agent ${data.agent.full_name} registered successfully!`)
    } catch {
      toast.error('Failed to register agent')
    } finally {
      setSubmitting(false)
    }
  }

  async function updateAgentStatus(
    id: string,
    payload: { verification_status?: string; payment_status?: string }
  ) {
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
      setAgents((prev) => prev.map((a) => (a.id === id ? data.agent : a)))
      if (payload.verification_status) {
        toast.success(`Agent marked as ${payload.verification_status}`)
      } else if (payload.payment_status) {
        toast.success(`Payment marked as ${payload.payment_status}`)
      }
    } catch {
      toast.error('Update failed')
    }
  }

  const availableWards = form.lga ? EDO_SOUTH_WARDS[form.lga] : []
  const STATUS_TABS = ['all', 'pending', 'verified', 'rejected']

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-heading text-4xl text-[#01381d]">PARTY AGENTS</h1>
          <p className="text-ink-muted text-sm mt-1">
            Verify Edo South LGA &amp; Ward election agents via unique PVC/VIN and manage payout accounts.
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

      {/* Coverage & Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between mb-2">
              <div className="w-9 h-9 bg-[#01381d] rounded-xl flex items-center justify-center text-base">
                🏛️
              </div>
              <span className="font-heading text-2xl text-[#01381d]">
                {summary.lgaCovered}/{TOTAL_EDO_SOUTH_LGAS}
              </span>
            </div>
            <p className="text-xs font-semibold text-ink-muted uppercase tracking-wider">
              LGA Agents Assigned
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between mb-2">
              <div className="w-9 h-9 bg-[#015b2d] rounded-xl flex items-center justify-center text-base">
                🗳️
              </div>
              <span className="font-heading text-2xl text-[#01381d]">
                {summary.wardCovered}/{TOTAL_EDO_SOUTH_WARDS}
              </span>
            </div>
            <p className="text-xs font-semibold text-ink-muted uppercase tracking-wider">
              Ward Agents Assigned
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between mb-2">
              <div className="w-9 h-9 bg-green-700 rounded-xl flex items-center justify-center text-base">
                ✅
              </div>
              <span className="font-heading text-2xl text-[#01381d]">{summary.verified}</span>
            </div>
            <p className="text-xs font-semibold text-ink-muted uppercase tracking-wider">
              PVC Verified ({summary.pending} pending)
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between mb-2">
              <div className="w-9 h-9 bg-[#f97316] rounded-xl flex items-center justify-center text-base">
                💳
              </div>
              <span className="font-heading text-2xl text-[#01381d]">{summary.paid}</span>
            </div>
            <p className="text-xs font-semibold text-ink-muted uppercase tracking-wider">
              Agents Paid
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Main Directory Card */}
      <Card>
        <CardHeader>
          <div className="flex flex-col lg:flex-row gap-4 items-start lg:items-center justify-between">
            <CardTitle className="font-heading text-xl text-[#01381d]">
              ALL PARTY AGENTS{' '}
              <span className="text-ink-muted font-sans text-sm font-normal">
                ({filtered.length})
              </span>
            </CardTitle>

            <div className="flex flex-wrap gap-3 items-center w-full lg:w-auto">
              <button
                onClick={() => setModalOpen(true)}
                className="px-4 py-2 bg-[#f97316] text-white text-xs font-bold rounded-xl hover:bg-[#01381d] transition-colors uppercase tracking-wider whitespace-nowrap"
              >
                + Register Agent
              </button>
              <Input
                placeholder="Search name, PVC/VIN, account, LGA..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="field sm:w-64"
              />
              <button
                onClick={exportToExcel}
                disabled={filtered.length === 0}
                className="px-4 py-2 bg-[#01381d] text-white text-xs font-bold rounded-xl hover:bg-[#015b2d] transition-colors uppercase tracking-wider whitespace-nowrap disabled:opacity-50"
              >
                📊 Export to Excel
              </button>
            </div>
          </div>

          {/* Filter Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 mt-4">
            {/* Verification Status Tabs */}
            <div className="flex gap-2 flex-wrap">
              {STATUS_TABS.map((tab) => (
                <button
                  key={tab}
                  onClick={() => setStatusFilter(tab)}
                  className={`px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider transition-colors ${
                    statusFilter === tab
                      ? 'bg-[#01381d] text-white'
                      : 'bg-gray-100 text-ink-muted hover:bg-gray-200'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            {/* Level + LGA Filters */}
            <div className="flex gap-2 flex-wrap items-center">
              <select
                value={levelFilter}
                onChange={(e) => setLevelFilter(e.target.value as 'all' | AgentLevel)}
                className="px-3 py-1.5 rounded-lg border border-border text-xs font-semibold bg-white"
              >
                <option value="all">All Levels</option>
                <option value="lga">LGA Agents</option>
                <option value="ward">Ward Agents</option>
              </select>

              <select
                value={lgaFilter}
                onChange={(e) => setLgaFilter(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-border text-xs font-semibold bg-white"
              >
                <option value="all">All 7 Edo South LGAs</option>
                {EDO_SOUTH_LGAS.map((lga) => (
                  <option key={lga} value={lga}>
                    {lga}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {loading ? (
            <div className="space-y-3">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="h-16 bg-gray-100 rounded animate-pulse" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-12 space-y-3">
              <p className="text-ink-muted text-sm">No party agents found.</p>
              <button
                onClick={() => setModalOpen(true)}
                className="px-4 py-2 bg-[#01381d] text-white text-xs font-bold rounded-xl hover:bg-[#015b2d] transition-colors uppercase tracking-wider"
              >
                Register First Agent
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left py-3 px-2 text-ink-muted font-semibold text-xs uppercase tracking-wider">
                      Photo
                    </th>
                    <th className="text-left py-3 px-2 text-ink-muted font-semibold text-xs uppercase tracking-wider">
                      Code
                    </th>
                    <th className="text-left py-3 px-2 text-ink-muted font-semibold text-xs uppercase tracking-wider">
                      Agent
                    </th>
                    <th className="text-left py-3 px-2 text-ink-muted font-semibold text-xs uppercase tracking-wider">
                      Assignment
                    </th>
                    <th className="text-left py-3 px-2 text-ink-muted font-semibold text-xs uppercase tracking-wider">
                      PVC / VIN
                    </th>
                    <th className="text-left py-3 px-2 text-ink-muted font-semibold text-xs uppercase tracking-wider">
                      Bank Account
                    </th>
                    <th className="text-left py-3 px-2 text-ink-muted font-semibold text-xs uppercase tracking-wider">
                      PVC Status
                    </th>
                    <th className="text-left py-3 px-2 text-ink-muted font-semibold text-xs uppercase tracking-wider">
                      Payment
                    </th>
                    <th className="text-left py-3 px-2 text-ink-muted font-semibold text-xs uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((a) => (
                    <tr
                      key={a.id}
                      className="border-b border-border last:border-0 hover:bg-gray-50 transition-colors"
                    >
                      <td className="py-3 px-2">
                        <div className="w-10 h-10 rounded-full overflow-hidden bg-gray-100 border border-border">
                          {a.photo_url ? (
                            <Image
                              src={a.photo_url}
                              alt={a.full_name}
                              width={40}
                              height={40}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-gray-400 text-base">
                              👤
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-2 font-mono text-xs text-[#f97316] font-bold whitespace-nowrap">
                        {a.agent_code}
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap">
                        <Link
                          href={`/admin/agents/${a.id}`}
                          className="font-semibold hover:text-[#f97316] transition-colors block"
                        >
                          {a.full_name}
                        </Link>
                        <span className="text-xs text-ink-muted">{a.phone}</span>
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-bold mr-1.5 ${
                            a.agent_level === 'lga'
                              ? 'bg-[#01381d]/10 text-[#01381d]'
                              : 'bg-blue-100 text-blue-700'
                          }`}
                        >
                          {a.agent_level === 'lga' ? 'LGA' : 'Ward'}
                        </span>
                        <span className="font-medium text-gray-800">
                          {a.lga}
                          {a.ward ? ` • ${a.ward}` : ''}
                        </span>
                      </td>
                      <td className="py-3 px-2 font-mono text-xs font-semibold text-gray-800 whitespace-nowrap">
                        {a.pvc_vin}
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap">
                        <div className="font-mono text-xs font-semibold text-gray-800">
                          {a.account_number}
                        </div>
                        <div className="text-xs text-ink-muted">{a.bank_name}</div>
                      </td>
                      <td className="py-3 px-2">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-xs font-bold capitalize ${
                            a.verification_status === 'verified'
                              ? 'bg-green-100 text-green-700'
                              : a.verification_status === 'rejected'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-orange-100 text-orange-700'
                          }`}
                        >
                          {a.verification_status}
                        </span>
                      </td>
                      <td className="py-3 px-2">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-xs font-bold capitalize ${
                            a.payment_status === 'paid'
                              ? 'bg-green-100 text-green-700'
                              : 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {a.payment_status}
                        </span>
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap">
                        <div className="flex gap-1.5">
                          {a.verification_status !== 'verified' && (
                            <button
                              onClick={() =>
                                updateAgentStatus(a.id, { verification_status: 'verified' })
                              }
                              className="px-2.5 py-1 bg-green-100 text-green-700 text-xs font-bold rounded-lg hover:bg-green-200 transition-colors"
                            >
                              Verify
                            </button>
                          )}
                          {a.verification_status === 'verified' &&
                            a.payment_status !== 'paid' && (
                              <button
                                onClick={() =>
                                  updateAgentStatus(a.id, { payment_status: 'paid' })
                                }
                                className="px-2.5 py-1 bg-orange-100 text-[#f97316] text-xs font-bold rounded-lg hover:bg-orange-200 transition-colors"
                              >
                                Mark Paid
                              </button>
                            )}
                          <Link
                            href={`/admin/agents/${a.id}`}
                            className="px-2.5 py-1 bg-gray-100 text-gray-700 text-xs font-bold rounded-lg hover:bg-gray-200 transition-colors"
                          >
                            View
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Register Party Agent Dialog */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-heading text-2xl text-[#01381d]">
              REGISTER PARTY AGENT
            </DialogTitle>
            <DialogDescription>
              Strictly 1 agent per LGA and 1 agent per Ward. PVC/VIN and Bank Account Number must be unique.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateAgent} className="space-y-5 mt-2">
            {/* Assignment Section */}
            <div className="bg-gray-50 p-4 rounded-xl space-y-3 border border-border">
              <p className="text-xs font-bold text-[#01381d] uppercase tracking-wider">
                1. Election Assignment
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                          {lga} {lgaTaken ? '(Assigned)' : ''}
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
              </div>
            </div>

            {/* Personal Details Section */}
            <div className="space-y-3">
              <p className="text-xs font-bold text-[#01381d] uppercase tracking-wider">
                2. Agent Personal Details
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                  className="block w-full text-xs text-gray-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-full file:border-0 file:text-xs file:font-semibold file:bg-[#015b2d] file:text-white hover:file:bg-[#01381d]"
                />
                {uploadingPhoto && (
                  <p className="text-xs text-ink-muted mt-1">Uploading photo...</p>
                )}
                {form.photo_url && (
                  <img
                    src={form.photo_url}
                    alt="Agent preview"
                    className="mt-2 h-16 w-16 rounded-lg object-cover border border-border"
                  />
                )}
              </div>
            </div>

            {/* PVC Verification Section */}
            <div className="bg-orange-50/50 p-4 rounded-xl space-y-3 border border-orange-200/70">
              <p className="text-xs font-bold text-[#01381d] uppercase tracking-wider">
                3. PVC Verification (Must be Unique)
              </p>
              <div>
                <label className={labelClass}>PVC / Voter Identification Number (VIN) *</label>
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
                  className="block w-full text-xs text-gray-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-full file:border-0 file:text-xs file:font-semibold file:bg-[#f97316] file:text-white hover:file:bg-[#01381d]"
                />
                {uploadingPvc && (
                  <p className="text-xs text-ink-muted mt-1">Uploading PVC image...</p>
                )}
                {form.pvc_image_url && (
                  <img
                    src={form.pvc_image_url}
                    alt="PVC preview"
                    className="mt-2 max-h-28 rounded-lg object-cover border border-border"
                  />
                )}
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-gray-700 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={form.markVerified}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, markVerified: e.target.checked }))
                  }
                  className="rounded border-gray-300"
                />
                Mark PVC as Verified immediately (physical PVC inspected)
              </label>
            </div>

            {/* Bank / Payment Details Section */}
            <div className="bg-green-50/50 p-4 rounded-xl space-y-3 border border-green-200/70">
              <p className="text-xs font-bold text-[#01381d] uppercase tracking-wider">
                4. Payment / Bank Details (Account Number Must be Unique)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
            </div>

            {/* Notes */}
            <div>
              <label className={labelClass}>Verification Notes (Optional)</label>
              <textarea
                rows={2}
                value={form.notes}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, notes: e.target.value }))
                }
                placeholder="Any notes about this agent or PVC verification..."
                className="w-full px-3 py-2 rounded-lg border border-border text-sm"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 bg-gray-100 text-gray-700 text-xs font-bold rounded-xl hover:bg-gray-200 transition-colors uppercase tracking-wider"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || uploadingPhoto || uploadingPvc}
                className="px-5 py-2 bg-[#f97316] text-white text-xs font-bold rounded-xl hover:bg-[#01381d] transition-colors uppercase tracking-wider disabled:opacity-60"
              >
                {submitting ? 'Saving...' : 'Register Agent'}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
