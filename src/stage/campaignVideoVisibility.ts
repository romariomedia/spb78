export type VisibleCampaignVideo={id:string;ratio:number;endsAt:number};
export function chooseVisibleCampaignVideo(items:VisibleCampaignVideo[],current:string|null,at:number,enabled=true){
 if(!enabled)return null;
 const eligible=items.filter(x=>Number.isFinite(x.ratio)&&x.ratio>=0.6&&x.endsAt>at);
 if(eligible.some(x=>x.id===current))return current;
 return eligible.sort((a,b)=>b.ratio-a.ratio||a.id.localeCompare(b.id))[0]?.id??null;
}
