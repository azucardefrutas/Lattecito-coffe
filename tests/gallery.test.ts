import assert from 'node:assert/strict';
import test from 'node:test';
import {
  galleryCategoryCreateSchema,
  galleryMetadataSchema,
  galleryUpdateSchema,
} from '../src/lib/gallery-schema.ts';

test('gallery metadata accepts optimized public photos', () => {
  const parsed = galleryMetadataSchema.parse({
    title: 'Nuestro primer puesto',
    description: 'Preparando bebidas durante una actividad escolar.',
    altText: 'Mesa de Lattecito con bebidas frías y letrero del proyecto',
    category: 'eventos',
    width: 1600,
    height: 1200,
    published: true,
  });
  assert.equal(parsed.category, 'eventos');
  assert.equal(parsed.published, true);
});

test('gallery accepts custom category keys and rejects malformed keys', () => {
  const custom = galleryMetadataSchema.parse({
    title: 'Visita escolar',
    description: '',
    altText: 'Estudiantes visitando el puesto de Lattecito',
    category: 'visitas-escolares-a1b2c3d4',
    width: 1200,
    height: 1200,
    published: true,
  });
  assert.equal(custom.category, 'visitas-escolares-a1b2c3d4');

  assert.throws(() =>
    galleryUpdateSchema.parse({
      id: crypto.randomUUID(),
      title: 'Foto',
      description: '',
      altText: '',
      category: 'Categoría inválida',
      sortOrder: 0,
      published: true,
    }),
  );
});

test('gallery category names are trimmed and kept readable', () => {
  const parsed = galleryCategoryCreateSchema.parse({ name: '  Clientes felices  ' });
  assert.equal(parsed.name, 'Clientes felices');
  assert.throws(() => galleryCategoryCreateSchema.parse({ name: 'x' }));
});
