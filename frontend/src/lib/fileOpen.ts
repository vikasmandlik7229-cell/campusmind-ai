import { Capacitor } from "@capacitor/core";
import { Filesystem, Directory } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

/** Android's WebView silently drops the usual <a download> + blob: URL trick — no error, no
 * download, nothing happens, which is exactly the "opening documents doesn't work" bug this
 * fixes. On native, write the blob to the app's cache dir and hand it to the OS share sheet
 * instead, which lets the user view it (PDF viewer, etc.) or save it anywhere. On a real
 * browser, the original anchor-click approach still works fine and stays unchanged. */
export async function openOrShareBlob(blob: Blob, filename: string): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return;
  }

  const base64Data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      resolve(result.slice(result.indexOf(",") + 1));
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });

  const written = await Filesystem.writeFile({
    path: filename,
    data: base64Data,
    directory: Directory.Cache,
  });

  await Share.share({ title: filename, url: written.uri });
}
