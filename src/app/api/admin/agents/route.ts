import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import {
  isValidAccountNumber,
  isValidEdoSouthLga,
  isValidWardForLga,
  normalizeAccountNumber,
  normalizePvcVin,
  TOTAL_EDO_SOUTH_LGAS,
  TOTAL_EDO_SOUTH_WARDS,
} from '@/lib/edo-south'

function isAuthorizedAdmin(req: NextRequest): boolean {
  return req.cookies.get('admin_session')?.value === 'authenticated'
}

function generateAgentCode(lga: string, level: 'lga' | 'ward'): string {
  const lgaPrefix = lga
    .replace(/[^A-Za-z]/g, '')
    .slice(0, 3)
    .toUpperCase()
  const levelTag = level === 'lga' ? 'L' : 'W'
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase()
  return `MAI-${lgaPrefix}-${levelTag}${suffix}`
}

function mapUniqueViolation(message: string): string {
  if (message.includes('pvc_vin')) {
    return 'This PVC / VIN is already registered to another agent.'
  }
  if (message.includes('account_number')) {
    return 'This bank account number is already registered to another agent.'
  }
  if (message.includes('idx_election_agents_unique_active_lga')) {
    return 'An active LGA Agent is already assigned to this LGA.'
  }
  if (message.includes('idx_election_agents_unique_active_ward')) {
    return 'An active Ward Agent is already assigned to this ward.'
  }
  return 'A duplicate record already exists.'
}

