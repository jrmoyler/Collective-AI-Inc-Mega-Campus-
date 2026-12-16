import {compareHomeLink} from './district-power.js';
import './home-impact.css';

function describeExchange(island, imports, exports, count) {
  if (island) return 'Link offline';
  if (!imports.length && !exports.length) return 'Self-powered';
  if (count === 1) return imports.length ? 'Drawing power' : 'Sending solar';
  if (imports.length && exports.length) return imports.length+' in · '+exports.length+' out';
  return imports.length ? imports.length+' of '+count+' importing' : exports.length+' of '+count+' exporting';
}

export function bindHomeImpact(container) {
  container.innerHTML = `
    <details>
      <summary>Campus impact <span></span></summary>
      <table>
        <caption></caption>
        <thead><tr><th scope="col">Next 15 min</th><th scope="col">Linked</th><th scope="col">Off grid</th></tr></thead>
        <tbody>
          <tr><th scope="row">Demand met</th><td></td><td></td></tr>
          <tr><th scope="row">Unused solar</th><td></td><td></td></tr>
        </tbody>
      </table>
      <p class="home-exchange"></p>
      <p class="home-reserve"></p>
    </details>`;
  const find = selector => container.querySelector(selector);
  const cells = container.querySelectorAll('td');
  const headings = container.querySelectorAll('thead th');
  const town = document.getElementById('town-stop');
  const name = id => town.querySelector('option[value="'+id+'"]').textContent.split(' · ').at(-1);
  const list = new Intl.ListFormat('en');
  const describe = (ids, verb) => list.format(ids.map(name))+' '+verb+(ids.length === 1 ? 's' : '');
  let priorState, priorSelection;
  return (state, selected = null) => {
    if (state === priorState && priorSelection === selected) return;
    priorState = state;
    priorSelection = selected;
    const {imports, exports, linked, offGrid, nextSoc} = compareHomeLink(state, selected);
    const count = selected == null ? state.homes.dwellings.length : 1;
    const scope = count === 1 ? name(selected) : count+' proposed homes';
    find('summary span').textContent = describeExchange(state.island, imports, exports, count);
    find('caption').textContent = scope+' · Simulated energy in kWh';
    headings[1].setAttribute('aria-current', String(!state.island));
    headings[2].setAttribute('aria-current', String(state.island));
    [linked.servedKWh, offGrid.servedKWh, linked.unusedSolarKWh, offGrid.unusedSolarKWh]
      .forEach((n,i) => { cells[i].textContent = n.toFixed(2); });
    const lines = [];
    if (state.island) lines.push('The homes are off grid during the outage. The linked column assumes service returns.');
    else {
      if (imports.length) lines.push(describe(imports,'draw')+' power from campus.');
      if (exports.length) lines.push(describe(exports,'send')+' surplus solar power to campus.');
      if (!lines.length) lines.push('Solar and storage cover demand without any exchange.');
    }
    find('.home-exchange').textContent = lines.join(' ');
    const charge = Math.round(nextSoc*100)+'%';
    find('.home-reserve').textContent = 'Both cases use the same battery settings. '+
      (count === 1 ? 'Charge' : 'Average charge')+' after 15 minutes is '+charge+'.';
  };
}
