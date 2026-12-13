import test from 'node:test';
import assert from 'node:assert/strict';
import {PARTNER_PLACEMENT_LIMITS,normalizePartnerPlacements,placementsForCampaign,appearsInPlacement} from '../shared/partner-placements.js';
test('new positions are opt-in; legacy and manual partner cards stay in feed',()=>{
 assert.deepEqual(PARTNER_PLACEMENT_LIMITS,{feed:20,home:1,city:3});
 assert.deepEqual(placementsForCampaign({}),['feed']);
 assert.deepEqual(placementsForCampaign({placements:['home']}),['feed']);
 assert.deepEqual(placementsForCampaign({businessOwnerId:'a'}),['feed']);
 assert.equal(appearsInPlacement({businessOwnerId:'a',placements:['city']},'city'),true);
 assert.equal(appearsInPlacement({businessOwnerId:'a',placements:['city']},'home'),false);
 assert.deepEqual(normalizePartnerPlacements(['city','home','city']),['home','city']);
 for(const input of [[],['bad'],'feed'])assert.throws(()=>normalizePartnerPlacements(input),{status:400});
});
