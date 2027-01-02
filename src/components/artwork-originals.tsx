"use client";

import { createBrowserClient } from "@supabase/ssr";
import { useEffect, useRef, useState } from "react";
import { artworkOriginalBucket, artworkOriginalName, uploadArtworkOriginal, validateArtworkOriginal } from "@/lib/artwork/original";
import { artworkPreviewBucket, artworkPreviewEvent, artworkPreviewName, makeArtworkPreview } from "@/lib/artwork/preview";

type Props = { draftId: string; projectUrl: string; publishableKey: string; previewsEnabled: boolean };

export function ArtworkOriginals({ draftId, projectUrl, publishableKey, previewsEnabled }: Props) {
  const [files, setFiles] = useState<File[]>([]);
  const [originals, setOriginals] = useState<string[]>([]);
  const [message, setMessage] = useState("Loading originals…");
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const objectNames = useRef(new WeakMap<File, string>());

  useEffect(() => {
    let active = true;
    const client = createBrowserClient(projectUrl, publishableKey);
    async function load() {
      const { data, error } = await client.storage.from(artworkOriginalBucket).list(draftId, {
        limit: 100, sortBy: { column: "created_at", order: "asc" },
      });
      if (!active) return;
      if (error) {
        setMessage("Unable to load originals. Check the storage configuration and try again.");
        return;
      }
      setOriginals(data.filter((item) => item.id).map((item) => item.name));
      setMessage(data.length >= 100 ? "Showing the first 100 originals." : "");
    }
    void load();
    return () => { active = false; };
  }, [draftId, projectUrl, publishableKey]);

  async function preparePreview(client: ReturnType<typeof createBrowserClient>, name: string, file?: Blob) {
    const previewName = artworkPreviewName(name);
    if (!previewName) throw new Error("Unrecognised original image name.");
    const bucket = client.storage.from(artworkPreviewBucket);
    const { data: existing, error: listError } = await bucket.list(draftId, { search: previewName, limit: 100 });
    if (listError) throw listError;
    if (existing.some((item: { id?: string | null; name: string }) => item.id && item.name === previewName)) return;
    let original: Blob;
    if (file) {
      original = file;
    } else {
      const { data, error } = await client.storage.from(artworkOriginalBucket).download(`${draftId}/${name}`);
      if (error || !data) throw error ?? new Error("Unable to download the original.");
      original = data;
    }
    const preview = await makeArtworkPreview(original);
    const { error } = await bucket.upload(`${draftId}/${previewName}`, preview, {
      contentType: "image/jpeg", upsert: false,
    });
    if (error) throw error;
    window.dispatchEvent(new CustomEvent(artworkPreviewEvent, { detail: draftId }));
  }

  async function prepareExisting() {
    setBusy(true);
    let completed = 0;
    try {
      const client = createBrowserClient(projectUrl, publishableKey);
      for (const name of originals) {
        setMessage(`Preparing preview ${completed + 1} of ${originals.length}…`);
        await preparePreview(client, name);
        completed += 1;
      }
      setMessage(`${completed} image preview(s) ready.`);
      window.dispatchEvent(new CustomEvent(artworkPreviewEvent, { detail: draftId }));
    } catch (error) {
      console.error("Unable to prepare product image preview:", error);
      setMessage(`Could not prepare every preview. ${completed} image(s) are ready; check the originals and retry.`);
    } finally {
      setBusy(false);
    }
  }

  async function upload() {
    if (!files.length) {
      setMessage("Choose at least one JPEG or PNG image.");
      return;
    }
    setBusy(true);
    let completed = 0;
    let previewFailures = 0;
    try {
      for (const file of files) {
        const header = new Uint8Array(await file.slice(0, 8).arrayBuffer());
        if (!validateArtworkOriginal(file, header)) {
          setMessage(`${file.name}: select a JPEG or PNG no larger than 50 MB with a matching file signature. ${completed} file(s) uploaded.`);
          return;
        }
      }
      const client = createBrowserClient(projectUrl, publishableKey);
      const { data, error } = await client.auth.getSession();
      if (error || !data.session) throw new Error("Your session has expired. Sign in again.");

      for (const file of files) {
        let objectName = objectNames.current.get(file);
        if (!objectName) {
          objectName = `${draftId}/${crypto.randomUUID()}-${artworkOriginalName(file.name)}`;
          objectNames.current.set(file, objectName);
        }
        await uploadArtworkOriginal({
          file, projectUrl, publishableKey, objectName, accessToken: data.session.access_token,
          onProgress: (sent, total) => setMessage(`Uploading ${file.name}: ${Math.floor(sent / total * 100)}%`),
        });
        completed += 1;
        const name = objectName.slice(draftId.length + 1);
        setOriginals((previous) => [...previous, name].slice(0, 100));
        if (previewsEnabled) {
          try {
            setMessage(`Preparing preview for ${file.name}…`);
            await preparePreview(client, name, file);
          } catch (error) {
            console.error("Unable to prepare product image preview:", error);
            previewFailures += 1;
          }
        }
      }
      setFiles([]);
      if (fileInput.current) fileInput.current.value = "";
      setMessage(previewFailures
        ? `${completed} original(s) uploaded privately. ${previewFailures} preview(s) could not be prepared; use the retry button.`
        : `${completed} original(s) uploaded privately${previewsEnabled ? " and previews prepared" : ""}.`);
    } catch {
      console.error("Artwork original upload failed.");
      setFiles(files.slice(completed));
      setMessage(`Upload status may be unknown. ${completed} file(s) were confirmed; refresh to check the list before retrying.`);
    } finally {
      setBusy(false);
    }
  }

  return <section className="artwork-originals" aria-label="Private artwork originals">
    <h3>Private originals</h3>
    <p>JPEG or PNG, up to 50 MB each. {previewsEnabled ? "The first uploaded image is the product preview. Previews support images up to 40 million pixels. Originals and previews are private." : "These files are not published."}</p>
    <label>Choose images <input ref={fileInput} type="file" accept="image/jpeg,image/png" multiple disabled={busy}
      onChange={(event) => setFiles(Array.from(event.target.files ?? []))} /></label>
    <p>{files.length} file(s) selected for upload.</p>
    <button className="account-button" type="button" disabled={busy} onClick={upload}>
      {busy ? "UPLOADING…" : "UPLOAD ORIGINALS"}
    </button>
    {previewsEnabled && originals.length > 0 && <button className="account-button" type="button" disabled={busy} onClick={prepareExisting}>
      PREPARE OR RETRY IMAGE PREVIEWS
    </button>}
    <p role="status">{message}</p>
    {originals.length > 0 && <ul>{originals.map((name) => <li key={name}>{name.slice(37)}</li>)}</ul>}
  </section>;
}
