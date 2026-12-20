import {useMemo} from 'react';
import {referralQrMatrix} from '../../shared/referral-qr.js';
/** QR has its own white quiet zone; nothing is fetched or uploaded. */
export function ReferralQr({value,label='QR-код приглашения'}:{value:string;label?:string}){
 const path=useMemo(()=>referralQrMatrix(value).flatMap((row,y)=>row.map((dark,x)=>dark?'M'+(x+4)+' '+(y+4)+'h1v1h-1z':'')).filter(Boolean).join(''),[value]);
 return <svg role="img" aria-label={label} viewBox="0 0 41 41" width={205} height={205} className="max-w-full h-auto rounded-xl" shapeRendering="crispEdges"><rect width="41" height="41" fill="#fff"/><path d={path} fill="#000"/></svg>;
}
