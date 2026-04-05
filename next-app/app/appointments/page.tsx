import type { Metadata } from 'next'
import { getDataClient } from '@/lib/data-client'
import { AppointmentsClient } from './AppointmentsClient'

export const metadata: Metadata = {
  title: 'Gubernatorial Appointments',
  description: 'Senate confirmation votes on Washington state gubernatorial appointments.',
}

export const revalidate = 300

type Props = { searchParams?: Promise<{ biennium?: string }> }

export default async function AppointmentsPage({ searchParams }: Props) {
  const client = getDataClient()
  const biennia = client.listBiennia()
  const sp = searchParams ? await searchParams : {}
  const biennium = sp.biennium && biennia.includes(sp.biennium) ? sp.biennium : (biennia[0] ?? '2025-26')

  const appointments = client.listAppointments({ biennium })

  // Derive unique committees for the filter dropdown
  const committees = Array.from(
    new Set(appointments.map((a) => a.committee).filter(Boolean))
  ).sort() as string[]

  return <AppointmentsClient biennia={biennia} initialBiennium={biennium} appointments={appointments} committees={committees} />
}
