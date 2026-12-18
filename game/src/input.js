// Keyboard control for Starforge Duels. Mouse clicks are wired in
// render.js; this module maps keys onto the same controller verbs:
//   1-9 select a hand card · Enter play / confirm target
//   Left/Right cycle legal targets · Space end turn
//   Esc cancel selection · M mute · Q/W/E/R/T pick a board attacker

export function attachKeyboard(controller) {
  window.addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const key = event.key;
    if (key >= '1' && key <= '9') { controller.selectHand(Number(key) - 1); return; }
    switch (key) {
      case 'Enter': event.preventDefault(); controller.confirm(); break;
      case ' ': event.preventDefault(); controller.endTurn(); break;
      case 'Escape': controller.cancel(); break;
      case 'ArrowLeft': event.preventDefault(); controller.cycleTarget(-1); break;
      case 'ArrowRight': event.preventDefault(); controller.cycleTarget(1); break;
      case 'm': case 'M': controller.toggleMute(); break;
      case 'q': case 'Q': controller.selectAttackerAt(0); break;
      case 'w': case 'W': controller.selectAttackerAt(1); break;
      case 'e': case 'E': controller.selectAttackerAt(2); break;
      case 'r': case 'R': controller.selectAttackerAt(3); break;
      case 't': case 'T': controller.selectAttackerAt(4); break;
      default: break;
    }
  });
}
