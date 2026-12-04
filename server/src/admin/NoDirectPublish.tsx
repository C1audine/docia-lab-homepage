'use client'

// Publishing is deliberately replaced by the version-bound WorkflowPanel.
// Keeping this button absent prevents the default Payload publish action from
// looking available and then failing server-side authorization checks.
export function NoDirectPublish() {
  return null
}
