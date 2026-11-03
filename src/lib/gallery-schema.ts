import { z } from 'zod';

export const galleryCategoryKeySchema = z
  .string()
  .trim()
  .min(2)
  .max(64)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'La categoría no es válida.');

export const galleryCategoryNameSchema = z
  .string()
  .trim()
  .min(2, 'Escribe un nombre de al menos 2 caracteres.')
  .max(50, 'El nombre puede tener hasta 50 caracteres.');

export type GalleryCategory = {
  key: string;
  name: string;
  sortOrder: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

export type GalleryItem = {
  id: string;
  imageUrl: string;
  title: string;
  description: string;
  altText: string;
  category: string;
  width: number;
  height: number;
  sortOrder: number;
  published: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

export const galleryMetadataSchema = z.object({
  title: z.string().trim().min(2, 'Escribe un título de al menos 2 caracteres.').max(120),
  description: z.string().trim().max(500, 'La descripción puede tener hasta 500 caracteres.'),
  altText: z.string().trim().min(3, 'Describe brevemente lo que aparece en la foto.').max(180),
  category: galleryCategoryKeySchema,
  width: z.number().int().min(1).max(10000),
  height: z.number().int().min(1).max(10000),
  published: z.boolean().default(true),
});

export const galleryUpdateSchema = galleryMetadataSchema
  .omit({ width: true, height: true })
  .extend({
    id: z.uuid(),
    sortOrder: z.number().int().min(0).max(1000000),
  });

export const galleryDeleteSchema = z.object({ id: z.uuid() });

export const galleryReorderSchema = z.object({
  ids: z.array(z.uuid()).max(500),
});

export const galleryCategoryCreateSchema = z.object({
  name: galleryCategoryNameSchema,
});

export const galleryCategoryUpdateSchema = z.object({
  key: galleryCategoryKeySchema,
  name: galleryCategoryNameSchema,
});

export const galleryCategoryDeleteSchema = z.object({
  key: galleryCategoryKeySchema,
});
