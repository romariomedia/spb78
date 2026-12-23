import prices from './venuePrices.json';
import { SPB_VENUES, type SportVenue } from './venues';

export interface VenuePrice {
  text: string;
  condition: string;
  note?: string;
  sourceUrl?: string;
  checkedAt?: string;
}

/** Render-time enrichment also works for previously seeded Firestore and cached cards.
 * A distinct administrator price always wins; never attribute it to our research. */
export function venuePrice(venue: SportVenue): VenuePrice {
  if(venue.priceManagedByPartner)return {text:venue.priceText||'Цена по запросу',condition:'Стоимость указана владельцем площадки. Уточняйте условия напрямую.'};
  if(venue.priceValidThrough&&new Date().toISOString().slice(0,10)>venue.priceValidThrough)return {text:'Цена по запросу',condition:'Предыдущий тариф закончился. Проверьте стоимость у площадки.',sourceUrl:venue.priceSource,checkedAt:venue.checkedAt};
  if(venue.priceText&&venue.priceSource)return {text:venue.priceText,condition:venue.priceNote||'Тариф зависит от времени и выбранной услуги',sourceUrl:venue.priceSource,checkedAt:venue.checkedAt};
  const seed = SPB_VENUES.find(item => item.id === venue.id);
  if (venue.priceText && (!seed || venue.priceText !== seed.priceText)) {
    return { text: venue.priceText, condition: 'Условия уточняйте у площадки' };
  }
  const price = !venue.catalogAuthoritative || seed?.address === venue.address ? prices[venue.id as keyof typeof prices] : undefined;
  if (price) {
    return {
      text: `от ${price.amount.toLocaleString('ru-RU')} ₽ / ${price.unit}`,
      condition: price.condition,
      note: price.note,
      sourceUrl: price.sourceUrl,
      checkedAt: price.checkedAt
    };
  }
  // Old seed prices had no tariff evidence. Do not present them as current prices.
  return { text: 'Цена по запросу', condition: venue.sports?.includes('Фитнес-зал') ? 'Уточните стоимость абонемента или гостевого визита в клубе' : 'Уточните стоимость выбранного времени' };
}
