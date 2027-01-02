// Keep the homepage selection and the editor previews in sync by catalogue ID.
// Reordering or filtering the catalogue must never change a preset's picture.
export const effectCovers = new Set([
  'earth-zoom-out', 'eyes-in', 'turning-metal', 'melting',
  'building-explosion', 'angel-wings', 'disintegration', 'thunder-god',
  'money-rain', 'outfit-switch', 'raven-transition', 'levitation',
  'portal', 'werewolf', 'cyborg', 'water-bending',
]);
export const styleCovers = new Set([
  '2000s-cam', '90s-grain', 'photo-booth', 'disposable',
  'movie', 'y2k', 'y2k-posters', 'indie-sleaze',
  'coquette', 'grunge', 'gorpcore', 'afterparty',
  'birthday-mess', 'elevator-mirror', 'sunset-beach', 'flight-mode',
]);

export const effectPhoto = (id: string) => effectCovers.has(id) ? 'effects/' + id : undefined;
export const stylePhoto = (id: string) => styleCovers.has(id) ? 'styles/' + id : undefined;
