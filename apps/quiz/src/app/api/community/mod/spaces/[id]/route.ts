import { getSpaceMembers, patchSpace, postNote } from '@/lib/community/server/handlers';

import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

interface P { params: Promise<{ id: string }> }

export const GET = async (req: NextRequest, { params }: P) => getSpaceMembers(req, (await params).id);
export const PATCH = async (req: NextRequest, { params }: P) => patchSpace(req, (await params).id);
export const POST = async (req: NextRequest, { params }: P) => postNote(req, (await params).id);
