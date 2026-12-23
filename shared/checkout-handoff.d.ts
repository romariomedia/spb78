export type CheckoutPlan='monthly'|'yearly'|'promotion';
export type CheckoutSubject='trainer'|'venue'|'massage';
type Quote={pricingRevision:number;amountRub:number;requestId:string};
export type CheckoutRequest=Quote&({product:'premium';plan:'monthly'|'yearly'}|{product:'business';plan:CheckoutPlan;subjectType:CheckoutSubject;subjectId:string});
export type CheckoutHandoff={requestId:string;currency:'RUB';amountRub:number;url:string;expiresAt:string};
export function allowedCheckoutUrl(v:unknown):v is string;
export function checkoutRequest(v:unknown):CheckoutRequest;
export function checkoutHandoff(v:unknown,expected:CheckoutRequest,now?:number):CheckoutHandoff;
