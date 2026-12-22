const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
/** Ordinary posting access, NOT identity or sports-achievement verification.
 * Never writes is_verified, awards a badge, or analyzes biometric data.
 * Re-evaluate current profile and owned, normalized uploads on each write. */
export async function publicationProfileEligible(db,user,lock=false){
 if(user?.status!=='active'||user.raw_profile?.isSuspended===true)return false;
 // Preserve access for accounts already manually verified. Premium remains
 // a separate condition, enforced by the publication service.
 if(user.is_verified===true)return true;
 const p=user.raw_profile;
 if(!user.email_normalized||typeof user.display_name!=='string'||user.display_name.trim().length<2||p?.adultConfirmed!==true||p.genderSet!==true||!['spb','khb'].includes(p.cityId)||!Array.isArray(p.sports)||!p.sports.some(x=>typeof x==='string'&&x.trim().length>0)||typeof user.bio!=='string'||user.bio.trim().length<10)return false;
 const avatar=p.avatarAssetId,portfolio=p.portfolioAssetIds;
 if(!uuid(avatar)||!Array.isArray(portfolio)||portfolio.length<1||portfolio.length>5||!portfolio.every(uuid)||new Set(portfolio).size!==portfolio.length||portfolio.includes(avatar))return false;
 // A Supabase identity is established only after Auth confirms email. Match
 // the current linked email, not user-editable profile fields.
 const linked=await db.query("SELECT 1 FROM sb78.user_identities WHERE user_id=$1 AND provider='supabase' AND email_normalized=$2 LIMIT 1",[user.id,user.email_normalized]);
 if(!linked.rowCount)return false;
 const {rows}=await db.query("SELECT id,metadata->>'purpose' AS purpose FROM sb78.media_assets WHERE owner_user_id=$1 AND id=ANY($2::uuid[]) AND provider='supabase_storage' AND cleanup_state='live' AND public_url='' AND media_type='image' AND mime_type='image/jpeg' AND metadata->>'visibility'='private'"+(lock?' FOR SHARE':''),[user.id,[avatar,...portfolio]]);
 return rows.some(r=>r.id===avatar&&r.purpose==='avatar')&&portfolio.some(id=>rows.some(r=>r.id===id&&r.purpose==='portfolio'));
}
