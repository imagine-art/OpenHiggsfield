const TRAITS: Record<string, { label: string; options: string[] }> = {
  who: { label: 'Presents as', options: ['woman', 'man', 'androgynous person'] }, age: { label: 'Age', options: ['in their twenties', 'in their thirties', 'in their forties', 'in their sixties', 'in their eighties'] }, face: { label: 'Face', options: ['round and soft', 'long and narrow', 'square jaw', 'heart-shaped', 'strong cheekbones'] }, skin: { label: 'Skin', options: ['very fair with freckles', 'light olive', 'warm brown', 'deep brown', 'with vitiligo', 'sun-worn'] },
  hair: { label: 'Hair', options: ['short black curls', 'long red waves', 'shaved head', 'silver bob', 'box braids', 'messy blond', 'dark hair under a headscarf'] }, eyes: { label: 'Eyes', options: ['dark brown', 'hazel', 'grey', 'green', 'one brown, one blue'] }, style: { label: 'Style', options: ['workwear', 'soft knitwear', 'sharp tailoring', 'vintage sportswear', 'all black', 'bright colours'] }, place: { label: 'Place', options: ['plain studio', 'small kitchen', 'city roof', 'plant shop', 'seaside in winter'] }, mood: { label: 'Mood', options: ['calm', 'amused', 'serious', 'daydreaming', 'confident'] },
};

const ANIMAL: typeof TRAITS = {
  species: { label: 'Animal', options: ['red fox', 'tabby cat', 'grey rabbit', 'golden retriever', 'river otter'] },
  fur: { label: 'Coat', options: ['plush', 'smooth', 'shaggy', 'curly'] },
  markings: { label: 'Markings', options: ['white paws', 'dark tail tip', 'light muzzle', 'speckled ears'] },
  accessory: { label: 'Accessory', options: ['green bandana', 'brass tag', 'striped scarf', 'no accessories'] },
  eyes: TRAITS.eyes!, place: TRAITS.place!, mood: TRAITS.mood!,
};
export const categories = { human: TRAITS, animal: ANIMAL };
export interface Traits {
  subject: keyof typeof categories;
  values: Record<string, string>;
  locked: string[];
}

export function chooseTraits(subject: Traits['subject'], preset: Record<string,string> = {}, previous?: Traits): Traits {
  const fields = categories[subject];
  const locked = previous?.locked.filter(key => fields[key]?.options.includes(previous.values[key]!)) ?? [];
  const values = Object.fromEntries(Object.entries(fields).map(([key, field]) => {
    const option = locked.includes(key) ? previous!.values[key]! : preset[key];
    return [key, option && field.options.includes(option) ? option : field.options[0]!];
  }));
  return { subject, values, locked };
}

export function shuffleTraits(current: Traits): Traits {
  const values = { ...current.values };
  for (const [key, field] of Object.entries(categories[current.subject])) {
    if (current.locked.includes(key)) continue;
    const alternatives = field.options.filter(value => value !== current.values[key]);
    values[key] = alternatives[Math.floor(Math.random() * alternatives.length)]!;
  }
  return { ...current, values };
}

export function promptFor(traits: Traits, extra: string, hasPhoto: boolean) {
  const t = traits.values;
  const subject = traits.subject === 'animal'
    ? `A ${t.species} with a ${t.fur} coat, ${t.markings}, ${t.eyes} eyes and ${t.accessory}.`
    : `A ${t.who} ${t.age}, ${t.face} face, ${t.skin} skin, ${t.hair}, ${t.eyes} eyes, ${t.style} clothes.`;
  return [hasPhoto ? 'Use the supplied portrait as an appearance reference.' : 'Create a fictional subject.',
    subject, `${t.mood} expression, ${t.place}. Soft daylight, looking at the camera.`, extra.trim()].filter(Boolean).join(' ');
}
