import type { Prompt, PromptKind } from "./types";

/**
 * Demo prompts (same as the prototype). In the real app these come from the
 * Supabase "prompts" table, added by the admin (form or CSV).
 * Pular text for read/studio prompts is a placeholder on purpose: real Pular
 * lines are written and checked by Pular experts, never invented.
 */
type Row = [PromptKind, string, string, string, string?, string?];

const ROWS: Row[] = [
  ["word", "water", "eau", "home"],
  ["word", "mother", "mère", "family"],
  ["word", "market", "marché", "market"],
  ["word", "hospital", "hôpital", "health"],
  ["word", "money", "argent", "market"],
  ["word", "rice", "riz", "food"],
  ["word", "house", "maison", "home"],
  ["word", "child", "enfant", "family"],
  ["word", "road", "route", "travel"],
  ["word", "rain", "pluie", "nature"],
  ["word", "cow", "vache", "farm"],
  ["word", "medicine", "médicament", "health"],
  ["word", "tomorrow", "demain", "time"],
  ["word", "thank you", "merci", "greet"],
  ["sentence", "Good morning, did you sleep well?", "Bonjour, as-tu bien dormi ?", "greet"],
  ["sentence", "Where is the hospital?", "Où est l'hôpital ?", "health"],
  ["sentence", "How much does this cost?", "Combien ça coûte ?", "market"],
  ["sentence", "I have had a headache since yesterday.", "J'ai mal à la tête depuis hier.", "health"],
  ["sentence", "Please take me to the bus station.", "Emmenez-moi à la gare routière, s'il vous plaît.", "travel"],
  ["sentence", "My child has a fever.", "Mon enfant a de la fièvre.", "health"],
  ["sentence", "Can you lower the price a little?", "Pouvez-vous baisser un peu le prix ?", "market"],
  ["sentence", "We will eat together tonight.", "Nous allons manger ensemble ce soir.", "family"],
  ["sentence", "Speak slowly, please.", "Parlez lentement, s'il vous plaît.", "greet"],
  ["picture", "Who is at the market, and what are they selling?", "Qui est au marché, et que vendent-ils ?", "market", "market"],
  ["picture", "What is happening at the health centre?", "Que se passe-t-il au centre de santé ?", "health", "health"],
  ["picture", "Where is this person going? What will they say to the driver?", "Où va cette personne ? Que va-t-elle dire au chauffeur ?", "travel", "taxi"],
  ["picture", "Describe this family meal.", "Décrivez ce repas de famille.", "family", "meal"],
  ["picture", "What is the farmer doing today?", "Que fait l'agriculteur aujourd'hui ?", "farm", "farm"],
  ["picture", "What is the weather like? What will the girl do?", "Quel temps fait-il ? Que va faire la fille ?", "nature", "rain"],
  ["picture", "Describe this celebration.", "Décrivez cette fête.", "family", "wedding"],
  [
    "story",
    "This morning I went to the market with my sister. We bought rice, onions and fresh fish. The seller gave us a good price because he knows our family. On the way home, it started to rain.",
    "Ce matin, je suis allé au marché avec ma sœur. Nous avons acheté du riz, des oignons et du poisson frais. Le vendeur nous a fait un bon prix parce qu'il connaît notre famille. Sur le chemin du retour, il a commencé à pleuvoir.",
    "market",
  ],
  [
    "story",
    "Tell the story of a journey you remember: where you went, how you travelled, who was with you, and what happened on the way.",
    "Racontez un voyage dont vous vous souvenez : où vous êtes allé, comment vous avez voyagé, qui était avec vous et ce qui s'est passé en route.",
    "travel",
  ],
  [
    "story",
    "Describe a family celebration, like a wedding or a baptism: who came, what people ate, and what you liked most.",
    "Décrivez une fête de famille, comme un mariage ou un baptême : qui est venu, ce qu'on a mangé et ce que vous avez préféré.",
    "family",
  ],
  ["read", "Good morning, did you sleep well?", "Bonjour, as-tu bien dormi ?", "greet", undefined, "[Verified Pular sentence 1]"],
  ["read", "Where is the hospital?", "Où est l'hôpital ?", "health", undefined, "[Verified Pular sentence 2]"],
  ["read", "How much does this cost?", "Combien ça coûte ?", "market", undefined, "[Verified Pular sentence 3]"],
  ["studio", "Greeting", "Salutation", "greet", undefined, "[Sample Pular line 1]"],
  ["studio", "Question", "Question", "greet", undefined, "[Sample Pular line 2]"],
  ["studio", "Numbers", "Nombres", "market", undefined, "[Sample Pular line 3]"],
  ["studio", "Directions", "Directions", "travel", undefined, "[Sample Pular line 4]"],
  ["studio", "Health advice", "Conseil santé", "health", undefined, "[Sample Pular line 5]"],
];

