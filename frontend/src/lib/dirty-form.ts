// the editor registers itself here while it holds unsaved work, so exits that
// bypass it (such as logging out) can ask before throwing the draft away
const dirtyChecks = new Set<() => boolean>()

export function registerDirtyForm(isDirty: () => boolean): () => void {
  dirtyChecks.add(isDirty)
  return () => {
    dirtyChecks.delete(isDirty)
  }
}

export function anyDirtyForm(): boolean {
  for (const isDirty of dirtyChecks) {
    if (isDirty()) {
      return true
    }
  }
  return false
}
