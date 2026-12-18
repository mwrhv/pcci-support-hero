export function textMetadata(value: unknown): Record<string,string> {
  const result: Record<string,string> = Object.create(null);
  if(value && typeof value === "object" && !Array.isArray(value)) {
    for(const [key,item] of Object.entries(value)) {
      if(typeof item === "string" || typeof item === "number" || typeof item === "boolean") result[key]=String(item);
    }
  }
  return result;
}
