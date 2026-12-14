import { PostGone } from '@/components/community/cm/pages/post-gone';

// The 404 of a community space segment: S09 state 5 (a deleted or removed post, a removed legacy post). noindex by the 404 itself.
export default function NotFound(): React.ReactElement {
  return <PostGone />;
}
