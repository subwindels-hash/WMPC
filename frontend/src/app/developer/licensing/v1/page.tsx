import { buildMetadata } from '@/lib/seo';
import Guide from './Guide';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/developer/licensing/v1', buildMetadata({
  title: 'Licensing API v1 — WMPC Developers',
  description: 'Pair an installation, read license decisions and explore reviewed licensing API examples.',
  path: '/developer/licensing/v1',
  type: 'website',
}));

export default function Page() {
  return <Guide />;
}
