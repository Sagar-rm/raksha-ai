import core, { t } from './languageHelper';
import english from '../locales/ui/en.json';

const files = import.meta.glob('../locales/ui/*.json', { import: 'default' });
const loaded = new Map([['en', english]]);
const pending = new Map();

export function getMessages(language) {
  return loaded.get(language) ?? english;
}

// Load the selected supplement once. The accepted core labels are always
// available, including while offline or during a language change.
export function loadMessages(language) {
  const load = files[`../locales/ui/${language}.json`];
  if (!load || loaded.has(language)) return Promise.resolve(getMessages(language));
  if (!pending.has(language)) {
    pending.set(language, load().then(messages => {
      loaded.set(language, messages);
      return messages;
    }).finally(() => pending.delete(language)));
  }
  return pending.get(language);
}

// Only use this vocabulary for application labels, enums and known API
// messages. User content, place names, AI replies and CAP text stay intact.
const vocabulary = new Map();
for (const [prefix, messages] of [['ui', english], ['core', core.en]]) {
  for (const [key, text] of Object.entries(messages)) {
    vocabulary.set(text.toLowerCase(), `${prefix}.${key}`);
  }
}

export function translateUI(value, language, messages = getMessages(language)) {
  if (value == null || typeof value === 'number') return value;
  if (typeof value !== 'string') {
    if (typeof value.message === 'string') return translateUI(value.message, language, messages);
    return messages.checkYourInputAndTryAgain;
  }
  const label = value.replaceAll('_', ' ').toLowerCase();
  const id = language === 'en' ? value : vocabulary.get(label) ?? value;
  if (id.startsWith('core.')) return t(id.slice(5), language);
  if (id.startsWith('ui.')) {
    const key = id.slice(3);
    if (Object.hasOwn(english, key)) return messages[key] || english[key];
  }
  if (language !== 'en') {
    const advisory = /^Active (\w+) (\w+) alert near (start|destination) \((.*)\)\. Treat the route as unverified and follow local authority guidance\.$/s.exec(value);
    if (advisory) {
      const [, level, hazard, point, location] = advisory;
      const near = point === 'start' ? messages.alertNearTheStart : messages.alertNearTheDestination;
      return `${near}: ${translateUI(hazard, language)} · ${translateUI(level, language)} (${location}). ${messages.treatTheRouteAsUnverifiedAndFollow}`;
    }
    if (/^Too many .*attempts\./i.test(value)) return messages.tooManyRequestsTryAgainLater;
  }
  return value;
}
