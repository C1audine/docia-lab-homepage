// Custom admin controls shared by every versioned content collection/global.
// Payload resolves these paths relative to the server project root and records
// them in the generated import map.
export const workflowAdminComponents = {
  edit: {
    beforeDocumentControls: ['/src/admin/WorkflowPanel#WorkflowPanel'],
    PublishButton: '/src/admin/NoDirectPublish#NoDirectPublish',
    UnpublishButton: '/src/admin/NoDirectPublish#NoDirectPublish',
  },
}

export const workflowGlobalAdminComponents = {
  elements: {
    beforeDocumentControls: ['/src/admin/WorkflowPanel#WorkflowPanel'],
    PublishButton: '/src/admin/NoDirectPublish#NoDirectPublish',
    UnpublishButton: '/src/admin/NoDirectPublish#NoDirectPublish',
  },
}
