import type { Metadata } from 'next';
import { ListenerLibrary } from '@/components/listener-library';
export const metadata:Metadata={title:'Your library | Castaminofen',description:'Your subscriptions, saved episodes, listening history, and playlists.'};
export default async function LibraryPage({params}:{params:Promise<{locale:string}>}){const {locale}=await params;return <ListenerLibrary locale={locale as 'en'|'fa'}/>;}
