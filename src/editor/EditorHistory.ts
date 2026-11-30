import type { PlacedPropEntry, WorldObjectOverride } from '../world/editor/EditorData';

export interface OverrideHistoryEntry {
  readonly kind: 'override';
  readonly id: string;
  readonly label: string;
  readonly before: WorldObjectOverride | null;
  readonly after: WorldObjectOverride | null;
}

export interface PlacedPropHistoryEntry {
  readonly kind: 'placed';
  readonly id: string;
  readonly label: string;
  readonly before: PlacedPropEntry | null;
  readonly after: PlacedPropEntry | null;
}

export type EditorHistoryEntry = OverrideHistoryEntry | PlacedPropHistoryEntry;

const MAX_HISTORY_ENTRIES = 120;

export function cloneOverride(override: WorldObjectOverride | undefined | null): WorldObjectOverride | null {
  if (!override) return null;
  const copy: WorldObjectOverride = { ...override };
  return Object.keys(copy).length > 0 ? copy : null;
}

export function clonePlacedProp(entry: PlacedPropEntry | undefined | null): PlacedPropEntry | null {
  if (!entry) return null;
  return { ...entry };
}

export function overridesEqual(
  a: WorldObjectOverride | null | undefined,
  b: WorldObjectOverride | null | undefined
): boolean {
  const ca = cloneOverride(a);
  const cb = cloneOverride(b);
  if (ca === null && cb === null) return true;
  if (ca === null || cb === null) return false;
  return (
    (ca.dx ?? 0) === (cb.dx ?? 0) &&
    (ca.dy ?? 0) === (cb.dy ?? 0) &&
    (ca.dz ?? 0) === (cb.dz ?? 0) &&
    (ca.rotX ?? 0) === (cb.rotX ?? 0) &&
    (ca.rotY ?? 0) === (cb.rotY ?? 0) &&
    (ca.rotZ ?? 0) === (cb.rotZ ?? 0) &&
    (ca.scaleX ?? 1) === (cb.scaleX ?? 1) &&
    (ca.scaleY ?? 1) === (cb.scaleY ?? 1) &&
    (ca.scaleZ ?? 1) === (cb.scaleZ ?? 1) &&
    (ca.deleted ?? false) === (cb.deleted ?? false)
  );
}

export function placedPropsEqual(
  a: PlacedPropEntry | null | undefined,
  b: PlacedPropEntry | null | undefined
): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return (
    a.id === b.id &&
    a.type === b.type &&
    a.x === b.x &&
    a.y === b.y &&
    a.z === b.z &&
    (a.rotX ?? 0) === (b.rotX ?? 0) &&
    (a.rotY ?? 0) === (b.rotY ?? 0) &&
    (a.rotZ ?? 0) === (b.rotZ ?? 0) &&
    (a.scale ?? 1) === (b.scale ?? 1)
  );
}

/**
 * Bounded Undo/Redo command stack for both existing world-object overrides
 * and newly placed catalog props.
 */
export class EditorHistory {
  private readonly undoStack: EditorHistoryEntry[] = [];
  private readonly redoStack: EditorHistoryEntry[] = [];

  public push(entry: EditorHistoryEntry): void {
    if (entry.kind === 'override') {
      if (overridesEqual(entry.before, entry.after)) return;
      this.undoStack.push({
        kind: 'override',
        id: entry.id,
        label: entry.label,
        before: cloneOverride(entry.before),
        after: cloneOverride(entry.after),
      });
    } else {
      if (placedPropsEqual(entry.before, entry.after)) return;
      this.undoStack.push({
        kind: 'placed',
        id: entry.id,
        label: entry.label,
        before: clonePlacedProp(entry.before),
        after: clonePlacedProp(entry.after),
      });
    }
    if (this.undoStack.length > MAX_HISTORY_ENTRIES) {
      this.undoStack.shift();
    }
    this.redoStack.length = 0;
  }

  public undo(): EditorHistoryEntry | null {
    const entry = this.undoStack.pop();
    if (!entry) return null;
    this.redoStack.push(entry);
    return entry;
  }

  public redo(): EditorHistoryEntry | null {
    const entry = this.redoStack.pop();
    if (!entry) return null;
    this.undoStack.push(entry);
    return entry;
  }

  public canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  public canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  public clear(): void {
    this.undoStack.length = 0;
    this.redoStack.length = 0;
  }
}
