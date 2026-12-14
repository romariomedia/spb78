export const FEED_RETENTION_DAYS=30;
export const FEED_RETENTION_MS=FEED_RETENTION_DAYS*86400000;
export const FEED_RETENTION_NOTICE='Публикации, фотографии, видео, лайки и комментарии в ленте хранятся 30 дней с момента публикации, затем удаляются. Сохраняется только агрегированная статистика.';
export function feedCutoff(at=Date.now()){if(!Number.isFinite(at))throw Error('INVALID_FEED_CLOCK');return new Date(at-FEED_RETENTION_MS);}