export async function GET(req: NextRequest) {
  if (!isAuthorizedAdmin(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const supabase = supabaseAdmin()
    const { data: agents, error } = await supabase
      .from('election_agents')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    const list = agents ?? []
    const activeAgents = list.filter((a) => a.verification_status !== 'rejected')
    const lgaCovered = new Set(
      activeAgents.filter((a) => a.agent_level === 'lga').map((a) => a.lga)
    ).size
    const wardCovered = new Set(
      activeAgents
        .filter((a) => a.agent_level === 'ward' && a.ward)
        .map((a) => `${a.lga}::${a.ward}`)
    ).size

    return NextResponse.json({
      agents: list,
      summary: {
        total: list.length,
        verified: list.filter((a) => a.verification_status === 'verified').length,
        pending: list.filter((a) => a.verification_status === 'pending').length,
        rejected: list.filter((a) => a.verification_status === 'rejected').length,
        paid: list.filter((a) => a.payment_status === 'paid').length,
        unpaid: list.filter((a) => a.payment_status === 'unpaid').length,
        lgaCovered,
        totalLgas: TOTAL_EDO_SOUTH_LGAS,
        wardCovered,
        totalWards: TOTAL_EDO_SOUTH_WARDS,
      },
    })
  } catch {
    return NextResponse.json({ error: 'Something went wrong' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  if (!isAuthorizedAdmin(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await req.json()
    const full_name = String(body.full_name ?? '').trim()
    const phone = String(body.phone ?? '').trim()
    const email = body.email ? String(body.email).trim() : null
    const gender = body.gender ? String(body.gender).trim() : null
    const agent_level = body.agent_level === 'lga' ? 'lga' : body.agent_level === 'ward' ? 'ward' : null
    const lga = String(body.lga ?? '').trim()
    const ward = agent_level === 'ward' ? String(body.ward ?? '').trim() : null
    const polling_unit = body.polling_unit ? String(body.polling_unit).trim() : null
    const pvc_vin = normalizePvcVin(String(body.pvc_vin ?? ''))
    const pvc_image_url = body.pvc_image_url ? String(body.pvc_image_url).trim() : null
    const photo_url = body.photo_url ? String(body.photo_url).trim() : null
    const bank_name = String(body.bank_name ?? '').trim()
    const account_number = normalizeAccountNumber(String(body.account_number ?? ''))
    const account_name = String(body.account_name ?? '').trim()
    const notes = body.notes ? String(body.notes).trim() : null
    const markVerified = Boolean(body.markVerified)

    if (!full_name || !phone || !agent_level || !lga || !pvc_vin || !bank_name || !account_number || !account_name) {
      return NextResponse.json(
        { error: 'Please fill in all required fields.' },
        { status: 400 }
      )
    }

    if (!isValidEdoSouthLga(lga)) {
      return NextResponse.json(
        { error: 'Please select one of the 7 Edo South LGAs.' },
        { status: 400 }
      )
    }

    if (agent_level === 'ward') {
      if (!ward || !isValidWardForLga(lga, ward)) {
        return NextResponse.json(
          { error: `Please select a valid ward for ${lga}.` },
          { status: 400 }
        )
      }
    }

    if (pvc_vin.length < 6) {
      return NextResponse.json(
        { error: 'Please enter a valid PVC / VIN number.' },
        { status: 400 }
      )
    }

    if (!isValidAccountNumber(account_number)) {
      return NextResponse.json(
        { error: 'Account number must be a valid 10-digit NUBAN number.' },
        { status: 400 }
      )
    }

    const supabase = supabaseAdmin()

    // Check PVC uniqueness
    const { data: existingPvc } = await supabase
      .from('election_agents')
      .select('id, full_name, agent_code')
      .eq('pvc_vin', pvc_vin)
      .maybeSingle()

    if (existingPvc) {
      return NextResponse.json(
        {
          error: `PVC / VIN "${pvc_vin}" is already registered to ${existingPvc.full_name} (${existingPvc.agent_code}).`,
        },
        { status: 409 }
      )
    }

    // Check bank account number uniqueness
    const { data: existingAcct } = await supabase
      .from('election_agents')
      .select('id, full_name, agent_code')
      .eq('account_number', account_number)
      .maybeSingle()

    if (existingAcct) {
      return NextResponse.json(
        {
          error: `Account number "${account_number}" is already registered to ${existingAcct.full_name} (${existingAcct.agent_code}).`,
        },
        { status: 409 }
      )
    }

    // Check strictly 1 active agent per LGA or per Ward
    if (agent_level === 'lga') {
      const { data: existingLgaAgent } = await supabase
        .from('election_agents')
        .select('id, full_name, agent_code')
        .eq('agent_level', 'lga')
        .eq('lga', lga)
        .neq('verification_status', 'rejected')
        .maybeSingle()

      if (existingLgaAgent) {
        return NextResponse.json(
          {
            error: `An LGA Agent (${existingLgaAgent.full_name}) is already assigned to ${lga}.`,
          },
          { status: 409 }
        )
      }
    } else if (ward) {
      const { data: existingWardAgent } = await supabase
        .from('election_agents')
        .select('id, full_name, agent_code')
        .eq('agent_level', 'ward')
        .eq('lga', lga)
        .eq('ward', ward)
        .neq('verification_status', 'rejected')
        .maybeSingle()

      if (existingWardAgent) {
        return NextResponse.json(
          {
            error: `A Ward Agent (${existingWardAgent.full_name}) is already assigned to ${lga} — ${ward}. Only one agent is allowed per ward.`,
          },
          { status: 409 }
        )
      }
    }

    const agent_code = generateAgentCode(lga, agent_level)
    const verification_status = markVerified ? 'verified' : 'pending'
    const verified_at = markVerified ? new Date().toISOString() : null

    const { data: agent, error } = await supabase
      .from('election_agents')
      .insert({
        agent_code,
        full_name,
        phone,
        email,
        gender,
        agent_level,
        lga,
        ward,
        polling_unit,
        pvc_vin,
        pvc_image_url,
        photo_url,
        bank_name,
        account_number,
        account_name,
        verification_status,
        verified_at,
        payment_status: 'unpaid',
        notes,
      })
      .select()
      .single()

    if (error) {
      if (error.code === '23505') {
        return NextResponse.json(
          { error: mapUniqueViolation(error.message) },
          { status: 409 }
        )
      }
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ agent }, { status: 201 })
  } catch {
    return NextResponse.json({ error: 'Something went wrong' }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest) {
  if (!isAuthorizedAdmin(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await req.json()
    const { id, verification_status, payment_status, notes } = body

    if (!id) {
      return NextResponse.json({ error: 'Agent ID is required' }, { status: 400 })
    }

    const supabase = supabaseAdmin()

    const { data: existing, error: fetchError } = await supabase
      .from('election_agents')
      .select('*')
      .eq('id', id)
      .single()

    if (fetchError || !existing) {
      return NextResponse.json({ error: 'Agent not found' }, { status: 404 })
    }

    const updates: Record<string, unknown> = {}

    if (verification_status !== undefined) {
      if (!['pending', 'verified', 'rejected'].includes(verification_status)) {
        return NextResponse.json({ error: 'Invalid verification status' }, { status: 400 })
      }

      // If reactivating a previously rejected agent, ensure the slot is still free
      if (existing.verification_status === 'rejected' && verification_status !== 'rejected') {
        const slotQuery = supabase
          .from('election_agents')
          .select('id, full_name')
          .eq('agent_level', existing.agent_level)
          .eq('lga', existing.lga)
          .neq('verification_status', 'rejected')
          .neq('id', id)

        if (existing.agent_level === 'ward' && existing.ward) {
          slotQuery.eq('ward', existing.ward)
        }

        const { data: conflict } = await slotQuery.maybeSingle()
        if (conflict) {
          const location =
            existing.agent_level === 'ward'
              ? `${existing.lga} — ${existing.ward}`
              : existing.lga
          return NextResponse.json(
            {
              error: `Cannot reactivate: ${conflict.full_name} is already assigned to ${location}.`,
            },
            { status: 409 }
          )
        }
      }

      updates.verification_status = verification_status
      updates.verified_at = verification_status === 'verified' ? new Date().toISOString() : null
    }

    if (payment_status !== undefined) {
      if (!['unpaid', 'paid'].includes(payment_status)) {
        return NextResponse.json({ error: 'Invalid payment status' }, { status: 400 })
      }
      updates.payment_status = payment_status
      updates.paid_at = payment_status === 'paid' ? new Date().toISOString() : null
    }

    if (notes !== undefined) {
      updates.notes = notes ? String(notes).trim() : null
    }

    const { data: agent, error } = await supabase
      .from('election_agents')
      .update(updates)
      .eq('id', id)
      .select()
      .single()

    if (error) {
      if (error.code === '23505') {
        return NextResponse.json(
          { error: mapUniqueViolation(error.message) },
          { status: 409 }
        )
      }
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ agent })
  } catch {
    return NextResponse.json({ error: 'Something went wrong' }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  if (!isAuthorizedAdmin(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const { id } = await req.json()
    if (!id) {
      return NextResponse.json({ error: 'Agent ID is required' }, { status: 400 })
    }

    const supabase = supabaseAdmin()
    const { error } = await supabase.from('election_agents').delete().eq('id', id)

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: 'Something went wrong' }, { status: 500 })
  }
}
