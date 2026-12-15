const SUPPORTED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png']);

// Item photos render in square boxes; crop to the centre before upload so every page frames them the same way
export async function cropSquareImage(file) {
  if (!SUPPORTED_IMAGE_TYPES.has(file.type)) {
    throw new Error('Please choose a JPG or PNG image');
  }

  const sourceUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('The image could not be read, please choose another one'));
      element.src = sourceUrl;
    });
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    if (!side) {
      throw new Error('The image size is invalid, please choose another one');
    }

    const canvas = document.createElement('canvas');
    canvas.width = side;
    canvas.height = side;
    canvas.getContext('2d').drawImage(
      image,
      Math.floor((image.naturalWidth - side) / 2),
      Math.floor((image.naturalHeight - side) / 2),
      side,
      side,
      0,
      0,
      side,
      side
    );
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, file.type));
    if (!blob) {
      throw new Error('The image could not be cropped, please choose another one');
    }
    return new File([blob], file.name, { type: file.type, lastModified: file.lastModified });
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }
}