import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import {
  galleryCategoryCreateSchema,
  galleryCategoryDeleteSchema,
  galleryCategoryUpdateSchema,
} from '@/lib/gallery-schema';
import { webAdminUser } from '@/lib/mobile-auth';
import {
  createGalleryCategory,
  deleteGalleryCategory,
  updateGalleryCategory,
} from '@/lib/supabase-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function available() {
  return (
    process.env.APP_SURFACE === 'catalog-admin' && process.env.CATALOG_ADMIN_ENABLED === 'true'
  );
}

function sameOrigin(request: NextRequest) {
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

function errorResponse(error: unknown, fallback: string) {
  const message =
    error instanceof z.ZodError
      ? (error.issues[0]?.message ?? 'Datos inválidos.')
      : error instanceof Error
        ? error.message
        : fallback;
  return NextResponse.json({ error: message }, { status: 400 });
}

export async function POST(request: NextRequest) {
  if (!available()) return new NextResponse('No encontrado', { status: 404 });
  const user = webAdminUser(request);
  if (!user) return NextResponse.json({ error: 'Inicia sesión.' }, { status: 401 });
  if (!sameOrigin(request))
    return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 });
  try {
    const { name } = galleryCategoryCreateSchema.parse(await request.json());
    const category = await createGalleryCategory(name, user);
    revalidatePath('/capturas');
    return NextResponse.json({ category }, { status: 201 });
  } catch (error) {
    return errorResponse(error, 'No fue posible crear la categoría.');
  }
}

export async function PATCH(request: NextRequest) {
  if (!available()) return new NextResponse('No encontrado', { status: 404 });
  if (!webAdminUser(request))
    return NextResponse.json({ error: 'Inicia sesión.' }, { status: 401 });
  if (!sameOrigin(request))
    return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 });
  try {
    const { key, name } = galleryCategoryUpdateSchema.parse(await request.json());
    const category = await updateGalleryCategory(key, name);
    revalidatePath('/capturas');
    return NextResponse.json({ category });
  } catch (error) {
    return errorResponse(error, 'No fue posible renombrar la categoría.');
  }
}

export async function DELETE(request: NextRequest) {
  if (!available()) return new NextResponse('No encontrado', { status: 404 });
  if (!webAdminUser(request))
    return NextResponse.json({ error: 'Inicia sesión.' }, { status: 401 });
  if (!sameOrigin(request))
    return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 });
  try {
    const { key } = galleryCategoryDeleteSchema.parse(await request.json());
    await deleteGalleryCategory(key);
    revalidatePath('/capturas');
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error, 'No fue posible eliminar la categoría.');
  }
}
