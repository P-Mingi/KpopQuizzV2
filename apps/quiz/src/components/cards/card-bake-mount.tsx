'use client';

// Mounts the Holo dot-film baker (card-bake.ts) once for the Cards pages: it renders nothing.
import { useEffect } from 'react';

import { watchCardBakes } from './card-bake';

export function CardBakeMount(): null {
  useEffect(() => watchCardBakes(), []);
  return null;
}