const PREFIX: Record<PromptKind, string> = { word: "w", sentence: "s", picture: "p", story: "t", read: "r", studio: "v" };

export const DEMO_PROMPTS: Prompt[] = ROWS.map((r, i) => {
  const n = ROWS.slice(0, i + 1).filter((x) => x[0] === r[0]).length;
  return {
    id: PREFIX[r[0]] + String(n).padStart(3, "0"),
    kind: r[0],
    en: r[1],
    fr: r[2],
    topic: r[3],
    scene: r[4],
    pular: r[5],
  };
});

/** Sentences and short stories experts translate into Pular (only when nothing is left to transcribe). */
export const DEMO_TRANSLATE: { id: string; size: "sentence" | "story"; en: string; fr: string }[] = [
  { id: "x001", size: "sentence", en: "The pharmacy opens at eight in the morning.", fr: "La pharmacie ouvre à huit heures du matin." },
  { id: "x002", size: "sentence", en: "Wash your hands before eating.", fr: "Lavez-vous les mains avant de manger." },
  {
    id: "x003",
    size: "story",
    en: "Yesterday my neighbour came back from Labé. She brought oranges and fonio for the whole family. In the evening we sat together and she told us news from the village.",
    fr: "Hier, ma voisine est revenue de Labé. Elle a apporté des oranges et du fonio pour toute la famille. Le soir, nous nous sommes assis ensemble et elle nous a donné des nouvelles du village.",
  },
];

/** Placeholder "AI draft" words. Not Pular: real drafts come from the ASR server. */
export const DRAFT_POOL = ["sample", "draft", "words", "from", "the", "speech", "model", "for", "this", "clip"];

/** Emoji picture scenes for picture prompts (the admin will upload real photos later). */
export const SCENES: Record<string, { bg: string; items: [string, number, number, number][] }> = {
  market: { bg: "linear-gradient(#ffd98a,#f6b35c 62%,#c98a4a 62%)", items: [["🧺", 22, 70, 44], ["🍅", 40, 74, 30], ["🧅", 54, 76, 28], ["🐟", 70, 74, 32], ["🍌", 84, 70, 30], ["👩🏾", 32, 40, 52], ["🧑🏾", 72, 40, 48], ["☀️", 88, 14, 26]] },
  health: { bg: "linear-gradient(#cfe9f7,#e9f6fb 62%,#bcd7c4 62%)", items: [["🏥", 50, 30, 56], ["👩🏾‍⚕️", 30, 68, 46], ["🤒", 62, 70, 40], ["💊", 80, 76, 26]] },
  taxi: { bg: "linear-gradient(#ffe7b8,#ffd18a 55%,#8c8c8c 55%,#8c8c8c 80%,#b97f4e 80%)", items: [["🚕", 46, 64, 64], ["🧳", 78, 70, 30], ["🧑🏾", 20, 52, 44], ["🌴", 86, 30, 40]] },
  meal: { bg: "linear-gradient(#f6e2c4,#f0d2a6 60%,#a8774a 60%)", items: [["🍲", 50, 72, 48], ["👨🏾", 22, 42, 44], ["👩🏾", 50, 36, 44], ["👧🏾", 78, 44, 40], ["🫖", 82, 76, 26]] },
  farm: { bg: "linear-gradient(#bfe3ff,#e2f3ff 50%,#9ccc65 50%)", items: [["☀️", 84, 14, 30], ["🐄", 30, 66, 52], ["👨🏾‍🌾", 66, 58, 48], ["🌾", 86, 74, 32], ["🌾", 12, 82, 26]] },
  rain: { bg: "linear-gradient(#8fa3b8,#b6c5d4 60%,#7d9a6a 60%)", items: [["🌧️", 30, 16, 36], ["🌧️", 70, 12, 32], ["🏠", 72, 52, 52], ["👧🏾", 34, 62, 40], ["☂️", 34, 40, 34]] },
  wedding: { bg: "linear-gradient(#ffd6e7,#ffe9f2 60%,#e0b98f 60%)", items: [["🎉", 84, 14, 28], ["💃🏾", 30, 56, 50], ["🥁", 62, 70, 38], ["🕺🏾", 72, 48, 46], ["🎶", 48, 26, 26]] },
};
