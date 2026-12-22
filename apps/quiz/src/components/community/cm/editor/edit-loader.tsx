'use client';

// COMMUNITY-1, lane C (CMC). `/write?edit={id}`: the page is static, so the post to edit is read by the viewer (a held post is visible to
// its author only, through `GET /api/community/posts/{id}` with the fan's own session) and only its author gets the editor.

import { useEffect, useState } from 'react';

import { useUxMe } from '@/components/ux-v1/use-ux-me';
import { call } from '@/lib/community/client';

import { LoadError } from '../ui';

import { PostEditor } from './post-editor';

import type { CmPostFull } from '@/lib/community/contract.types';
import type { ComponentProps } from 'react';

export function EditLoader({ postId, editorProps }: { postId: number; editorProps: ComponentProps<typeof PostEditor> }): React.ReactElement {
  const me = useUxMe();
  const [post, setPost] = useState<CmPostFull | null | 'error'>(null);
  useEffect(() => {
    let live = true;
    void call<{ post: CmPostFull }>('GET', `/api/community/posts/${postId}`).then((r) => { if (live) setPost(r.ok ? r.data.post : 'error'); });
    return () => { live = false; };
  }, [postId]);
  if (post === null) return <div className="cm-skel" aria-busy="true" />;
  if (post === 'error' || (me?.id && post.author && post.author.id !== me.id)) return <LoadError message="We could not load this post to edit. Try again." href={`/community/${editorProps.spaces[0]!.slug}/posts`} />;
  return <PostEditor {...editorProps} edit={post} />;
}
