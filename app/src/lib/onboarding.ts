// First-time setup hand-off: Kutti's conversation (register) creates the profile, then the very next
// screen (Home) opens the map so the customer pins their delivery spot as the last question.
let pendingLocation = false;
export const onboarding = {
  markLocationNext: () => { pendingLocation = true; },
  /** true once, right after first-time setup */
  takeLocationNext: () => { const p = pendingLocation; pendingLocation = false; return p; },
};
