import { NotificationsClient } from './NotificationsClient'

export const metadata = {
  title: 'Notifications',
  description: 'Activity on the bills you follow.',
}

export default function NotificationsPage() {
  return (
    <>
      <h1>Notifications</h1>
      <NotificationsClient />
    </>
  )
}
