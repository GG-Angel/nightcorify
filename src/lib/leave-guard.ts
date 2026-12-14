type LeaveGuard = (leave: () => void) => void;

let guard: LeaveGuard | undefined;

export function guardLeaving(next: LeaveGuard | undefined): void {
  guard = next;
}

export function holdLeaving(leave: () => void): boolean {
  if (!guard) return false;
  guard(leave);
  return true;
}
