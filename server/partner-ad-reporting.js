import {campaignId,fail} from './partner-business.js';
import {pilotDay} from '../shared/partner-commercial.js';
export function publicationSnapshot(item,now=new Date().toISOString()){
 return {id:item.publicationId,campaignId:item.id,campaignRevision:item.revision,businessOwnerId:item.businessOwnerId,organizationName:item.name,advertiserName:item.advertiserName,advertiserInn:item.advertiserInn,offerTitle:item.offerTitle,description:item.description,promoCode:item.promoCode,ctaUrl:item.ctaUrl,coverUrl:item.coverUrl,mediaUrl:item.mediaUrl,logoUrl:item.logoUrl,mediaType:item.mediaType,placements:item.placements,adContractNumber:item.adContractNumber,adContractDate:item.adContractDate,erid:item.erid,ordName:item.ordName,approvedAt:now,startAt:item.startAt||'',endAt:item.endAt,rulesVersion:item.rulesVersion,stoppedAt:''};
}
export function validateReportMonth(publication,month,now=Date.now()){
 if(typeof month!=='string'||!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(month)||month>pilotDay(now).slice(0,7))throw fail('Укажите уже начавшийся отчётный месяц.');
 const [y,m]=month.split('-').map(Number);const start=Date.parse(month+'-01T00:00:00+03:00'),next=Date.UTC(y,m,1)-3*3600000;
 const effectiveStart=Math.max(Date.parse(publication.approvedAt),Date.parse(publication.startAt||publication.approvedAt));
 const effectiveEnd=Math.min(Date.parse(publication.endAt),publication.stoppedAt?Date.parse(publication.stoppedAt):Infinity);
 if(!Number.isFinite(effectiveStart)||!Number.isFinite(effectiveEnd)||effectiveEnd<=start||effectiveStart>=next||effectiveEnd<=effectiveStart)throw fail('Этот месяц не пересекается с периодом размещения.');
 return month;
}
export function normalizeManualReport(publication,input,now=Date.now()){
 const month=validateReportMonth(publication,input.month,now);
 const status=input.status;if(!['pending','submitted','corrected'].includes(status))throw fail('Выберите статус отчётности.');
 const reference=typeof input.reference==='string'?input.reference.trim().slice(0,200):'';
 if(status!=='pending'&&reference.length<3)throw fail('Укажите номер/ссылку подтверждения передачи сведений в ОРД.');
 return {id:campaignId(publication.id)+'-'+month,publicationId:publication.id,campaignId:publication.campaignId,month,status,reference,note:typeof input.note==='string'?input.note.trim().slice(0,500):'',updatedAt:new Date(now).toISOString(),source:'manual'};
}
