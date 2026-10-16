/**
 * Recorte de imágenes antes de subirlas (fotos de producto cuadradas, logo 174x50), reutilizado por
 * cualquier página que incluya <CropModal /> en el body. Requiere que esa página también haya cargado
 * Cropper.js (el script de CropModal.astro se encarga, con carga bloqueante para que esté disponible
 * antes de que corra el módulo de la página que llama a abrirRecorte()).
 */
declare const Cropper: any;

export interface OpcionesRecorte {
  /** Ancho / alto del marco de recorte. 1 para cuadrado, 174/50 para el logo, etc. */
  aspectRatio: number;
  /** Tamaño final del archivo que se exporta (se redimensiona igual del lado del servidor, esto es
   *  sobre todo para no mandar un archivo enorme). */
  outputWidth: number;
  outputHeight: number;
  /** Reemplaza el texto de ayuda del modal (<CropModal ayuda=... />) para esta apertura en particular —
   *  para una página donde el formato de recorte cambia según lo que se esté subiendo (foto de producto
   *  cuadrada vs. foto de portada panorámica, por ejemplo). Si no se pasa, queda el texto fijo de la página. */
  ayuda?: string;
}

const $ = (id: string) => document.getElementById(id)!;

let cropper: any = null;
let onConfirmActual: ((blob: Blob) => void) | null = null;
let onCancelActual: (() => void) | null = null;
let opcionesActuales: OpcionesRecorte = { aspectRatio: 1, outputWidth: 1200, outputHeight: 1200 };
let listenersListos = false;

function cerrarModal() {
  cropper?.destroy();
  cropper = null;
  ($('crop-imagen') as HTMLImageElement).src = '';
  $('crop-modal').hidden = true;
}

function asegurarListeners() {
  if (listenersListos) return;
  listenersListos = true;

  $('btn-crop-confirmar').addEventListener('click', () => {
    if (!cropper) return;
    const callback = onConfirmActual;
    cropper.getCroppedCanvas({ width: opcionesActuales.outputWidth, height: opcionesActuales.outputHeight, imageSmoothingQuality: 'high' }).toBlob(
      (blob: Blob | null) => {
        cerrarModal();
        if (blob && callback) callback(blob);
      },
      'image/jpeg',
      0.92
    );
  });

  $('btn-crop-cancelar').addEventListener('click', () => {
    const callback = onCancelActual;
    cerrarModal();
    callback?.();
  });
}

/** Abre el modal de recorte sobre `file`. Si Cropper.js no cargó (CDN caído), se degrada: llama a
 *  onConfirm directo con el archivo original, sin recortar — el formulario sigue funcionando. */
export function abrirRecorte(file: File, opciones: OpcionesRecorte, onConfirm: (blob: Blob) => void, onCancel?: () => void): void {
  if (typeof Cropper === 'undefined') {
    onConfirm(file);
    return;
  }
  asegurarListeners();
  opcionesActuales = opciones;
  onConfirmActual = onConfirm;
  onCancelActual = onCancel ?? null;
  if (opciones.ayuda) {
    const ayuda = document.querySelector('.anun-crop-ayuda');
    if (ayuda) ayuda.textContent = opciones.ayuda;
  }

  const img = $('crop-imagen') as HTMLImageElement;
  img.onload = () => {
    $('crop-modal').hidden = false;
    cropper = new Cropper(img, {
      aspectRatio: opciones.aspectRatio,
      viewMode: 1,
      autoCropArea: 1,
      background: false,
      movable: true,
      zoomable: true,
    });
  };
  img.src = URL.createObjectURL(file);
}
