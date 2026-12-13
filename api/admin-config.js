import {DEFAULT_PREMIUM_PRICES,premiumPriceFields,premiumPricesFromProduct,validPremiumPrices} from '../shared/premium-pricing.js';
import {androidUpdatePolicy} from '../shared/android-update.js';
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import {effectiveOperations} from '../shared/operational-policy.js';
import {invalidateOperationalConfig} from '../server/operational-config.js';
import { requireAdminSession, writeAdminAudit } from '../server/admin-control.js';

if (!getApps().length) {
  initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY || '{}')) });
}

export const DEFAULT_APP_CONFIG = {
  featureFlags: {
    assistantEnabled: true,
    activeLeisureEnabled: true,
    datingEnabled: true,
    pushEnabled: true,
    storiesEnabled: true,
    sportPassportEnabled: true,
    boxEnabled: true
  },
  product: {
    freeMatches: 5,
    matchWindowDays: 7,
    ...premiumPriceFields(DEFAULT_PREMIUM_PRICES),
    premiumFreeUntil: '2026-12-31',
    boxLaunchAt: '2027-01-01',
    minimumAndroidVersion: '',
    ruStoreUrl: '',
    maintenanceMode: false,
    maintenanceMessage: 'SportBuddy78 временно на техническом обслуживании.'
  }
};

const bool = value => value === true;
const text = (value, max = 500) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const integer = (value, min, max, fallback) => {
  const n = Number(value);
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
};
function sanitizeFeatureFlags(value = {}, previous = {}) {
  return {
    assistantEnabled:typeof value.assistantEnabled === 'boolean' ? value.assistantEnabled : previous.assistantEnabled !== false,
    activeLeisureEnabled:bool(value.activeLeisureEnabled),
    datingEnabled:bool(value.datingEnabled),
    pushEnabled:bool(value.pushEnabled),
    storiesEnabled:bool(value.storiesEnabled),
    sportPassportEnabled:bool(value.sportPassportEnabled),
    boxEnabled:bool(value.boxEnabled)
  };
}
function sanitizeProduct(value = {}, previous = DEFAULT_APP_CONFIG.product) {
  const update = androidUpdatePolicy(value);
  if (String(value.minimumAndroidVersion || '').trim() && !update.minimumAndroidVersion)
    throw Object.assign(new Error('Укажите целый положительный version_code сборки Android.'), {status:400});
  if (String(value.ruStoreUrl || '').trim() && !update.ruStoreUrl)
    throw Object.assign(new Error('Нужна HTTPS-ссылка RuStore на ru.sportbuddy.mobile.'), {status:400});
  if (update.minimumAndroidVersion && !update.ruStoreUrl)
    throw Object.assign(new Error('Сначала укажите ссылку опубликованного приложения в RuStore.'), {status:400});
  return {
    freeMatches:integer(value.freeMatches, 0, 100, DEFAULT_APP_CONFIG.product.freeMatches),
    matchWindowDays:integer(value.matchWindowDays, 1, 365, DEFAULT_APP_CONFIG.product.matchWindowDays),
    premiumMonthlyRub:previous.premiumMonthlyRub,
    premiumYearlyRub:previous.premiumYearlyRub,
    premiumFreeUntil:DEFAULT_APP_CONFIG.product.premiumFreeUntil,
    boxLaunchAt:DEFAULT_APP_CONFIG.product.boxLaunchAt,
    ...update,
    maintenanceMode:bool(value.maintenanceMode),
    maintenanceMessage:text(value.maintenanceMessage, 300) || DEFAULT_APP_CONFIG.product.maintenanceMessage
  };
}
function mergeConfig(data = {}) {
  return {
    featureFlags:effectiveOperations(data).featureFlags,
    product:{...DEFAULT_APP_CONFIG.product, ...(data.product || {}), premiumFreeUntil:'2026-12-31',boxLaunchAt:'2027-01-01',...androidUpdatePolicy(data.product),maintenanceMode:effectiveOperations(data).maintenanceMode}
  };
}

export default async function handler(req,res) {
  if (req.method !== 'POST') return res.status(405).json({error:'Method not allowed'});
  const db = getFirestore();
  const body = req.body || {};
  try {
    const session = await requireAdminSession(db, body.sessionId);
    const ref = db.collection('appConfig').doc('main');
    const snap = await ref.get();
    const current = mergeConfig(snap.exists ? snap.data() : {});
    const operation = String(body.operation || 'get');
    if (operation === 'get') return res.json({ config:current });

    if(!['saveFeatureFlags','saveProductSettings','savePremiumPricing'].includes(operation))return res.status(400).json({error:'Unknown operation.'});
    const next=await db.runTransaction(async batch=>{
    const fresh=await batch.get(ref);
    const current=mergeConfig(fresh.exists?fresh.data():{});
    let next;
    if (operation === 'saveFeatureFlags') {
      next = { ...current, featureFlags:sanitizeFeatureFlags(body.featureFlags || {}, current.featureFlags) };
    } else if (operation === 'saveProductSettings') {
      next = { ...current, product:sanitizeProduct(body.product || {}, current.product) };
    } else if (operation === 'savePremiumPricing') {
      const fields=premiumPriceFields(body.prices);
      const previous=premiumPricesFromProduct(current.product);
      const expected=body.expectedPrices;
      if((previous&&(!validPremiumPrices(expected)||expected.monthlyRub!==previous.monthlyRub||expected.yearlyRub!==previous.yearlyRub))||
         (!previous&&expected!==null))
        throw Object.assign(new Error('Тарифы изменились. Обновите настройки и повторите.'),{status:409});
      next={...current,product:{...current.product,...fields}};
    } else {
      return res.status(400).json({error:'Unknown operation.'});
    }

    const after = { ...(fresh.exists?fresh.data():{}), ...next, operationsVersion:1, updatedAt:new Date().toISOString(), updatedBy:String(session.email || 'admin') };
    batch.set(ref,after,{merge:false});
    await writeAdminAudit(db, session, {
      action:operation === 'saveFeatureFlags' ? 'config.flags.update' : operation==='savePremiumPricing'?'config.pricing.update':'config.product.update',
      entityType:'appConfig',
      entityId:'main',
      before:current,
      after:next,
      requestId:String(body.requestId || '')
    },batch);
    return next;
    });
    invalidateOperationalConfig();
    return res.json({ ok:true, config:next });
  } catch (error) {
    const status = Number(error?.status || 500);
    if (status === 500) console.error('[admin-config]', error);
    return res.status(status).json({error:status === 500 ? 'Configuration update failed.' : error.message});
  }
}
