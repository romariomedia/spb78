import type {PartnerPlacement} from '../../shared/partner-placements.js';
import type {PartnerCommercialSettings} from '../../shared/partner-commercial.js';
import {apiFetch} from './apiEndpoint';
import {auth} from './firebaseAuth';
import {adminPost} from './adminRequest';
import type {AdminPartner} from './adminPartners';
export type CampaignStatus='draft'|'pending'|'approved'|'rejected'|'paused';
export interface Campaign extends AdminPartner {reviewStatus:CampaignStatus;reviewNote:string;revision:number;metrics?:{views:number;clicks:number}}
export interface PartnerAccount {uid:string;name:string;email:string;enabled:boolean;campaignCount:number;foundingPartnerSince?:string}
export interface BusinessState {enabled:boolean;name?:string;foundingPartnerSince?:string;campaigns:Campaign[];feedVisible?:boolean;commercial?:PartnerCommercialSettings}
export const campaignStatusLabel:Record<CampaignStatus,string>={draft:'Черновик',pending:'На модерации',approved:'Одобрено',rejected:'На доработку',paused:'Приостановлено'};
export async function partnerBusiness<T>(body:Record<string,unknown>):Promise<T>{
 const token=await auth.currentUser?.getIdToken();if(!token)throw Error('Требуется повторный вход.');
 const response=await apiFetch('/api/partner-business',{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify(body)});
 const data=await response.json();if(!response.ok)throw Error(data.error||'Не удалось выполнить операцию.');return data as T;
}
export const loadPartnerBusiness=()=>partnerBusiness<BusinessState>({operation:'list'});
export const adminPartnerBusiness=<T,>(body:Record<string,unknown>)=>adminPost<T>('/api/admin-partner-business',body);
export function reportCampaignMetric(id:string,event:'view'|'click',placement:PartnerPlacement='feed'){void partnerBusiness({operation:'metric',id,event,placement}).catch(()=>{});}
