/** One pricing contract shared by the admin form, public API and checkout. */
export const DEFAULT_PREMIUM_PRICES=Object.freeze({monthlyRub:790,yearlyRub:5900});
export const MAX_PREMIUM_PRICE_RUB=100000;
export const isPremiumPriceRub=value=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=1&&value<=MAX_PREMIUM_PRICE_RUB;
export const isPremiumPlan=value=>value==='monthly'||value==='yearly';
export function validPremiumPrices(value){
 return !!value&&isPremiumPriceRub(value.monthlyRub)&&isPremiumPriceRub(value.yearlyRub);
}
/** Missing fields in older installations use the owner's approved defaults.
 * Explicitly invalid values fail closed instead of silently charging a default.
 */
export function premiumPricesFromProduct(product){
 const prices={
  monthlyRub:product?.premiumMonthlyRub===undefined?DEFAULT_PREMIUM_PRICES.monthlyRub:product.premiumMonthlyRub,
  yearlyRub:product?.premiumYearlyRub===undefined?DEFAULT_PREMIUM_PRICES.yearlyRub:product.premiumYearlyRub
 };
 return validPremiumPrices(prices)?prices:null;
}
export function premiumPriceFields(prices){
 if(!validPremiumPrices(prices))throw Object.assign(new Error('Укажите обе цены целыми числами от 1 до 100 000 ₽.'),{status:400});
 return {premiumMonthlyRub:prices.monthlyRub,premiumYearlyRub:prices.yearlyRub};
}
export function quotePremiumPrice(prices,plan){
 if(!isPremiumPlan(plan)||!validPremiumPrices(prices))return null;
 return plan==='monthly'?prices.monthlyRub:prices.yearlyRub;
}
export function premiumAmountString(rubles){
 return isPremiumPriceRub(rubles)?rubles.toFixed(2):null;
}
