import { BillsClient } from './BillsClient'

export const metadata = {
  title: 'Bills',
  description: 'Browse Washington state bills by biennium, committee, and governor stage.',
}

export default function BillsPage() {
  return <BillsClient />
}
