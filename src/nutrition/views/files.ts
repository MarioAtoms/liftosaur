export function File_download(name: string, text: string, type: string = "application/json"): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export async function Text_copy(text: string, notify: (message: string) => void, done: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    notify(done);
  } catch {
    notify(`Your browser blocked copying. Copy this by hand: ${text}`);
  }
}

export async function Share_text(title: string, text: string, notify: (message: string) => void): Promise<void> {
  if (typeof navigator.share !== "function") {
    await Text_copy(text, notify, "Copied");
    return;
  }
  const isLink = /^https?:\/\/\S+$/.test(text);
  try {
    await navigator.share(isLink ? { title, url: text } : { title, text });
  } catch (error) {
    if ((error as { name?: string }).name !== "AbortError") {
      await Text_copy(text, notify, "Copied");
    }
  }
}

const PHOTO_SIZE = 900;

export async function Photo_read(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, PHOTO_SIZE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.8);
}
