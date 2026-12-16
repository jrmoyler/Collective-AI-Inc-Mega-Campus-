// Use input capabilities in either orientation. On narrow devices with a mouse
// we still keep the lighter graphics path but leave the guided flights on.
export function navigationProfile({coarse, width, height, override, reduced}) {
  const phone = coarse && Math.min(width, height) <= 760;
  return {
    mobile: phone || width <= 760,
    quickTravel: reduced || (override === 'on' || (override !== 'off' && coarse)),
  };
}

export function shadowRefresh() {
  let next = -Infinity, previous = null;
  return (now, target, extent, solar, force = false) => {
    // Reuse depth only while the sun and shadow projection stay fixed. Rotation
    // about a stationary target leaves both unchanged. Animated traffic and
    // vegetation still receive periodic refreshes, more often at street level.
    if (!force && previous && previous.x === target.x && previous.y === target.y &&
        previous.z === target.z && previous.extent === extent && previous.solar === solar &&
        now < next) return false;
    previous = {x:target.x,y:target.y,z:target.z,extent,solar};
    next = now + (extent >= 300 ? 250 : 66);
    return true;
  };
}
