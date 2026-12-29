import { go } from '../../../kit/router.ts';
import type { Imported, Photo } from './document.ts';
import type { AdRatio } from './fuobe/layout.ts';

// Only the next editor in this tab receives the selection. Photos, page URLs
// and campaign copy stay out of navigation history.
export type Selection =
  | { section:'link'; item:Imported; photo?:Photo }
  | { section:'variants'; product:string; message:string; ratios:AdRatio[]; photo?:Photo; savedLink?:string };
let pending:Selection|undefined;

export function openProductAd(item:Imported, photo?:Photo) {
  pending = {section:'link',item,photo};
  go('studios/marketing/link');
}

export function openCampaignAd(product:string,message:string,ratios:AdRatio[],photo?:Photo,savedLink?:string) {
  pending = {section:'variants',product,message,ratios,photo,savedLink};
  go('studios/marketing/variants');
}

export function takeSelection(section:string) {
  const next = pending;
  pending = undefined;
  return next?.section===section ? next : undefined;
}
