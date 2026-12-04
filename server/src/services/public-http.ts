export const NO_CACHE = 'no-cache'

export function assertNoPublicQuery(request: Request): void {
  if ([...new URL(request.url).searchParams.keys()].length) {
    throw new PublicRequestError(400, 'QUERY_NOT_ALLOWED', 'Public endpoints do not accept query expansion or draft parameters')
  }
}

export function publicEtag(revision: string): string {
  return `"docia-${revision}"`
}

export function isNotModified(request: Request, etag: string): boolean {
  return request.headers.get('if-none-match')?.split(',').map((value) => value.trim()).includes(etag) || false
}

export function publicError(error: unknown): Response {
  if (error instanceof PublicRequestError) {
    return Response.json(
      { error: { code: error.code, message: error.message } },
      { status: error.status, headers: { 'Cache-Control': 'no-store' } },
    )
  }
  return Response.json(
    { error: { code: 'PUBLIC_API_UNAVAILABLE', message: 'Public content is temporarily unavailable' } },
    { status: 503, headers: { 'Cache-Control': 'no-store' } },
  )
}

export class PublicRequestError extends Error {
  status: number
  code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}
