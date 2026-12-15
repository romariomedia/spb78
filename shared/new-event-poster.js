// New local artwork or reviewed catalogue upload; never the legacy poster library.
const local=/^\/catalog-photos\/events\/[a-z0-9][a-z0-9_-]*(?:\/[a-z0-9][a-z0-9_-]*)*\.(?:webp|jpg|png)$/;
const asset=/^\/catalog-photos\/asset-[a-f0-9]{64}\.webp$/;
export function newEventPoster(value){
 return typeof value==='string'&&(local.test(value)||asset.test(value))?value:'';
}
export function reviewedNewEvents(rows){
 if(!Array.isArray(rows)||rows.some(row=>!row||typeof row!=='object'||Array.isArray(row)||row.coverUrl&&!local.test(row.coverUrl)))throw Error('Use a newly reviewed event list and new local posters in /catalog-photos/events/');
 return rows;
}
