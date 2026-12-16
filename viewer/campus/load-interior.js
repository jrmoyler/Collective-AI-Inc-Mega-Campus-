// Start downloading the characters alongside Babylon, only on first entry.
export async function loadInterior() {
  const [interior] = await Promise.all([
    import('./interior.js'),
    import('./occupant-source.js').then(({loadOccupants}) => loadOccupants()),
  ]);
  return interior;
}
