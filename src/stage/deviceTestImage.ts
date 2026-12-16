import {devicePublicImage} from '../../shared/russian-device-test.js';
export const stageImage=(path:string):string=>devicePublicImage(path,import.meta.env?.MODE==='migration-android-test'&&import.meta.env.VITE_SB78_MIGRATION_NETWORK==='vpn');
