import slugify from "slugify";

export function createSlug(name: string, id?: number) {
  const base = slugify(name, {
    lower: true,
    strict: true, // 去掉特殊字符
    trim: true,
  });

  // 避免重复 slug（比如：daigang-12）
  return id ? `${base}-${id}` : base;
}
