import type {PartnerPlacement} from '../../shared/partner-placements.js';
import { apiFetch } from './apiEndpoint';
import { auth } from './firebaseAuth';

export interface FeedPartner{
  id:string;isBusinessCampaign?:boolean;isFoundingPartner?:boolean;name:string;partnerLabel:string;offerTitle:string;description:string;promoCode:string;
  ctaLabel:string;ctaUrl:string;logoUrl:string;coverUrl:string;mediaUrl:string;
  mediaType:'none'|'image'|'video';startAt:string;endAt:string;priority:number;
  isAdvertising:boolean;advertiserName:string;advertiserInn:string;erid:string;ordName:string;
}

export async function loadFeedPartners(placement:PartnerPlacement='feed'):Promise<{visible:boolean;partners:FeedPartner[]}>{
  const token=await auth.currentUser?.getIdToken();
  if(!token)return {visible:false,partners:[]};
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),15000);
  try {
  const response=await apiFetch(placement==='feed'?'/api/partners':`/api/partners?placement=${placement}`,{signal:controller.signal,cache:'no-store',headers:{Authorization:`Bearer ${token}`}});
  if(!response.ok)return {visible:false,partners:[]};
  const data=await response.json().catch(()=>({}));
  return {visible:data.visible===true,partners:Array.isArray(data.partners)?data.partners:[]};
  } finally {clearTimeout(timer);}
}
