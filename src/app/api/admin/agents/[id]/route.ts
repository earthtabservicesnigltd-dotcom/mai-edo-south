import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import {
  isValidAccountNumber,
  isValidEdoSouthLga,
  isValidWardForLga,
  normalizeAccountNumber,
  normalizePvcVin,
} from '@/lib/edo-south'

function isAuthorizedAdmin(req: NextRequest): boolean {
  return req.cookies.get('admin_session')?.value === 'authenticated'
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!isAuthorizedAdmin(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const { id } = await params
    const supabase = supabaseAdmin()

    const { data: agent, error } = await supabase
      .from('election_agents')
      .select('*')
      .eq('id', id)
      .single()

    if (error || !agent) {
      return NextResponse.json({ error: 'Agent not found' }, { status: 404 })
    }

    return NextResponse.json({ agent })
  } catch {
    return NextResponse.json({ error: 'Something went wrong' }, { status: 500 })
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!isAuthorizedAdmin(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const { id } = await params
    const body = await req.json()
    const supabase = supabaseAdmin()

    const { data: existing, error: fetchError } = await supabase
      .from('election_agents')
      .select('*')
      .eq('id', id)
      .single()

    if (fetchError || !existing) {
      return NextResponse.json({ error: 'Agent not found' }, { status: 404 })
    }

    const full_name = String(body.full_name ?? existing.full_name).trim()
    const phone = String(body.phone ?? existing.phone).trim()
    const email = body.email !== undefined ? (body.email ? String(body.email).trim() : null) : existing.email
    const gender = body.gender !== undefined ? (body.gender ? String(body.gender).trim() : null) : existing.gender
    const agent_level =
      body.agent_level === 'lga' || body.agent_level === 'ward'
        ? body.agent_level
        : existing.agent_level
    const lga = String(body.lga ?? existing.lga).trim()
    const ward =
      agent_level === 'ward'
        ? String(body.ward ?? existing.ward ?? '').trim()
        : null
    const polling_unit =
      body.polling_unit !== undefined
        ? body.polling_unit
          ? String(body.polling_unit).trim()
          : null
        : existing.polling_unit
    const pvc_vin = normalizePvcVin(String(body.pvc_vin ?? existing.pvc_vin))
    const pvc_image_url =
      body.pvc_image_url !== undefined
        ? body.pvc_image_url
          ? String(body.pvc_image_url).trim()
          : null
        : existing.pvc_image_url
    const photo_url =
      body.photo_url !== undefined
        ? body.photo_url
          ? String(body.photo_url).trim()
          : null
        : existing.photo_url
    const bank_name = String(body.bank_name ?? existing.bank_name).trim()
    const account_number = normalizeAccountNumber(
      String(body.account_number ?? existing.account_number)
    )
    const account_name = String(body.account_name ?? existing.account_name).trim()
    const notes =
      body.notes !== undefined
        ? body.notes
          ? String(body.notes).trim()
          : null
        : existing.notes

    if (!full_name || !phone || !lga || !pvc_vin || !bank_name || !account_number || !account_name) {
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

    if (agent_level === 'ward' && (!ward || !isValidWardForLga(lga, ward))) {
      return NextResponse.json(
        { error: `Please select a valid ward for ${lga}.` },
        { status: 400 }
      )
    }

    if (!isValidAccountNumber(account_number)) {
      return NextResponse.json(
        { error: 'Account number must be a valid 10-digit NUBAN number.' },
        { status: 400 }
      )
    }

    // PVC uniqueness check (excluding self)
    const { data: pvcConflict } = await supabase
      .from('election_agents')
      .select('id, full_name')
      .eq('pvc_vin', pvc_vin)
      .neq('id', id)
      .maybeSingle()

    if (pvcConflict) {
      return NextResponse.json(
        { error: `PVC / VIN "${pvc_vin}" is already registered to ${pvcConflict.full_name}.` },
        { status: 409 }
      )
    }

    // Bank account uniqueness check (excluding self)
    const { data: acctConflict } = await supabase
      .from('election_agents')
      .select('id, full_name')
      .eq('account_number', account_number)
      .neq('id', id)
      .maybeSingle()

    if (acctConflict) {
      return NextResponse.json(
        { error: `Account number "${account_number}" is already registered to ${acctConflict.full_name}.` },
        { status: 409 }
      )
    }

    // Active slot uniqueness check (excluding self, when not rejected)
    if (existing.verification_status !== 'rejected') {
      const slotQuery = supabase
        .from('election_agents')
        .select('id, full_name')
        .eq('agent_level', agent_level)
        .eq('lga', lga)
        .neq('verification_status', 'rejected')
        .neq('id', id)

      if (agent_level === 'ward' && ward) {
        slotQuery.eq('ward', ward)
      }

      const { data: slotConflict } = await slotQuery.maybeSingle()
      if (slotConflict) {
        const location = agent_level === 'ward' ? `${lga} — ${ward}` : lga
        return NextResponse.json(
          { error: `${slotConflict.full_name} is already assigned to ${location}.` },
          { status: 409 }
        )
      }
    }

    const { data: agent, error } = await supabase
      .from('election_agents')
      .update({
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
        notes,
      })
      .eq('id', id)
      .select()
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ agent })
  } catch {
    return NextResponse.json({ error: 'Something went wrong' }, { status: 500 })
  }
}
