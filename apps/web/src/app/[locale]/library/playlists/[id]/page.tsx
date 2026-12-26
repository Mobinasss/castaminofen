import {PlaylistManager} from '@/components/playlist-manager';
export default async function PlaylistManagerPage({params}:{params:Promise<{locale:string;id:string}>}){const {locale,id}=await params;return <PlaylistManager locale={locale as 'en'|'fa'} id={id}/>;}
