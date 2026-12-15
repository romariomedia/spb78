// The new infrastructure never falls back to the legacy poster library.
export function newEventPoster(value){
 return typeof value==='string'&&/^\/catalog-photos\/events\/[a-z0-9][a-z0-9_-]*(?:\/[a-z0-9][a-z0-9_-]*)*\.(?:webp|jpg|png)$/.test(value)?value:'';
}
export function reviewedNewEvents(rows){
 if(!Array.isArray(rows)||rows.some(row=>!row||typeof row!=='object'||Array.isArray(row)||row.coverUrl&&!newEventPoster(row.coverUrl)))throw Error('Use a newly reviewed event list and new local posters in /catalog-photos/events/');
 return rows;
}
