// Shared helpers for reading the match files that scoutingUI.html exports.
// Used by dataBaseTeamPage.html and DB.html so both pages count the same way.

function normName(text) {
  return String(text || '').replace(/\s+/g, ' ').trim().toLowerCase();
}

function isMiss(name) {
  return /\bmiss(ed)?$/.test(normName(name));
}

// Returns only the teleop actions, one entry per thing the robot did.
//  - Auto and endgame taps are also kept in teleopActions (for undo/redo), so drop them.
//  - Older files merged two taps of a one-tap button ("Score Fuel 10x")
//    into one { pickup, shot_place } pair. Split those back into two actions.
function getTeleopActions(data, config) {
  const teleopButtons = (config && config.buttonPositions && config.buttonPositions.teleop) || {};
  const oneTap = new Set(
    Object.entries(teleopButtons)
      .filter(([, button]) => button.actionType !== 'pickup')
      .map(([key, button]) => normName(button.name || key))
  );
  const asSingle = name => ({ pickup: name, shot_place: isMiss(name) ? name : 'scored', single: true });

  const result = [];
  (Array.isArray(data.teleopActions) ? data.teleopActions : []).forEach(action => {
    if (!action || action.shot_place === 'auto' || action.shot_place === 'endgame') return;
    if (action.single || !oneTap.has(normName(action.pickup))) {
      result.push(action);
      return;
    }
    result.push(asSingle(action.pickup));
    if (oneTap.has(normName(action.shot_place))) result.push(asSingle(action.shot_place));
  });
  return result;
}

// A cycle is any finished action that was not a miss.
function countCycles(actions) {
  return actions.filter(action => action.shot_place && !isMiss(action.shot_place)).length;
}

// How many times a named button was used.
function countAction(actions, name) {
  const wanted = normName(name);
  return actions.reduce((total, action) => {
    if (action.single) return total + (normName(action.pickup) === wanted ? 1 : 0);
    return total + (normName(action.pickup) === wanted ? 1 : 0) + (normName(action.shot_place) === wanted ? 1 : 0);
  }, 0);
}

// Colours an auto button using the outcomes recorded for that button.
// Auto actions are saved as "Note <number>", matching the button id "notebtn<number>".
function paintAutoButton(button, data) {
  const number = button.id.replace('notebtn', '');
  const outcomes = (Array.isArray(data.autoActions) ? data.autoActions : [])
    .filter(action => normName(action.note) === 'note ' + number)
    .map(action => normName(action.outcome));
  const colors = {
    'scored': 'green',
    'missed': 'red',
    'not picked up': 'blue',
    'another team got it': 'brown',
    'taxi': 'yellow'
  };
  const shown = outcomes.includes('scored') ? 'scored' : outcomes[outcomes.length - 1];
  button.style.backgroundColor = colors[shown] || '';
  button.title = [...new Set(outcomes)]
    .map(outcome => `${outcome} x${outcomes.filter(o => o === outcome).length}`)
    .join(', ');
}

// Point values live in the "points" block of dashboard/<game>.json.
function pointsFor(table, name) {
  const match = Object.keys(table || {}).find(key => normName(key) === normName(name));
  return match ? table[match] : 0;
}

function getMatchPoints(data, config) {
  const points = (config && config.points) || {};
  const list = value => (Array.isArray(value) ? value : []);

  const auto = list(data.autoActions)
    .reduce((total, action) => total + pointsFor(points.auto, action.outcome), 0);

  const actions = getTeleopActions(data, config);
  const teleop = actions.reduce((total, action) => {
    if (isMiss(action.shot_place)) return total;
    return total + pointsFor(points.teleop, action.single ? action.pickup : action.shot_place);
  }, 0);

  // A robot is only paid for its best climb, whether it was logged in teleop or endgame.
  const climbs = actions.map(action => action.shot_place)
    .concat(list(data.endgameActions).map(action => action.outcome));
  const endgame = climbs.reduce((best, name) => Math.max(best, pointsFor(points.climb, name)), 0);

  return { auto, teleop, endgame };
}

// Shows the driver station or starting position the scout picked, by its label.
// Skips buttons the dashboard hides, because their default labels can repeat a visible one.
function showPickedButton(name, config) {
  const field = config.buttonPositions.field;
  const hidden = new Set(
    Object.values(field.positions).concat(Object.values(field.driverStations))
      .filter(button => button.hide)
      .map(button => button.id)
  );
  document.querySelectorAll('[id^="position-btn-"], [id^="driver-station-btn-"]').forEach(button => {
    if (!hidden.has(button.id) && normName(button.textContent) === normName(name)) {
      button.style.display = 'inline';
    }
  });
}
