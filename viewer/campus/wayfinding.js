// Search the same floor schedule used to construct the interior and its schematic plan.
export function levelCode(facility, index) {
  return facility.id === 3 ? `B${index + 1}` : `L${String(index + 1).padStart(2, '0')}`;
}

export function findDestinations(facilities, districts, query, districtId) {
  const tokens = query.toLowerCase().trim().replace(/\bcf[- ]?0*(\d{1,2})\b/g, 'cf-$1').split(/\s+/).filter(Boolean);
  const matches = [];
  for (const facility of facilities) {
    if (districtId && districtId !== facility.district) continue;
    const identity = `${facility.name} ${districts[facility.district]}`.toLowerCase();
    const terms = [];
    let skip = false;
    for (const token of tokens) {
      const number = tokens.length===1 ? token.match(/^(?:cf-)?(\d{1,2})$/) : token.match(/^cf-(\d{1,2})$/);
      if (number) {
        if (Number(number[1]) !== facility.id) skip = true;
      } else if (/^[lb]\d+$/.test(token) || !identity.includes(token)) terms.push(token);
    }
    if (skip) continue;
    if (!terms.length) {
      matches.push({ facility, floor: 0, program: '' });
      continue;
    }
    const levels = terms.filter(t => /^[lb]\d+$/.test(t));
    const words = terms.filter(t => !levels.includes(t));
    const phrase = tokens.filter(t => !/^cf-\d+$/.test(t) && !levels.includes(t)).join(' ');
    facility.program.forEach((schedule, floor) => {
      const code = levelCode(facility, floor);
      if (levels.some(t => t[0] !== code[0].toLowerCase() || Number(t.slice(1)) !== floor + 1)) return;
      if (!words.length) {
        // Exact room names take precedence when the same words also occur
        // in a building or district name, e.g. a named gallery.
        const room = schedule.toLowerCase().split(';').indexOf(phrase);
        if (room < 0) matches.push({ facility, floor, program: code });
        else matches.push({ facility, floor, room, program: schedule.split(';')[room] });
        return;
      }
      schedule.split(';').forEach((program,room) => {
        if (words.every(t => program.toLowerCase().includes(t))) matches.push({ facility, floor, room, program });
      });
    });
  }
  return matches;
}

export function renderDirectory({ list, count, reset, facilities, districts, query, district, select }) {
  const matches = findDestinations(facilities, districts, query, district);
  const fragment = document.createDocumentFragment();
  for (const {facility, floor, room, program} of matches) {
    const button = document.createElement('button');
    const identifier = document.createElement('span');
    identifier.className = 'facility-number';
    identifier.textContent = facility.key;
    const label = document.createElement('div');
    const name = document.createElement('strong');
    const meta = document.createElement('small');
    name.textContent = room == null ? facility.name : program;
    meta.textContent = program
      ? `${room == null ? districts[facility.district] : facility.name} · ${levelCode(facility, floor)}`
      : `${districts[facility.district]} · ${facility.levels} ${facility.levels === 1 ? 'floor' : 'floors'}`;
    label.append(name, meta);
    button.append(identifier, label);
    button.onclick = () => select(facility.id, floor, {room});
    fragment.append(button);
  }
  if (!matches.length) {
    const empty = document.createElement('p');
    empty.textContent = 'Try a different room, facility name, or district.';
    fragment.append(empty);
  }
  list.replaceChildren(fragment);
  reset.hidden = !query && !district;
  count.textContent = `${matches.length} ${matches.length === 1 ? 'destination' : 'destinations'}`;
}
