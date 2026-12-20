export const SIMULATION_HOLD_MS=30*86400000;
export const MAX_COMMISSION_GROSS=1000000000;
const int=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
/** Exact integer kopecks, rounded down, never float-ruble arithmetic. */
export function ambassadorCommission(grossKopecks,rateBps){
 if(!int(grossKopecks,0,MAX_COMMISSION_GROSS)||!int(rateBps,0,10000))throw Error('INVALID_COMMISSION');
 return Number(BigInt(grossKopecks)*BigInt(rateBps)/10000n);
}
/** Compute reversal from cumulative remaining principal, not each refund in isolation. */
export function ambassadorRefund(grossKopecks,totalRefunded,refundKopecks,rateBps){
 if(!int(grossKopecks,1,MAX_COMMISSION_GROSS)||!int(totalRefunded,0,grossKopecks)||!int(refundKopecks,1,grossKopecks-totalRefunded))throw Error('INVALID_COMMISSION_REFUND');
 return ambassadorCommission(grossKopecks-totalRefunded,rateBps)-ambassadorCommission(grossKopecks-totalRefunded-refundKopecks,rateBps);
}
// Moscow calendar-month end clamp, with fixed UTC+3; exclusive end.
export function ambassadorCommissionWindow(firstPaymentAt,months){
 if(!Number.isSafeInteger(firstPaymentAt)||!int(months,1,120))throw Error('INVALID_COMMISSION_WINDOW');
 const offset=3*3600000,d=new Date(firstPaymentAt+offset),day=d.getUTCDate();
 if(!Number.isFinite(d.getTime()))throw Error('INVALID_COMMISSION_WINDOW');
 d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+months);
 const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();
 d.setUTCDate(Math.min(day,last));return d.getTime()-offset;
}
/** Eligibility predicate for future verified server payment processing; test, refund,
 * promotion, pre-activation and non-direct/unqualified events fail closed. */
export function eligibleAmbassadorPayment(input){
 if(!input||input.verifiedProduction!==true||input.testMode!==false||input.direct!==true||input.qualified!==true||input.ambassadorActive!==true||!['premium','subscription'].includes(input.purpose)||!int(input.grossKopecks,1,MAX_COMMISSION_GROSS))return false;
 const {paidAt,activatedAt,firstPaymentAt,months}=input;
 if(![paidAt,activatedAt,firstPaymentAt].every(Number.isSafeInteger)||firstPaymentAt<activatedAt||paidAt<firstPaymentAt||!int(months,1,120))return false;
 return paidAt<ambassadorCommissionWindow(firstPaymentAt,months);
}
