// The new Home and the You tab. Only the host has them for now; everyone else keeps the layout they know.
// To open them to everyone, make this return true.
const KEY = "mr-early";
let known = null;
export const early = (me) => !!me?.is_admin;
/** Before the player has loaded: what this phone last knew. Decides only the layout, never what data is allowed. */
export const earlyHere = () => { if (known == null) { try { known = localStorage.getItem(KEY) === "1"; } catch { known = false; } } return known; };
/** Once the player is known. True if the tab bar has to change. */
export function learnEarly(me) {
  if (!me) return false;
  const was = earlyHere(), on = early(me);
  known = on;
  try { on ? localStorage.setItem(KEY, "1") : localStorage.removeItem(KEY); } catch { /* private mode */ }
  return was !== on;
}
