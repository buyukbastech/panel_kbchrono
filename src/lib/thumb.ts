/** Small version of a product photo for lists and grids, made by the website's image service
 *  (Supabase's own resize service is not available on the current plan). Full photos only in the big viewer. */
export const thumb = (url?: string, w = 160) => {
  if (!url) return "";
  const m = url.match(/\/storage\/v1\/object\/public\/product-images\/products\/([^?#/]+)$/);
  return m ? `https://www.kbchrono.com/api/img?w=${w <= 200 ? 200 : w <= 480 ? 480 : 1080}&u=${m[1]}` : url;
};
