import { GoneLayout } from '@/components/community/cm/pages/gone-layout';

// Hands the space label to the 404 of a removed post (S09 state 5).
export default async function Layout({ children, params }: { children: React.ReactNode; params: Promise<{ space: string; rest?: string[] }> }): Promise<React.ReactElement> {
  const { space, rest } = await params;
  return <GoneLayout site="kpop" slug={space} rest={rest}>{children}</GoneLayout>;
}
