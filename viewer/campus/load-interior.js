// Share cached downloads between facility selection and the first interior visit.
export async function loadInterior() {
  const [interior] = await Promise.all([
    import('./interior.js'),
    import('./occupant-source.js').then(({loadOccupants}) => loadOccupants()),
  ]);
  return interior;
}
