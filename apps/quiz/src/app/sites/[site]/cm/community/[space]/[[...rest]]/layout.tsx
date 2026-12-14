// Run O1 twin (rule 18) of apps/quiz/src/app/cm-k/community/[space]/[[...rest]]/layout.tsx: the same label for the 404 of a removed post on OtakuQuiz and on the hub.
import { GoneLayout } from '@/components/community/cm/pages/gone-layout';
import { SITE_ID } from '@/lib/site/registry';

export default async function Layout({ children, params }: { children: React.ReactNode; params: Promise<{ space: string; rest?: string[] }> }): Promise<React.ReactElement> {
  const { space, rest } = await params;
  return <GoneLayout site={SITE_ID === 'hub' ? 'hub' : 'anime'} slug={SITE_ID === 'hub' ? 'lounge' : space} rest={rest}>{children}</GoneLayout>;
}
