/** Small version of a Supabase photo for lists and grids (full photos only in the big viewer). */
export const thumb = (url?: string, w = 160) => {
  if (!url) return "";
  return url.includes("/storage/v1/object/public/")
    ? url.replace("/storage/v1/object/public/", "/storage/v1/render/image/public/") + `?width=${w}&height=${w}&resize=contain&quality=70`
    : url;
};
