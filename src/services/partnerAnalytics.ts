export type PartnerMetric='views'|'clicks'|'leads';
export type PartnerMetricDay={day:string;views:number;clicks:number;leads:number};
export function partnerPeriod(series:readonly PartnerMetricDay[],days:7|30){
 const rows=series.slice(-days),totals=rows.reduce((a,r)=>({views:a.views+r.views,clicks:a.clicks+r.clicks,leads:a.leads+r.leads}),{views:0,clicks:0,leads:0});
 return {rows,totals,ctr:totals.views?Math.round(totals.clicks/totals.views*10000)/100:null,conversion:totals.views?Math.round(totals.leads/totals.views*10000)/100:null};
}
export function partnerChart(rows:readonly PartnerMetricDay[],metric:PartnerMetric){
 const max=Math.max(1,...rows.map(r=>r[metric]));
 return {max,bars:rows.map(r=>({day:r.day,value:r[metric],ratio:r[metric]/max}))};
}
