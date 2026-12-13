export function primaryReplacementPlan(uploadedFiles, lastDisplayOrder = -1) {
  const paths = (uploadedFiles || [])
    .map((file) => String(file?.filename || '').trim())
    .filter(Boolean)
    .map((filename) => `/uploads/${filename}`);
  if (!paths.length) return { primaryPath: null, images: [] };

  const nextOrder = Number(lastDisplayOrder ?? -1) + 1;
  return {
    primaryPath: paths[0],
    images: paths.map((imagePath, index) => ({
      imagePath,
      isPrimary: index === 0 ? 1 : 0,
      displayOrder: index === 0 ? 0 : nextOrder + index - 1,
    })),
  };
}
