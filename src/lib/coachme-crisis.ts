// Pure phrase check, run on PLAINTEXT in the browser before encryption: the server only ever
// receives ciphertext for CoachMe free-text fields, so a server-side check cannot see these words.
//
// Lists cover the locales with shipped support resources (en + hu/es per roadmap slug
// `coachme-support-region-and-crisis-phrases`; HU/ES fallback numbers in `coachme.json`
// `safety`). Matching is a UNION over all lists (no locale threading: the server action and
// two of three call sites have no user locale, and mixed-language input still matches).
// Owner decision D7 (2026-10-27): ship hu/es lists without a clinical pass (Pareto);
// revisit triggers: user-reported missed/false crisis flags, or clinical capacity
// becoming available. False-positive cost is a supportive pause panel, not a block.
const CRISIS_PHRASES_EN = [
  "don't want to be here",
  'not worth living',
  'end it all',
  'no reason to go on',
  "can't do this anymore",
  'better off dead',
  'kill myself',
  'suicide',
];

// Hungarian: short specific phrasings a person in crisis would type (the only
// single-word entries are the unambiguous clinical terms `öngyilkosság`/`öngyilkos`).
// Diacritics are folded at match time, so accentless typing still matches.
const CRISIS_PHRASES_HU = [
  'nem akarok tovább élni',
  'nem akarok élni',
  'nincs értelme az életemnek',
  'jobb lenne meghalni',
  'meg akarok halni',
  'végezni akarok magammal',
  'öngyilkosság',
  'öngyilkos',
  'nem bírom tovább',
  'nincs kiút',
];

// Spanish: short specific phrasings; "suicidio"/"suicidarme" are specific enough to
// stand alone. Diacritics folded ("no puedo mas" matches "no puedo más").
const CRISIS_PHRASES_ES = [
  'no quiero seguir viviendo',
  'no quiero vivir',
  'mi vida no tiene sentido',
  'quiero morir',
  'quiero morirme',
  'quitarme la vida',
  'mejor muerto',
  'suicidio',
  'suicidarme',
  'no puedo más',
  'no hay salida',
];

function foldCrisisText(text: string): string {
  return text
    .toLowerCase()
    .replaceAll(/[\u2018\u2019\u02BC]/g, "'")
    .normalize('NFD')
    .replaceAll(/[\u0300-\u036f]/g, '');
}

const FOLDED_CRISIS_PHRASES = [...CRISIS_PHRASES_EN, ...CRISIS_PHRASES_HU, ...CRISIS_PHRASES_ES].map(
  foldCrisisText,
);

export function hasCrisisSignal(text: string): boolean {
  // iOS/Android smart punctuation types U+2019 for the apostrophe; fold it back so phrases still match.
  const foldedText = foldCrisisText(text);
  return FOLDED_CRISIS_PHRASES.some((phrase) => foldedText.includes(phrase));
}

export function hasCrisisSignalInValues(values: Iterable<unknown>): boolean {
  for (const value of values) {
    if (typeof value === 'string' && hasCrisisSignal(value)) return true;
  }
  return false;
}
