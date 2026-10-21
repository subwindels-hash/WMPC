import reference from '@/lib/public-api-reference.json';

// This route can only serve the reviewed PUBLIC artifact. Never read or proxy
// the internal backend inventory, filesystem documents or authenticated APIs.
export const dynamic = 'force-static';

export function GET() {
  return Response.json(reference, {
    headers: {
      'Content-Disposition': 'attachment; filename="wmpc-public-api-v1.json"',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'public, max-age=300',
    },
  });
}
