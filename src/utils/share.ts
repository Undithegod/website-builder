
export async function shareToX(text: string): Promise<void> {
  const url = `https://x.com/intent/post?text=${encodeURIComponent(text)}`;
  try {
    await window.krypt.app.openExternal(url);
  } catch {
    try { window.open(url, '_blank'); } catch {   }
  }
}
