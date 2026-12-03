export function requestOrigin(request: Request) {
  return request.headers.get("x-vitala-worker-origin") ?? new URL(request.url).origin;
}
