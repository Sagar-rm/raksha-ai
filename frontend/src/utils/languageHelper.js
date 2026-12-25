// Draft UI translations. See TRANSLATION_CHECKLIST.md for review status.
import { DEFAULT_LANGUAGE } from '../constants/languages.js';

import E from '../locales/en.json' with { type: 'json' };
import HI from '../locales/hi.json' with { type: 'json' };
import BN from '../locales/bn.json' with { type: 'json' };
import TE from '../locales/te.json' with { type: 'json' };
import TA from '../locales/ta.json' with { type: 'json' };
import MR from '../locales/mr.json' with { type: 'json' };
import GU from '../locales/gu.json' with { type: 'json' };
import KN from '../locales/kn.json' with { type: 'json' };
import ML from '../locales/ml.json' with { type: 'json' };
import PA from '../locales/pa.json' with { type: 'json' };
import OR from '../locales/or.json' with { type: 'json' };
import AS from '../locales/as.json' with { type: 'json' };
import UR from '../locales/ur.json' with { type: 'json' };
import BRX from '../locales/brx.json' with { type: 'json' };
import DOI from '../locales/doi.json' with { type: 'json' };
import KAS from '../locales/kas.json' with { type: 'json' };
import GOM from '../locales/gom.json' with { type: 'json' };
import MAI from '../locales/mai.json' with { type: 'json' };
import MNI from '../locales/mni.json' with { type: 'json' };
import NE from '../locales/ne.json' with { type: 'json' };
import SA from '../locales/sa.json' with { type: 'json' };
import SAT from '../locales/sat.json' with { type: 'json' };
import SD from '../locales/sd.json' with { type: 'json' };

const translations = {
  en: E, hi: HI, bn: BN, te: TE, ta: TA, mr: MR, gu: GU, kn: KN,
  ml: ML, pa: PA, or: OR, as: AS, ur: UR,
  brx: BRX, doi: DOI, kas: KAS, gom: GOM, mai: MAI,
  mni: MNI, ne: NE, sa: SA, sat: SAT, sd: SD,
};

// Keep fallback at lookup time so it cannot conceal gaps in a source catalog.
export const t = (key, lang = DEFAULT_LANGUAGE) => {
  const catalog = Object.hasOwn(translations, lang) ? translations[lang] : translations[DEFAULT_LANGUAGE];
  if (Object.hasOwn(catalog, key) && catalog[key]) return catalog[key];
  return Object.hasOwn(translations[DEFAULT_LANGUAGE], key) ? translations[DEFAULT_LANGUAGE][key] : key;
};

export default translations;
