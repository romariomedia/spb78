import {isPremiumPlan,premiumPricesFromProduct,quotePremiumPrice,premiumAmountString} from '../shared/premium-pricing.js';
const PLAN_DETAILS=Object.freeze({
 monthly:{days:30,label:'Premium на 1 месяц'},
 yearly:{days:365,label:'Premium на 1 год'}
});
export function getPlan(name,product){
 if(!isPremiumPlan(name))return null;
 const prices=premiumPricesFromProduct(product),rubles=quotePremiumPrice(prices,name),amount=premiumAmountString(rubles);
 if(!amount)throw Object.assign(new Error('Тарифы временно недоступны. Повторите позже.'),{status:503});
 return {...PLAN_DETAILS[name],amount,rubles};
}
export const validPaymentId = id => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id);
export function paymentMatches(remote, expected, paymentId) {
  return remote.id === paymentId && remote.status === 'succeeded' && remote.paid === true
    && (remote.test !== true || process.env.YOOKASSA_ALLOW_TEST_PAYMENTS === 'true')
    && remote.metadata?.userId === expected.userId && remote.metadata?.plan === expected.plan
    && remote.metadata?.product === 'sportbuddy78_premium'
    && String(remote.metadata?.days) === String(expected.days)
    && Number.isInteger(expected.days) && expected.days > 0
    && String(remote.amount?.value) === String(expected.amount)
    && remote.amount?.currency === 'RUB' && expected.currency === 'RUB';
}
