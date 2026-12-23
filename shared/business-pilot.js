// Fixed Moscow cut-off, inclusive 1 January–30 March 2027 for all approved businesses.
export const BUSINESS_FREE_FROM='2027-01-01T00:00:00+03:00';
export const BUSINESS_FREE_UNTIL='2027-03-31T00:00:00+03:00';
export const businessPilotActive=at=>Number(at)>=Date.parse(BUSINESS_FREE_FROM)&&Number(at)<Date.parse(BUSINESS_FREE_UNTIL);
