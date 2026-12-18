// Long Haul – the story calendar and world seed, shared by the game and The Way Back (js/campaign/v2/).
// Journey day 1 is a Monday; a scene can move the story to a named day ("Friday") or the next morning.

// The fixed seed story journeys are generated from, so The Way Back's towns and roads are always where its script puts
// them. (Unchanged from the earlier campaign, so existing Way Back saves keep the same world.)
export const STORY_SEED = 19112112;

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const weekday = (day) => WEEKDAYS[(((day - 1) % 7) + 7) % 7];
// The first journey day on or after `day` that falls on `name`
export function nextWeekday(day, name) {
  const want = WEEKDAYS.indexOf(name);
  if (want < 0) return day;
  let d = day;
  while (WEEKDAYS.indexOf(weekday(d)) !== want) d++;
  return d;
}
