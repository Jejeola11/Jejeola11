/* ImageTracer 1.2.6 by András Jankovics. The Unlicense is included in the source. */
importScripts('./vendor/imagetracer-v1.2.6.js');

self.onmessage = async ({data: png}) => {
  try {
    const bitmap = await createImageBitmap(png);
    let pixels;
    try {
      // Bound tracing work on mobile while preserving the original aspect ratio.
      const scale = Math.min(1, 896 / Math.max(bitmap.width, bitmap.height));
      const canvas = new OffscreenCanvas(Math.max(1, Math.round(bitmap.width * scale)), Math.max(1, Math.round(bitmap.height * scale)));
      const context = canvas.getContext('2d');
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    } finally {
      bitmap.close();
    }
    const svg = self.ImageTracer.imagedataToSVG(pixels, {
      numberofcolors: 32,
      pathomit: 4,
      ltres: 0.75,
      qtres: 0.75,
      roundcoords: 2,
      strokewidth: 0,
      viewbox: true,
      desc: false
    });
    if (!svg.includes('<path')) throw Error('No visible paths.');
    self.postMessage({svg});
  } catch {
    self.postMessage({error: 'Could not convert this flyer to SVG.'});
  }
};
