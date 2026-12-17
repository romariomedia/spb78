import {RussianClientError} from '../services/russianSessionTransport';
/** Only release the idempotency key for explicit, definitive application rejections.
 * Network failures, timeouts, 5xx and unknown errors can mean a committed send. */
const definitive=new Set(['SOCIAL_INVALID_INPUT','SOCIAL_ACCESS_DENIED','SOCIAL_REQUEST_CONFLICT','SOCIAL_CHAT_RATE_LIMIT','SOCIAL_INVITATION_REQUIRED','TRAINING_INVALID_REQUEST','TRAINING_ACCESS_DENIED','TRAINING_ACCOUNT_UNAVAILABLE','TRAINING_NOT_FOUND','TRAINING_CLOSED','TRAINING_REQUEST_CONFLICT','TRAINING_CHAT_RATE_LIMIT','CITY_MEETING_INVALID','CITY_MEETING_DENIED','CITY_MEETING_CLOSED','CITY_MEETING_CONFLICT','CITY_MEETING_MESSAGE_HIDDEN','CITY_MEETING_LIMIT','CITY_MEETING_NOT_FOUND']);
export function rejectedSend(e:unknown){return e instanceof RussianClientError&&[400,403,404,409,429].includes(e.status)&&definitive.has(e.code);}
export function deniedChat(e:unknown){return e instanceof RussianClientError&&([401,403,404].includes(e.status)||e.code==='SOCIAL_INVITATION_REQUIRED');}
