// Entry: send people to the right place for their state.
import { Redirect, type Href } from 'expo-router';
import { useAuth } from '@/lib/auth';

export default function Index() {
  const { session, profile } = useAuth();
  if (!session) return <Redirect href="/welcome" />;
  if (!profile) return <Redirect href="/register" />;
  return <Redirect href={(profile.role === 'owner' ? '/today' : profile.role === 'chef' ? '/kitchen' : '/home') as Href} />;
}
