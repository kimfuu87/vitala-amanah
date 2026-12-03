export function GET() {
  return Response.json({ google:Boolean(process.env.AUTH_SECRET&&process.env.AUTH_GOOGLE_ID&&process.env.AUTH_GOOGLE_SECRET) },
    {headers:{"Cache-Control":"no-store"}});
}
