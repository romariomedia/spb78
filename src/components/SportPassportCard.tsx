import { districtLabel } from '../../shared/districts.js';
import { useEffect,useState } from 'react';
import type { UserProfile } from '../lib/types';
import { loadSportPassport, type SportPassportSnapshot } from '../services/sportPassport';
import { ElitePassportIdentity } from './EliteProfile';
interface Props {user:UserProfile;onOpen:()=>void}
const levelLabel=(value?:string)=>({beginner:'Начинающий',amateur:'Любитель',advanced:'Продвинутый',competitive:'Соревновательный',pro:'Профессионал'} as Record<string,string>)[value||'beginner']||'Начинающий';
export function SportPassportCard({user,onOpen}:Props){
 const [snapshot,setSnapshot]=useState<SportPassportSnapshot|null>(null);
 useEffect(()=>{let live=true;void loadSportPassport().then(snapshot=>{if(live&&snapshot.identity.id===user.id)setSnapshot(snapshot);}).catch(()=>undefined);return()=>{live=false;};},[user.id]);
 const data=snapshot?.identity.id===user.id?snapshot:null;
 const passport=user.sportPassport;
 return <ElitePassportIdentity name={user.name} avatar={user.avatar} location={districtLabel(user.districtId)||user.locationName} verified={user.isVerified}
   sport={data?.profile.mainSport||passport?.mainSport||user.sports?.[0]||''} rank={data?.profile.rankTitle||data?.profile.levelLabel||passport?.rankTitle?.trim()||levelLabel(passport?.level)} rankVerified={data?.profile.rankVerification==='verified'}
   workouts={user.totalWorkouts} wins={data?.stats.sportBuddyWins??null} rating={user.rating} publicEnabled={data?.public.enabled??passport?.publicEnabled} onOpen={onOpen}/>;
}
