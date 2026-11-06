'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Camera,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FolderPlus,
  ImagePlus,
  LoaderCircle,
  Save,
  Tags,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import type { GalleryCategory, GalleryItem } from '@/lib/gallery-schema';

const PUBLIC_GALLERY_URL = 'https://lattecito-coffe.vercel.app/capturas';
const MAX_SOURCE_BYTES = 25 * 1024 * 1024;

type OptimizedImage = { file: File; width: number; height: number };
type GallerySaveState = {
  status: 'dirty' | 'saving' | 'saved' | 'error';
  message: string;
};

function cleanTitle(filename: string) {
  const title = filename
    .replace(/\.[^.]+$/, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return (title.length >= 2 ? title : `Foto ${title || 'de Lattecito'}`).slice(0, 120);
}

function canvasBlob(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('No fue posible optimizar la foto.'))),
      'image/webp',
      quality,
    ),
  );
}

async function optimizeImage(source: File): Promise<OptimizedImage> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(source.type))
    throw new Error(`${source.name}: usa una foto JPG, PNG o WebP.`);
  if (source.size > MAX_SOURCE_BYTES)
    throw new Error(`${source.name}: la foto original supera 25 MB.`);
  const bitmap = await createImageBitmap(source);
  const maxSide = 2048;
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) throw new Error('El navegador no pudo preparar la foto.');
  context.fillStyle = '#fffaf4';
  context.fillRect(0, 0, width, height);
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  let blob = await canvasBlob(canvas, 0.84);
  if (blob.size > 4.5 * 1024 * 1024) blob = await canvasBlob(canvas, 0.7);
  if (blob.size > 4.8 * 1024 * 1024)
    throw new Error(`${source.name}: no fue posible reducirla por debajo de 5 MB.`);
  return {
    file: new File([blob], `${cleanTitle(source.name).replace(/\s+/g, '-').toLowerCase()}.webp`, {
      type: 'image/webp',
    }),
    width,
    height,
  };
}

