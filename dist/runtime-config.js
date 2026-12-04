// Deployment-time content switch. Leave empty for the existing static build.
// For the isolated dynamic staging site, use the same-origin path
// '/api/v1/public'. Never put credentials, CMS admin tokens or database
// connection strings in this file.
window.__DOCIA_CONTENT_API__ = window.__DOCIA_CONTENT_API__ || '';
