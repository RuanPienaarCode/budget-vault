'use strict';
/* The dialogs' half of the privacy screen.

   controller.js lockGate() covers the plugin's pane. A dialog is not in the
   pane: Obsidian mounts it on the document body, in a layer above, so a
   balance or import dialog open when the lock came up could stay visible over
   the privacy screen and still save (1.67.0 audit, O1). Every dialog that
   shows or takes something from the budget therefore extends BudgetModal
   (imported there under the name Modal), and the gate tells this module when
   it closes and opens.

   A HELD dialog is taken out of the document, not hidden in it: nothing is
   left for a screen reader, the Tab key or the app switcher's picture to find,
   and the fields keep what was typed, because the elements are the same ones.
   Its key scope goes too. Obsidian gives every key to the topmost scope
   whatever is on screen (Modal.open() pushes it; read in the 1.15.1 app.js),
   so an Escape meant for nothing would have closed the hidden form and lost
   it.

   And it cannot be answered. A press is refused on its way down to the button,
   in one place for every dialog there is and will be, so that nothing is
   recorded as the answer either: refusing only the close would leave a form
   that remembers "OK" and hands it over when the reader later presses Cancel.
   What was answered BEFORE the lock is not interrupted: a save cut off half
   way is worse than one that finishes behind the cover.

   Not every dialog belongs here. tests/privacy-lock-dialogs.test.cjs lists the
   ones that do not, with the reason; anything new has to be one or the other. */

const { Modal: HostModal } = require('obsidian');

const openDialogs = new Set();      // in the order they opened, the topmost last

/* gate -> is it closed? One entry per Budget view. Dialogs are held only while
   EVERY view is covered: opening a second view brings its own privacy screen
   up while the first is still there to be read, and holding the first one's
   dialogs then would leave its buttons doing nothing anybody could see. */
const gates = new Map();
const allCovered = () => gates.size > 0 && Array.from(gates.values()).every(Boolean);

/* Returns whether a dialog came back, so the gate knows the focus is taken. */
function sync() {
  const hold = allCovered();
  let back = false;
  for (const d of Array.from(openDialogs)) {
    if (hold) d.hold();
    else if (d.release()) back = true;
  }
  return back;
}
function setDialogGate(gate, locked) {
  gates.set(gate, !!locked);
  return sync();
}
/* The view is closing. With no gate left there is no "Enter budget" to bring a
   held dialog back, so it is cancelled: its caller gets the answer it would
   from Cancel, rather than waiting for ever on a form nobody can reach. */
function dropDialogGate(gate) {
  gates.delete(gate);
  if (gates.size) { sync(); return; }
  for (const d of Array.from(openDialogs)) if (d.held) { d.held = null; d.close(); }
}

const REFUSED = ['click', 'keydown'];
const refuse = evt => { evt.preventDefault(); evt.stopImmediatePropagation(); };

class BudgetModal extends HostModal {
  open() {
    super.open();
    openDialogs.add(this);
    // The next question of something already running when the lock came up.
    if (allCovered()) this.hold();
  }
  close() {
    if (this.held) return;
    openDialogs.delete(this);
    super.close();
  }
  hold() {
    if (this.held) return;
    const box = this.containerEl;
    const active = box.ownerDocument.activeElement;
    this.held = {
      parent: box.parentNode,
      focus: active && box.contains(active) ? active : null,
      // A browser forgets how far a box was scrolled once it leaves the document.
      scrolled: Array.from(box.querySelectorAll('*')).filter(n => n.scrollTop > 0).map(n => [n, n.scrollTop]),
    };
    this.app.keymap.popScope(this.scope);
    for (const type of REFUSED) box.addEventListener(type, refuse, true);
    box.remove();
  }
  release() {
    if (!this.held) return false;
    const { parent, focus, scrolled } = this.held;
    const box = this.containerEl;
    this.held = null;
    for (const type of REFUSED) box.removeEventListener(type, refuse, true);
    if (parent) parent.appendChild(box);
    this.app.keymap.pushScope(this.scope);
    for (const [n, top] of scrolled) n.scrollTop = top;
    // One opened behind the lock never had the focus to give back.
    const to = focus || box.querySelector('input, select, textarea, button');
    if (to) to.focus({ preventScroll: true });
    return true;
  }
}

module.exports = { BudgetModal, setDialogGate, dropDialogGate };