export default function GalleryAdmin() {
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [categories, setCategories] = useState<GalleryCategory[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [category, setCategory] = useState('');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [saveStates, setSaveStates] = useState<Record<string, GallerySaveState>>({});
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const response = await fetch('/api/catalog-admin/gallery', { cache: 'no-store' });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error ?? 'No fue posible cargar las fotos.');
    setItems(body.items);
    setSaveStates({});
    setCategories(body.categories);
    setCategory((current) =>
      body.categories.some((candidate: GalleryCategory) => candidate.key === current)
        ? current
        : (body.categories[0]?.key ?? ''),
    );
  }, []);

  useEffect(() => {
    void load().catch((cause) =>
      setError(cause instanceof Error ? cause.message : 'No fue posible cargar las fotos.'),
    );
  }, [load]);

  function chooseFiles(selected: FileList | null) {
    if (!selected) return;
    const next = Array.from(selected);
    if (next.length > 20) {
      setFiles(next.slice(0, 20));
      setNotice('Se prepararon las primeras 20 fotos. Puedes subir las demás en otro lote.');
      return;
    }
    setFiles(next);
    setNotice('');
  }

  async function upload() {
    if (!files.length) return setError('Selecciona al menos una foto.');
    setBusy(true);
    setError('');
    setNotice('');
    let uploaded = 0;
    const failures: string[] = [];
    for (const [index, source] of files.entries()) {
      try {
        setProgress(`Optimizando ${index + 1} de ${files.length}: ${source.name}`);
        const image = await optimizeImage(source);
        const title = cleanTitle(source.name);
        const form = new FormData();
        form.set('image', image.file);
        form.set('title', title);
        form.set('description', '');
        form.set('altText', `${title} en Lattecito Coffee`);
        form.set('category', category);
        form.set('width', String(image.width));
        form.set('height', String(image.height));
        form.set('published', 'true');
        setProgress(`Subiendo ${index + 1} de ${files.length}: ${source.name}`);
        const response = await fetch('/api/catalog-admin/gallery', { method: 'POST', body: form });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? 'No fue posible subirla.');
        uploaded += 1;
      } catch (cause) {
        failures.push(cause instanceof Error ? cause.message : `${source.name}: error al subir.`);
      }
    }
    setProgress('');
    setBusy(false);
    setFiles([]);
    if (fileInput.current) fileInput.current.value = '';
    await load();
    if (failures.length) setError(failures.join(' '));
    if (uploaded)
      setNotice(
        `${uploaded} foto${uploaded === 1 ? '' : 's'} publicada${uploaded === 1 ? '' : 's'} correctamente.`,
      );
  }

  function change(id: string, patch: Partial<GalleryItem>) {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
    setSaveStates((current) => ({
      ...current,
      [id]: { status: 'dirty', message: 'Tienes cambios sin guardar.' },
    }));
    setNotice('');
  }

  function changeCategory(key: string, name: string) {
    setCategories((current) =>
      current.map((candidate) => (candidate.key === key ? { ...candidate, name } : candidate)),
    );
  }

  async function createCategory() {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/catalog-admin/gallery/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newCategoryName }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? 'No fue posible crear la categoría.');
      setCategories((current) => [...current, body.category]);
      setCategory(body.category.key);
      setNewCategoryName('');
      setNotice(`Categoría “${body.category.name}” creada.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No fue posible crear la categoría.');
    } finally {
      setBusy(false);
    }
  }

  async function saveCategory(entry: GalleryCategory) {
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/catalog-admin/gallery/categories', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: entry.key, name: entry.name }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? 'No fue posible guardar la categoría.');
      setCategories((current) =>
        current.map((candidate) => (candidate.key === entry.key ? body.category : candidate)),
      );
      setNotice('Nombre de categoría actualizado en todas las fotos.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No fue posible guardar la categoría.');
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function removeCategory(entry: GalleryCategory) {
    const usage = items.filter((item) => item.category === entry.key).length;
    if (usage) {
      setError(
        `Esta categoría tiene ${usage} foto${usage === 1 ? '' : 's'}. Cámbialas de categoría antes de eliminarla.`,
      );
      return;
    }
    if (!window.confirm(`¿Eliminar la categoría “${entry.name}”?`)) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/catalog-admin/gallery/categories', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: entry.key }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? 'No fue posible eliminar la categoría.');
      const remaining = categories.filter((candidate) => candidate.key !== entry.key);
      setCategories(remaining);
      if (category === entry.key) setCategory(remaining[0]?.key ?? '');
      setNotice('Categoría eliminada.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No fue posible eliminar la categoría.');
    } finally {
      setBusy(false);
    }
  }

  async function save(item: GalleryItem) {
    setSavingId(item.id);
    setError('');
    setNotice('');
    setSaveStates((current) => ({
      ...current,
      [item.id]: { status: 'saving', message: 'Guardando en la galería pública…' },
    }));
    try {
      const response = await fetch('/api/catalog-admin/gallery', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: item.id,
          title: item.title,
          description: item.description,
          altText: item.altText,
          category: item.category,
          sortOrder: item.sortOrder,
          published: item.published,
        }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? 'No fue posible guardar los cambios.');
      if (!body.persisted || body.item?.id !== item.id)
        throw new Error('El servidor no pudo confirmar que los cambios quedaron guardados.');
      setItems((current) =>
        current.map((candidate) => (candidate.id === item.id ? body.item : candidate)),
      );
      const savedTime = new Intl.DateTimeFormat('es-MX', {
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(body.item.updatedAt));
      setSaveStates((current) => ({
        ...current,
        [item.id]: {
          status: 'saved',
          message: `Guardado y publicado a las ${savedTime}.`,
        },
      }));
      setNotice(`Se guardó “${body.item.title}” y ya está disponible en la galería pública.`);
    } catch (cause) {
      const message =
        cause instanceof Error ? cause.message : 'No fue posible guardar los cambios.';
      setError(message);
      setSaveStates((current) => ({
        ...current,
        [item.id]: { status: 'error', message },
      }));
    } finally {
      setSavingId(null);
    }
  }

  async function remove(item: GalleryItem) {
    if (!window.confirm(`¿Eliminar definitivamente “${item.title}”?`)) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/catalog-admin/gallery', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? 'No fue posible eliminar la foto.');
      setItems((current) => current.filter((candidate) => candidate.id !== item.id));
      setNotice('Foto eliminada de la galería y del almacenamiento.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No fue posible eliminar la foto.');
    } finally {
      setBusy(false);
    }
  }

  async function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    const reordered = [...items];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    setItems(reordered);
    setBusy(true);
    try {
      const response = await fetch('/api/catalog-admin/gallery', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reorder', ids: reordered.map((item) => item.id) }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? 'No fue posible guardar el orden.');
      setItems(body.items);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No fue posible guardar el orden.');
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    await navigator.clipboard.writeText(PUBLIC_GALLERY_URL);
    setNotice('Enlace público copiado.');
  }

  const visibleCount = items.filter((item) => item.published).length;
  return (
    <div className="gallery-admin-stack">
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="notice success" role="status">
          {notice}
        </p>
      )}

      <section className="panel gallery-admin-hero">
        <div>
          <span className="eyebrow">ARCHIVO VISUAL · GALERÍA PÚBLICA</span>
          <h2>Fotos del proyecto en un solo enlace</h2>
          <p>
            Sube imágenes del local, bebidas, alimentos y eventos. Se optimizan antes de enviarse
            para que la galería abra rápido desde el QR, incluso con datos móviles.
          </p>
          <div className="gallery-stat-row">
            <span>
              <strong>{items.length}</strong> alojadas
            </span>
            <span>
              <strong>{visibleCount}</strong> visibles
            </span>
          </div>
        </div>
        <Camera size={68} aria-hidden="true" />
      </section>

      <section className="panel gallery-share-card">
        <img src="/qr-galeria.png" alt="Código QR de la galería pública de Lattecito Coffee" />
        <div>
          <span className="eyebrow">ENLACE ESTABLE PARA EL CONCURSO</span>
          <h2>Escanea y abre la galería</h2>
          <code>{PUBLIC_GALLERY_URL}</code>
          <div className="inline-fields">
            <button className="small-button" onClick={() => void copyLink()}>
              <Copy size={15} /> Copiar enlace
            </button>
            <a className="small-button" href="/qr-galeria.png" download="lattecito-galeria-qr.png">
              <Download size={15} /> Descargar QR
            </a>
            <a className="small-button" href={PUBLIC_GALLERY_URL} target="_blank" rel="noreferrer">
              <ExternalLink size={15} /> Ver galería
            </a>
          </div>
        </div>
      </section>

      <section className="panel gallery-category-panel">
        <div className="section-heading">
          <div>
            <span className="eyebrow">ORGANIZACIÓN DE LAS FOTOS</span>
            <h2>Tus categorías</h2>
            <p>Escribe los grupos que necesitas. Los nombres aparecen como filtros en el QR.</p>
          </div>
          <Tags size={28} aria-hidden="true" />
        </div>
        <div className="gallery-category-create">
          <label>
            Nueva categoría
            <input
              value={newCategoryName}
              maxLength={50}
              placeholder="Ejemplo: Clientes felices"
              onChange={(event) => setNewCategoryName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  if (!busy && newCategoryName.trim().length >= 2) void createCategory();
                }
              }}
            />
          </label>
          <button
            className="button"
            disabled={busy || newCategoryName.trim().length < 2}
            onClick={() => void createCategory()}
          >
            <FolderPlus size={17} /> Agregar categoría
          </button>
        </div>
        <div className="gallery-category-list">
          {categories.map((entry) => {
            const usage = items.filter((item) => item.category === entry.key).length;
            return (
              <div className="gallery-category-row" key={entry.key}>
                <label>
                  Nombre
                  <input
                    value={entry.name}
                    maxLength={50}
                    onChange={(event) => changeCategory(entry.key, event.target.value)}
                  />
                </label>
                <span className="gallery-category-usage">
                  {usage} foto{usage === 1 ? '' : 's'}
                </span>
                <button
                  className="small-button"
                  disabled={busy || entry.name.trim().length < 2}
                  onClick={() => void saveCategory(entry)}
                >
                  <Save size={15} /> Guardar
                </button>
                <button
                  className="icon-button danger"
                  disabled={busy || usage > 0 || categories.length <= 1}
                  title={
                    usage ? 'Cambia primero las fotos a otra categoría.' : 'Eliminar categoría'
                  }
                  aria-label={`Eliminar categoría ${entry.name}`}
                  onClick={() => void removeCategory(entry)}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            );
          })}
        </div>
        <p className="gallery-upload-note">
          Para borrar una categoría que tiene fotos, cambia primero esas fotos a otro grupo.
        </p>
      </section>

      <section className="panel gallery-upload-panel">
        <div className="section-heading">
          <div>
            <span className="eyebrow">SUBIR FOTOS</span>
            <h2>Nuevo lote</h2>
          </div>
          <UploadCloud size={28} aria-hidden="true" />
        </div>
        <div className="gallery-upload-grid">
          <label className="gallery-file-picker">
            <ImagePlus size={28} />
            <strong>
              {files.length
                ? `${files.length} foto${files.length === 1 ? '' : 's'} lista${files.length === 1 ? '' : 's'}`
                : 'Elegir fotos'}
            </strong>
            <span>JPG, PNG o WebP · hasta 20 por lote</span>
            <input
              ref={fileInput}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={(event) => chooseFiles(event.target.files)}
            />
          </label>
          <label>
            Grupo para este lote
            <select value={category} onChange={(event) => setCategory(event.target.value)}>
              {categories.map((entry) => (
                <option value={entry.key} key={entry.key}>
                  {entry.name}
                </option>
              ))}
            </select>
          </label>
          <button
            className="button"
            disabled={busy || !files.length || !category}
            onClick={() => void upload()}
          >
            <UploadCloud size={17} /> {busy ? 'Procesando…' : 'Optimizar y publicar'}
          </button>
        </div>
        {progress && (
          <p className="gallery-progress" role="status">
            {progress}
          </p>
        )}
        <p className="gallery-upload-note">
          Puedes cambiar título, descripción, orden y visibilidad después de subirlas.
        </p>
      </section>

      <section className="panel gallery-library-panel">
        <div className="section-heading">
          <div>
            <span className="eyebrow">BIBLIOTECA</span>
            <h2>Orden y publicación</h2>
          </div>
          <CheckCircle2 size={24} aria-hidden="true" />
        </div>
        {items.length ? (
          <div className="gallery-admin-grid">
            {items.map((item, index) => {
              const saveState = saveStates[item.id];
              const isSaving = savingId === item.id;
              return (
                <article
                  className={`gallery-admin-card${saveState?.status === 'dirty' ? ' has-unsaved-changes' : ''}`}
                  key={item.id}
                >
                  <div
                    className="gallery-admin-preview"
                    style={{ aspectRatio: `${item.width} / ${item.height}` }}
                  >
                    <img src={item.imageUrl} alt={item.altText} />
                    <span className={item.published ? 'published' : 'hidden'}>
                      {item.published ? <Eye size={14} /> : <EyeOff size={14} />}
                      {item.published ? 'Pública' : 'Oculta'}
                    </span>
                  </div>
                  <div className="gallery-admin-fields">
                    <label>
                      Título público
                      <input
                        value={item.title}
                        maxLength={120}
                        onChange={(event) => change(item.id, { title: event.target.value })}
                      />
                    </label>
                    <label>
                      Descripción
                      <textarea
                        value={item.description}
                        maxLength={500}
                        rows={3}
                        placeholder="Qué muestra esta foto y por qué es importante"
                        onChange={(event) => change(item.id, { description: event.target.value })}
                      />
                    </label>
                    <label>
                      Texto accesible
                      <input
                        value={item.altText}
                        maxLength={180}
                        onChange={(event) => change(item.id, { altText: event.target.value })}
                      />
                    </label>
                    <div className="gallery-admin-row">
                      <label>
                        Categoría
                        <select
                          value={item.category}
                          onChange={(event) => change(item.id, { category: event.target.value })}
                        >
                          {categories.map((entry) => (
                            <option value={entry.key} key={entry.key}>
                              {entry.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="gallery-publish-toggle">
                        <input
                          type="checkbox"
                          checked={item.published}
                          onChange={(event) => change(item.id, { published: event.target.checked })}
                        />
                        <span>{item.published ? 'Visible en el QR' : 'Oculta del QR'}</span>
                      </label>
                    </div>
                    <div className="gallery-card-actions">
                      <div>
                        <button
                          className="icon-button"
                          disabled={busy || savingId !== null || index === 0}
                          aria-label={`Mover ${item.title} antes`}
                          onClick={() => void move(index, -1)}
                        >
                          <ArrowUp size={16} />
                        </button>
                        <button
                          className="icon-button"
                          disabled={busy || savingId !== null || index === items.length - 1}
                          aria-label={`Mover ${item.title} después`}
                          onClick={() => void move(index, 1)}
                        >
                          <ArrowDown size={16} />
                        </button>
                      </div>
                      <button
                        className={`small-button gallery-save-button${saveState?.status === 'saved' ? ' is-saved' : ''}`}
                        disabled={busy || savingId !== null || saveState?.status === 'saved'}
                        onClick={() => void save(item)}
                      >
                        {isSaving ? (
                          <LoaderCircle className="gallery-saving-spinner" size={15} />
                        ) : saveState?.status === 'saved' ? (
                          <CheckCircle2 size={15} />
                        ) : (
                          <Save size={15} />
                        )}
                        {isSaving
                          ? 'Guardando…'
                          : saveState?.status === 'saved'
                            ? 'Guardado'
                            : saveState?.status === 'dirty'
                              ? 'Guardar cambios'
                              : 'Guardar'}
                      </button>
                      <button
                        className="danger-button"
                        disabled={busy || savingId !== null}
                        onClick={() => void remove(item)}
                      >
                        <Trash2 size={15} /> Eliminar
                      </button>
                    </div>
                    <p
                      className={`gallery-save-status ${saveState?.status ?? 'idle'}`}
                      role={saveState?.status === 'error' ? 'alert' : 'status'}
                      aria-live="polite"
                    >
                      {saveState?.message ?? 'Los cambios se publican al presionar Guardar.'}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="gallery-empty-admin">
            <Camera size={36} />
            <strong>Aún no hay fotos alojadas</strong>
            <p>Elige tu primer lote arriba. La galería pública ya está lista para recibirlo.</p>
          </div>
        )}
      </section>
    </div>
  );
}
