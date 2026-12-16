// Node tools and Vite dev use the baked source. The Vite production plugin
// substitutes a compact manifest and a loader for the bundled geometry.
import pack from './occupant-meshes.json' with {type:'json'};
export default pack;
export function loadOccupants() {}
