import { FollowingClient } from './FollowingClient'

export const metadata = {
  title: 'Following',
  description: 'Your followed bills, legislators, and committees.',
}

export default function FollowingPage() {
  return (
    <>
      <h1>Following</h1>
      <FollowingClient />
    </>
  )
}
