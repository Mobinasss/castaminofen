import type { Metadata } from 'next';
import { GroupDetail } from '@/components/group-detail';
export const metadata: Metadata = { title: 'Group | Castaminofen' };
export default async function GroupPage({params}:{params:Promise<{locale:string;groupId:string}>}) { const {locale,groupId}=await params; return <GroupDetail locale={locale==='fa'?'fa':'en'} groupId={groupId} />; }
