type LeaveGuard = (leave: () => void) => void;

let guard: LeaveGuard | undefined;

const preventUnload = (event: BeforeUnloadEvent) => event.preventDefault();

function releaseGuard() {
  guard = undefined;
  window.removeEventListener('beforeunload', preventUnload);
}

export function guardLeaving(next: LeaveGuard): () => void {
  guard = next;
  window.addEventListener('beforeunload', preventUnload);
  return releaseGuard;
}

export function holdLeaving(go: () => void): boolean {
  if (!guard) return false;
  guard(() => {
    releaseGuard();
    go();
  });
  return true;
}

export function leave(go: () => void): void {
  if (!holdLeaving(go)) go();
}
