import type {Metadata} from 'next';import {ListenerDashboard} from '@/components/listener-dashboard';
export const metadata:Metadata={title:'Listener dashboard | Castaminofen'};
export default async function DashboardPage({params}:{params:Promise<{locale:string}>}){const {locale}=await params;return <ListenerDashboard locale={locale as 'en'|'fa'}/>;}
